'use strict';

/* ==========================================================================
   Nyxih Services — live window
   Everything here goes through the main-process bridge (window.nyxih.services*).
   The renderer never calls the network, never touches the service token and
   never sends game input directly: clicks call IPC, and the main process makes
   at most one game action per explicit click.
   ========================================================================== */

const CATEGORY_TREE = {
  carries: {
    label: 'Carries',
    icon: 'i-carry',
    accent: 'carry',
    subtypes: {
      boss: 'Boss carry',
      trial: 'Trial carry',
      leveling: 'Leveling carry',
      map: 'Map carry',
      challenges: 'Challenges',
      other: 'Other'
    }
  },
  crafting: {
    label: 'Crafting services',
    icon: 'i-craft',
    accent: 'crafting',
    subtypes: { crafting: 'Crafting service' }
  },
  bulk: {
    label: 'Bulk exchange',
    icon: 'i-bulk',
    accent: 'bulk',
    subtypes: { bulk: 'Bulk exchange' }
  }
};

const LOOT_RULES = {
  your_loot: 'Your loot',
  carry_keeps: 'Carry keeps loot',
  split: 'Split loot',
  not_applicable: 'Not applicable'
};

const COLLATERAL = {
  none: 'No collateral',
  seller: 'Seller provides collateral',
  buyer: 'Buyer provides collateral',
  negotiable: 'Negotiable'
};

const MATERIALS = {
  buyer: 'Buyer provides materials',
  seller: 'Seller provides materials',
  split: 'Split materials'
};

const BULK_TYPES = {
  currency: 'Currency',
  fragments: 'Fragments / sets',
  maps: 'Maps / waystones',
  items: 'Items',
  sets: 'Sets',
  beasts: 'Beasts',
  other: 'Other'
};

const CURRENCIES = [
  ['free', 'Free'],
  ['chaos', 'Chaos'],
  ['divine', 'Divine'],
  ['exalted', 'Exalted'],
  ['mirror', 'Mirror'],
  ['alch', 'Alchemy'],
  ['vaal', 'Vaal'],
  ['regal', 'Regal'],
  ['annul', 'Annulment'],
  ['alt', 'Alteration'],
  ['fusing', 'Fusing'],
  ['jeweller', "Jeweller's"],
  ['chance', 'Chance'],
  ['scour', 'Scouring'],
  ['blessed', 'Blessed'],
  ['chrome', 'Chromatic'],
  ['gcp', "Gemcutter's"],
  ['bauble', "Glassblower's"],
  ['transmute', 'Transmutation'],
  ['augment', 'Augmentation'],
  ['wisdom', 'Wisdom'],
  ['portal', 'Portal'],
  ['whetstone', 'Whetstone'],
  ['armourer', 'Armourer'],
  ['blacksmith', "Blacksmith's"],
  ['cartographer', 'Cartographer']
];

const REPORT_REASONS = [
  ['scam', 'Scam / not delivered'],
  ['banned_service', 'Account sharing, piloting, RMT or botting'],
  ['abusive', 'Abusive / harassment'],
  ['abusive_review', 'Abusive review'],
  ['spam', 'Spam'],
  ['fake_listing', 'Fake listing'],
  ['other', 'Other']
];

/** Static fallback until `servicesMeta().leagues` arrives. */
const LEAGUES_BY_GAME = {
  poe2: ['Conquerors of Wraeclast', 'Standard'],
  poe1: ['Standard', 'Covens']
};

const REQUEST_STEPS = ['pending', 'seen', 'accepted', 'invited', 'completed'];
const ACTIVE_REQUEST_STATUSES = ['pending', 'seen', 'accepted', 'invited'];
const OUTGOING_STATUS_LABEL = {
  pending: 'Waiting for seller',
  seen: 'Seller saw your request',
  accepted: 'Accepted — party invite coming',
  invited: 'Invited — accept the party invite in game',
  completed: 'Completed — service received',
  declined: 'Declined by seller',
  cancelled: 'Cancelled',
  expired: 'Expired'
};
const INCOMING_STATUS_LABEL = {
  pending: 'New request',
  seen: 'Seen',
  accepted: 'Accepted',
  invited: 'Invited',
  declined: 'Declined',
  cancelled: 'Cancelled',
  expired: 'Expired',
  completed: 'Completed'
};

const CUSTOM_TARGET = '__custom__';
const SKIPPED_REVIEWS_KEY = 'nyxih.services.skippedReviews';
const POLL_BOARD_MS = 25000;
const POLL_REQUESTS_MS = 5000;
const POLL_STATUS_MS = 25000;
const TOAST_MS = 3200;

/* ---------- helpers ---------- */

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

function icon(name, className = '') {
  return `<svg class="icon ${className}" aria-hidden="true"><use href="#${name}" /></svg>`;
}

function initials(value) {
  const words = String(value || '?').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function errorMessage(result, fallback = 'Something went wrong.') {
  if (!result) return fallback;
  if (typeof result === 'string') return result || fallback;
  const err = result.error && typeof result.error === 'object' ? result.error : null;
  const raw =
    (err && err.message) ||
    result.message ||
    (typeof result.error === 'string' ? result.error : '') ||
    '';
  const text = String(raw || '').trim();
  return text || fallback;
}

function errorCode(result) {
  if (!result || typeof result !== 'object') return '';
  return String(result.error?.code || result.code || '');
}

function isNotLinkedError(result) {
  return ['not_linked', 'unauthorized', 'no_token', 'token_missing'].includes(errorCode(result));
}

function gameName(game) {
  return game === 'poe1' ? 'PoE 1' : 'PoE 2';
}

function leagueName(game, league) {
  return `${gameName(game)} · ${league || 'Standard'}`;
}

function defaultGame() {
  return state.gameFilter === 'poe1' ? 'poe1' : 'poe2';
}

function toEpochMs(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  return number > 1e12 ? number : number * 1000;
}

function relativeTime(value) {
  const ms = toEpochMs(value);
  if (ms == null) return '';
  const minutes = Math.floor(Math.max(0, Date.now() - ms) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function timeLeft(value) {
  const ms = toEpochMs(value);
  if (ms == null) return '';
  const diff = ms - Date.now();
  if (diff <= 0) return 'Expired';
  const minutes = Math.floor(diff / 60000);
  if (minutes < 60) return `${Math.max(1, minutes)}m left`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h left`;
  return `${Math.floor(hours / 24)}d left`;
}
function listingLifetimeLabel(category) {
  return category === 'carries' ? '1h left' : '24h left';
}

function afkLabelFor(afkSince) {
  const ms = toEpochMs(afkSince);
  if (ms == null) return '';
  const minutes = Math.floor(Math.max(0, Date.now() - ms) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h`;
}

function serviceHost() {
  const raw = String(state.status?.baseUrl || state.status?.backend?.baseUrl || '').trim();
  if (!raw) return '';
  return raw.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
}

function leagueEntries(game) {
  const fromMeta = state.meta?.leagues?.[game];
  if (Array.isArray(fromMeta) && fromMeta.length) {
    const entries = fromMeta
      .map((entry) => {
        if (typeof entry === 'string') return { id: entry, text: entry };
        const id = String(entry?.id ?? entry?.text ?? '').trim();
        const text = String(entry?.text ?? entry?.id ?? '').trim();
        return { id, text: text || id };
      })
      .filter((entry) => entry.id);
    if (entries.length) return entries;
  }
  return (LEAGUES_BY_GAME[game] || ['Standard']).map((league) => ({ id: league, text: league }));
}

function defaultLeagueFor(game) {
  return leagueEntries(game)[0]?.id || 'Standard';
}

function currencyList(game = defaultGame()) {
  const list = state.meta?.currencies?.[game];
  if (Array.isArray(list) && list.length) return list;
  return CURRENCIES.map(([code, label]) => ({ code, label, icon: null }));
}

function currencyEntry(code, game = defaultGame()) {
  const key = String(code || '').toLowerCase();
  return currencyList(game).find((entry) => entry.code === key) || null;
}

function currencyName(code, game = defaultGame()) {
  const entry = currencyEntry(code, game);
  if (entry) return entry.label;
  const hit = CURRENCIES.find(([key]) => key === String(code || '').toLowerCase());
  return hit ? hit[1] : String(code || '');
}

function currencyIcon(code, game = defaultGame()) {
  const entry = currencyEntry(code, game);
  return entry?.icon || null;
}

function bulkItemsFor(game = defaultGame()) {
  return state.meta?.bulkItems?.[game] || [];
}

function bulkItemFor(unit, game = defaultGame()) {
  const wanted = String(unit || '').trim().toLowerCase();
  if (!wanted) return null;
  const items = bulkItemsFor(game);
  if (!items.length) return null;
  let hit = items.find((item) => item.id === wanted || item.name.toLowerCase() === wanted);
  if (!hit && wanted.endsWith('s')) hit = items.find((item) => item.name.toLowerCase() === wanted.slice(0, -1));
  if (!hit && !wanted.endsWith('s')) hit = items.find((item) => item.name.toLowerCase() === `${wanted}s`);
  if (!hit) hit = items.find((item) => item.name.toLowerCase().includes(wanted) || wanted.includes(item.name.toLowerCase()));
  return hit || null;
}

function bulkItemIcon(unit, game = defaultGame()) {
  return bulkItemFor(unit, game)?.icon || null;
}

/** Bestiary bulk items arrive from meta with `group: 'Beasts'` and `kind: 'beast'`. */
function bulkItemIsBeast(item) {
  return Boolean(item && (item.kind === 'beast' || item.group === 'Beasts'));
}

/** Bulk type choices; Beasts only exist in PoE1's trade static data. */
function bulkTypeOptions(game = defaultGame()) {
  return Object.entries(BULK_TYPES).filter(([key]) => key !== 'beasts' || game === 'poe1');
}

function beastBulkCount(game = defaultGame()) {
  return bulkItemsFor(game).filter(bulkItemIsBeast).length;
}

function formatAmount(amount) {
  const number = Number(amount);
  if (!Number.isFinite(number)) return '0';
  return Number.isInteger(number) ? String(number) : number.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

function priceText(amount, currency, game = defaultGame()) {
  const number = Number(amount);
  if (!Number.isFinite(number) || number <= 0 || currency === 'free') return 'Free';
  return `${formatAmount(number)} ${currencyName(currency, game)}`;
}

function priceMarkup(amount, currency, game = defaultGame()) {
  if (currency === 'free' || !Number(amount) || Number(amount) <= 0) {
    return '<span class="svc-price"><span class="svc-price-amount">Free</span></span>';
  }
  const coin = currencyIcon(currency, game);
  const label = currencyName(currency, game);
  return `<span class="svc-price"><span class="svc-price-amount">${esc(formatAmount(amount))}</span>${coin ? `<img class="svc-coin" src="${esc(coin)}" alt="" title="${esc(label)}" draggable="false" />` : ''}<span class="svc-price-note">${esc(label)}</span></span>`;
}

function presenceState(presence) {
  if (presence === 'available') return 'available';
  if (presence === 'afk') return 'afk';
  return 'offline';
}

function presenceLabel(seller) {
  if (!seller) return 'Offline';
  const presence = presenceState(seller.presence);
  if (presence === 'available') return 'Available now';
  if (presence === 'afk') return `AFK${seller.afkLabel ? ` ${seller.afkLabel}` : ''}`;
  return seller.lastSeenLabel ? `Last seen ${seller.lastSeenLabel}` : 'Offline';
}

function sellerInitials(seller) {
  return initials(seller?.character || seller?.account || '?');
}

function soldMetaLine(seller) {
  const parts = [];
  if (seller?.character) parts.push(seller.character);
  if (seller?.level !== null && seller?.level !== undefined && seller?.level !== '') parts.push(`L${seller.level}`);
  if (seller?.className) parts.push(seller.className);
  return parts.join(' · ');
}

function sortRequests(a, b) {
  const rank = (request) => {
    if (ACTIVE_REQUEST_STATUSES.includes(request.status)) return 0;
    if (request.status === 'completed') return 1;
    return 2;
  };
  return rank(a) - rank(b) || Number(b.createdAt || 0) - Number(a.createdAt || 0);
}

/* ---------- state ---------- */

const state = {
  tab: 'board',
  gameFilter: 'poe2',
  category: 'all',
  subtype: 'all',
  availableOnly: true,
  search: '',

  // Main-process bridge status
  status: null,
  statusLoaded: false,
  statusError: '',
  statusSig: '',
  linked: false,
  online: false,
  // Saved character roster from the main process: {auto, active, roster}.
  characters: null,
  charactersBusy: false,
  gggLogin: null,
  gggAccount: '',
  gggError: '',
  gggLoginBusy: '',

  // Board
  listings: [],
  boardLoaded: false,
  boardLoading: true,
  boardError: '',
  boardSig: '',
  boardFetchedAt: null,
  boardTotal: 0,
  refreshing: false,

  // My listings
  myListings: [],
  myLoaded: false,
  myError: '',
  mySig: '',

  // Requests
  requests: [],
  requestsLoaded: false,
  requestsError: '',
  requestsSig: '',
  incomingState: null,
  incomingRawSig: '',
  actionBusy: '',

  // Reviews modal + local review state
  reviewsCache: {},
  skippedReviews: new Set(),
  reviewDrafts: {},
  reviewBusy: '',
  reviewErrors: {},

  // Meta / form
  meta: null,
  metaLoaded: false,
  bulkPickerOpen: false,
  bulkSearch: '',
  bulkCustom: false,
  postDraft: defaultPostDraft(),
  postError: '',
  publishing: false,
  characterBusy: false,

  // Modals
  modal: null,
  identity: null,
  pendingIntent: null,
  spotsDraft: { listingId: null, value: '2' },
  spotsError: '',
  spotsBusy: false,
  report: emptyReportState(),
  warningBusy: '',

  // Misc
  deleteConfirm: '',
  presenceBusy: false,
  notice: null,
  toast: '',
  toastTimer: null,
  logStatus: { watching: false, path: null, error: null, afk: false },
  logRefreshTimer: null,
  incomingRefreshTimer: null
};

/* ---------- selectors / mapping ---------- */

function ownUser() {
  return state.status?.user || null;
}

function ownProfile() {
  return state.status?.profile || null;
}

function ownPresence() {
  return state.status?.presence || null;
}

function ownPresenceMode() {
  const presence = ownPresence();
  return presence && ['available', 'afk', 'offline'].includes(presence.mode) ? presence.mode : 'offline';
}

/** Effective own presence for display: manual mode + heartbeat freshness + auto AFK. */
function ownEffectivePresence() {
  if (!state.linked) return 'offline';
  const presence = ownPresence();
  if (!presence) return 'offline';
  if (presence.mode === 'offline') return 'offline';
  if (presence.mode === 'afk' || presence.afk) return 'afk';
  if (presence.inGame === false || presence.fresh === false) return 'offline';
  if (presence.accepting === false) return 'afk';
  return 'available';
}

function ownAutoAfk() {
  const presence = ownPresence();
  return Boolean(presence && presence.mode === 'available' && presence.afk);
}

function ownPresenceLabel() {
  const effective = ownEffectivePresence();
  if (effective === 'available') return 'Available';
  if (effective === 'afk') return ownAutoAfk() ? 'AFK · auto' : 'AFK';
  return 'Offline';
}

function ownContactLine() {
  const user = ownUser();
  if (!user) return '—';
  const parts = [];
  if (user.contactIgn) parts.push(`IGN ${user.contactIgn}`);
  return parts.length ? parts.join(' · ') : '—';
}

function ownIdentityMeta() {
  const user = ownUser();
  const profile = ownProfile();
  const presence = ownPresence();
  if (!user) return 'Linked identity';
  const character = user.poeCharacter || presence?.character || profile?.character || '';
  const level = presence?.level ?? profile?.level ?? null;
  const className = presence?.className || profile?.className || '';
  const parts = [];
  if (character && character !== user.displayName) parts.push(character);
  if (level !== null && level !== undefined && level !== '') parts.push(`L${level}`);
  if (className) parts.push(className);
  return parts.join(' · ') || 'Linked identity';
}

function ratingFromRevs(reviews) {
  return {
    up: Number(reviews?.positive) || 0,
    down: Number(reviews?.negative) || 0,
    completed: Number(reviews?.completedRequests) || 0
  };
}

function ownSeller() {
  const user = ownUser() || {};
  const profile = ownProfile() || {};
  const presence = ownPresence() || {};
  const effective = ownEffectivePresence();
  return {
    id: user.id || '',
    account: user.displayName || 'Your identity',
    character: user.poeCharacter || presence.character || profile.character || user.displayName || '—',
    className: presence.className || profile.className || '',
    level: presence.level ?? profile.level ?? null,
    presence: effective,
    afkLabel: effective === 'afk' ? afkLabelFor(presence.afkSince) : '',
    lastSeenLabel: '',
    linked: Boolean(state.linked),
    // Discord contact is no longer surfaced in Services; IGN is the only public contact.
    contact: { ign: user.contactIgn || null },
    rating: { up: 0, down: 0, completed: 0 },
    available: effective === 'available',
    online: effective !== 'offline',
    afk: effective === 'afk',
    accepting: effective === 'available',
    inGame: effective !== 'offline'
  };
}

function previewSeller() {
  const base = ownSeller();
  return {
    ...base,
    account: state.linked ? base.account : (base.account === 'Your identity' ? 'Your display name' : base.account),
    character: state.linked ? base.character : 'Your character',
    linked: Boolean(state.linked)
  };
}

function sellerPresenceState(raw) {
  if (!raw) return 'offline';
  if (raw.available === true) return 'available';
  if (raw.afk === true) return 'afk';
  return 'offline';
}

function mapListing(raw, { own = false } = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const sellerId = String(raw.userId || raw.seller?.id || '');
  const isOwn = Boolean(own) || (Boolean(sellerId) && sellerId === ownUser()?.id);
  const rawSeller = raw.seller && typeof raw.seller === 'object' ? raw.seller : {};
  const rawContact = rawSeller.contact && typeof rawSeller.contact === 'object' ? rawSeller.contact : {};
  const price = raw.price && typeof raw.price === 'object'
    ? raw.price
    : { amount: raw.priceAmount, currency: raw.priceCurrency };
  const seller = isOwn
    ? { ...ownSeller(), rating: ratingFromRevs(raw.reviews) }
    : {
        id: sellerId,
        account: rawSeller.displayName || 'Unknown seller',
        character: rawSeller.character || rawSeller.displayName || 'Unknown',
        className: rawSeller.characterClass || '',
        level: rawSeller.level ?? null,
        presence: sellerPresenceState(rawSeller),
        afkLabel: rawSeller.afk ? afkLabelFor(rawSeller.afkSince) : '',
        lastSeenLabel: rawSeller.lastSeenAt ? relativeTime(rawSeller.lastSeenAt) : '',
        linked: Boolean(sellerId),
        // Never expose a seller's Discord handle in Services; only IGN is public.
        contact: { ign: rawContact.ign || null },
        rating: ratingFromRevs(raw.reviews),
        available: Boolean(rawSeller.available),
        online: Boolean(rawSeller.online),
        afk: Boolean(rawSeller.afk),
        accepting: Boolean(rawSeller.accepting),
        inGame: Boolean(rawSeller.inGame)
      };
  return {
    id: String(raw.id || ''),
    sellerId,
    game: raw.game === 'poe1' ? 'poe1' : 'poe2',
    league: raw.league || '',
    category: CATEGORY_TREE[raw.category] ? raw.category : 'carries',
    subtype: raw.subtype || '',
    title: raw.title || 'Untitled listing',
    description: raw.description || '',
    priceAmount: Number(price.amount) || 0,
    priceCurrency: price.currency || 'free',
    priceLabel: raw.priceLabel || '',
    details: raw.details && typeof raw.details === 'object' ? raw.details : {},
    status: raw.status || 'open',
    baseSpots: raw.baseSpots == null ? null : Number(raw.baseSpots),
    partyJoined: Number(raw.partyJoined) || 0,
    createdAt: raw.createdAt || null,
    updatedAt: raw.updatedAt || null,
    bumpedAt: raw.bumpedAt || raw.createdAt || null,
    expiresAt: raw.expiresAt || null,
    bumpedLabel: relativeTime(raw.bumpedAt || raw.createdAt) || 'just now',
    expiresLabel: timeLeft(raw.expiresAt),
    seller,
    isOwn,
    raw
  };
}

function ownRatingTotals() {
  const withStats = state.myListings.find((listing) => listing.raw?.reviews);
  if (withStats) return ratingFromRevs(withStats.raw.reviews);
  return { up: 0, down: 0, completed: 0 };
}

function sellerByName(listing) {
  return listing?.seller || ownSeller();
}

function isOwnListing(listing) {
  if (!listing) return false;
  if (listing.isOwn) return true;
  const id = ownUser()?.id;
  return Boolean(id && listing.sellerId === id);
}

function isListingAvailable(listing) {
  if (!listing || listing.status !== 'open') return false;
  if (isOwnListing(listing)) return ownEffectivePresence() === 'available';
  return Boolean(listing.seller?.available);
}

function isListingFull(listing) {
  if (!listing || listing.category !== 'carries') return false;
  const spots = listing.details?.spots;
  return spots !== null && spots !== undefined && Number(spots) <= 0;
}

function isListingRequestable(listing) {
  return Boolean(listing) && !isOwnListing(listing) && isListingAvailable(listing) && !isListingFull(listing);
}

function listingById(id) {
  if (!id) return null;
  return (
    state.myListings.find((listing) => listing.id === id) ||
    state.listings.find((listing) => listing.id === id) ||
    null
  );
}

function myListingById(id) {
  return state.myListings.find((listing) => listing.id === id) || null;
}

function sellerInfoById(sellerId) {
  if (!sellerId) return null;
  const user = ownUser();
  if (user && user.id === sellerId) return ownSeller();
  for (const listing of state.listings) {
    if (listing.seller?.id === sellerId) return listing.seller;
  }
  for (const listing of state.myListings) {
    if (listing.seller?.id === sellerId) return listing.seller;
  }
  return null;
}

function listingSummary(listing) {
  if (!listing) return '';
  const group = CATEGORY_TREE[listing.category] || { subtypes: {} };
  const subtype = group.subtypes[listing.subtype] || listing.subtype || 'Service';
  let focus = listing.title || '';
  if (listing.category === 'carries') focus = listing.details?.target || focus;
  else if (listing.category === 'crafting') focus = listing.details?.craft || focus;
  else if (listing.category === 'bulk') focus = `${listing.details?.quantity ?? '?'} ${listing.details?.unit || 'units'}`.trim();
  const base = `${subtype} — ${focus} — ${priceText(listing.priceAmount, listing.priceCurrency, listing.game)}`;
  return base.length > 140 ? `${base.slice(0, 137)}…` : base;
}

function requestsFallbackActions(role, status, hasReview, sellerDone) {
  const buyer = role === 'buyer';
  const active = ACTIVE_REQUEST_STATUSES.includes(status);
  return {
    canAccept: !buyer && ['pending', 'seen'].includes(status),
    canDecline: !buyer && ['pending', 'seen', 'accepted'].includes(status),
    canInvite: !buyer && status === 'accepted',
    canMarkDone: !buyer && ['accepted', 'invited'].includes(status) && !sellerDone,
    canComplete: buyer && ['accepted', 'invited'].includes(status),
    canCancel: buyer && active,
    canReview: buyer && status === 'completed' && !hasReview,
    canEditReview: buyer && Boolean(hasReview)
  };
}

function actionsForRequest(request) {
  if (request.actions && typeof request.actions === 'object') return request.actions;
  return requestsFallbackActions(request.role, request.status, Boolean(request.review), Boolean(request.sellerDone));
}

/**
 * Map a raw backend request (or an incoming-state payload) into the flat shape
 * the request desk renders. Listing fields are filled in from cached listings
 * when the listing is still known.
 */
function mapRequest(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!raw.id) return null;
  const listing = listingById(raw.listingId);
  const buyer = raw.buyer && typeof raw.buyer === 'object' ? raw.buyer : {};
  const seller = raw.seller && typeof raw.seller === 'object' ? raw.seller : {};
  const sellerId = String(seller.id || raw.sellerId || '');
  const buyerId = String(buyer.id || raw.buyerId || '');
  let role = raw.role || null;
  if (!role) {
    const me = ownUser()?.id;
    if (me && sellerId === me) role = 'seller';
    else if (me && buyerId === me) role = 'buyer';
  }
  const hasReview = Boolean(raw.review);
  const mapped = {
    id: String(raw.id),
    code: raw.code || '',
    status: raw.status || 'pending',
    role,
    summary: raw.summary || '',
    game: raw.game || listing?.game || defaultGame(),
    league: raw.league || listing?.league || '',
    listingId: raw.listingId || '',
    listingTitle: raw.listingTitle || listing?.title || '',
    displayPrice: raw.displayPrice || '',
    priceAmount: listing ? listing.priceAmount : (raw.priceAmount ?? null),
    priceCurrency: listing ? listing.priceCurrency : (raw.priceCurrency || ''),
    buyerAccount: raw.buyerAccount || buyer.displayName || raw.buyerCharacter || 'Buyer',
    buyerCharacter: raw.buyerCharacter || buyer.character || 'Buyer',
    buyerClass: raw.buyerClass || buyer.characterClass || '',
    buyerLevel: raw.buyerLevel ?? buyer.level ?? null,
    sellerId,
    sellerAccount: raw.sellerAccount || seller.displayName || 'Seller',
    sellerCharacter: raw.sellerCharacter || seller.character || 'Seller',
    sellerClass: raw.sellerClass || seller.characterClass || '',
    sellerLevel: raw.sellerLevel ?? seller.level ?? null,
    sellerDone: Boolean(raw.sellerDone),
    declineMessage: raw.declineMessage || '',
    message: raw.message || '',
    notice: raw.notice || '',
    createdAt: raw.createdAt || null,
    createdAtLabel: raw.createdAtLabel || (raw.createdAt ? relativeTime(raw.createdAt) : 'just now'),
    actions: raw.actions && typeof raw.actions === 'object'
      ? raw.actions
      : requestsFallbackActions(role, raw.status || 'pending', hasReview, Boolean(raw.sellerDone)),
    review: raw.review && typeof raw.review === 'object' ? raw.review : null,
    raw
  };
  return mapped;
}

/** Normalise `nyxih:services:incoming-state` payloads (old desk shape or raw request). */
function normalizeIncomingLive(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.status === 'none') return null;
  const source = raw.request && typeof raw.request === 'object' ? raw.request : raw;
  if (!source.id) return null;
  const mapped = mapRequest({ ...source, role: source.role || 'seller' });
  if (!mapped) return null;
  if (raw.listingTitle) mapped.listingTitle = raw.listingTitle;
  if (raw.displayPrice) mapped.displayPrice = raw.displayPrice;
  if (raw.buyerAccount) mapped.buyerAccount = raw.buyerAccount;
  if (raw.buyerCharacter) mapped.buyerCharacter = raw.buyerCharacter;
  if (raw.buyerClass) mapped.buyerClass = raw.buyerClass;
  if (raw.buyerLevel !== undefined && raw.buyerLevel !== null) mapped.buyerLevel = raw.buyerLevel;
  if (raw.message) mapped.message = raw.message;
  if (raw.declineMessage) mapped.declineMessage = raw.declineMessage;
  if (raw.createdAtLabel) mapped.createdAtLabel = raw.createdAtLabel;
  if (raw.actions && typeof raw.actions === 'object') mapped.actions = raw.actions;
  if (raw.sellerDone !== undefined) mapped.sellerDone = Boolean(raw.sellerDone);
  if (raw.status) mapped.status = raw.status;
  if (raw.notice) mapped.notice = raw.notice;
  if (raw.review) mapped.review = raw.review;
  mapped.source = 'live';
  return mapped;
}

function isActiveRequest(request) {
  return Boolean(request) && ACTIVE_REQUEST_STATUSES.includes(request.status);
}

/** Seller-side requests: polled backend requests merged with main's live incoming state. */
function sellerRequests() {
  const map = new Map();
  for (const raw of state.requests) {
    const mapped = mapRequest(raw);
    if (mapped && mapped.role === 'seller') map.set(mapped.id, mapped);
  }
  const live = state.incomingState;
  if (live) {
    const existing = map.get(live.id);
    map.set(
      live.id,
      existing
        ? {
            ...existing,
            ...live,
            listingTitle: live.listingTitle || existing.listingTitle,
            priceAmount: live.priceAmount ?? existing.priceAmount,
            priceCurrency: live.priceCurrency || existing.priceCurrency,
            actions: { ...(existing.actions || {}), ...(live.actions || {}) },
            raw: existing.raw
          }
        : live
    );
  }
  return [...map.values()].sort(sortRequests);
}

function buyerRequests() {
  const own = ownUser()?.id;
  const map = new Map();
  for (const raw of state.requests) {
    const mapped = mapRequest(raw);
    if (!mapped) continue;
    if (mapped.role === 'buyer' || (!mapped.role && own && String(raw.buyer?.id || '') === own)) {
      map.set(mapped.id, mapped);
    }
  }
  return [...map.values()].sort(sortRequests);
}

function incomingForListing(listingId) {
  if (!listingId) return 0;
  return sellerRequests().filter((request) => isActiveRequest(request) && request.listingId === listingId).length;
}

function activeIncomingCount() {
  return sellerRequests().filter(isActiveRequest).length;
}

function requestById(id) {
  if (!id) return null;
  return (
    sellerRequests().find((request) => request.id === id) ||
    buyerRequests().find((request) => request.id === id) ||
    null
  );
}

function requestFromTarget(target, kind = 'incoming') {
  const wanted = target?.dataset?.request;
  if (wanted) {
    const found = requestById(wanted);
    if (found) return found;
  }
  if (kind === 'outgoing') {
    return buyerRequests().find(isActiveRequest) || buyerRequests()[0] || null;
  }
  return sellerRequests().filter(isActiveRequest)[0] || sellerRequests()[0] || null;
}

function declineTextFor(request) {
  const buyer = request?.buyerCharacter || 'Buyer';
  const title = request?.listingTitle || 'your service';
  return `/w ${buyer} Your request for "${title}" was declined.`;
}

function replyTextFor(request) {
  return `/w ${request?.buyerCharacter || 'Buyer'} Nyxih #${request?.code || ''} accepted — invite coming`;
}

function inviteTextFor(request) {
  return `/invite ${request?.buyerCharacter || 'Buyer'}`;
}

function requestWhisperFor(request) {
  const seller = request?.sellerCharacter || request?.seller?.character || 'Seller';
  const summary = request?.summary || request?.listingTitle || 'service';
  return `/w ${seller} requests: ${summary}`;
}

/* ---------- review state helpers ---------- */

function loadSkippedReviews() {
  try {
    const raw = window.localStorage?.getItem(SKIPPED_REVIEWS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    state.skippedReviews = new Set(Array.isArray(list) ? list.slice(-200).map(String) : []);
  } catch {
    state.skippedReviews = new Set();
  }
}

function persistSkippedReviews() {
  try {
    window.localStorage?.setItem(SKIPPED_REVIEWS_KEY, JSON.stringify([...state.skippedReviews].slice(-200)));
  } catch {
    /* local storage unavailable: skip still applies for this session */
  }
}

function reviewDraftFor(requestId) {
  const key = String(requestId || '');
  if (!state.reviewDrafts[key]) state.reviewDrafts[key] = { value: 0, body: '' };
  return state.reviewDrafts[key];
}

/**
 * Which review UI applies to an outgoing request:
 * posted | skipped | prompt | closed | none
 */
function reviewStateFor(request) {
  if (!request) return 'none';
  if (request.review && !request.review.removed) return 'posted';
  if (request.status !== 'completed') return 'none';
  if (state.skippedReviews.has(String(request.id))) return 'skipped';
  const actions = actionsForRequest(request);
  if (actions.canReview === false) return 'closed';
  return 'prompt';
}

/* ---------- fill defaults / post draft ---------- */

const DEFAULT_LISTING_DESCRIPTION = 'Message the seller for details.';

function resolvedTarget(draft = state.postDraft) {
  const value = draft.target === CUSTOM_TARGET ? draft.customTarget : draft.target;
  return String(value || '').trim();
}

function postListingTitle(draft = state.postDraft) {
  if (draft.category === 'carries') {
    // Trial/Boss cards take their title from the selected dropdown target.
    if (['boss', 'trial'].includes(draft.subtype)) return resolvedTarget(draft) || 'Your listing title';
    return String(draft.title || '').trim() || 'Your listing title';
  }
  if (draft.category === 'bulk') {
    const title = String(draft.title || '').trim();
    if (title) return title;
    const unit = String(draft.unit || '').trim();
    return unit || BULK_TYPES[draft.bulkType] || 'Bulk exchange';
  }
  return String(draft.title || '').trim() || 'Your listing title';
}

function postListingDescription(draft = state.postDraft) {
  if (draft.category === 'crafting') {
    return String(draft.description || '').trim() || 'Describe your service, what the buyer needs to bring, and how you will run it.';
  }
  if (draft.category === 'bulk') {
    const description = String(draft.description || '').trim();
    if (description) return description;
    const notes = String(draft.preview || '').trim();
    return notes ? notes.slice(0, 500) : DEFAULT_LISTING_DESCRIPTION;
  }
  // Carries: Extra info is the description; a friendly line is required by the
  // backend when it is left blank.
  return String(draft.extraInfo || '').trim() || DEFAULT_LISTING_DESCRIPTION;
}

function defaultPostDraft() {
  return {
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    category: 'carries',
    subtype: 'boss',
    title: '',
    description: '',
    priceAmount: '',
    priceCurrency: 'chaos',
    target: '',
    customTarget: '',
    lootRule: 'carry_keeps',
    spots: '2',
    challengeCount: '',
    craft: '',
    collateral: 'seller',
    materials: 'buyer',
    item: '',
    bulkType: 'currency',
    quantity: '',
    unit: '',
    minQuantity: '',
    preview: '',
    bulkItemId: '',
    extraInfo: ''
  };
}

function syncDraftDefaults() {
  const draft = state.postDraft;
  if (!draft) return;
  const entries = leagueEntries(draft.game);
  if (entries.length && !entries.some((entry) => entry.id === draft.league)) {
    draft.league = entries[0].id;
  }
  if (draft.category === 'bulk' && draft.bulkType === 'beasts' && draft.game !== 'poe1') {
    draft.bulkType = 'currency';
  }
  if (draft.category === 'bulk' && draft.unit && !bulkItemFor(draft.unit, draft.game)) {
    draft.unit = '';
    draft.bulkItemId = '';
  }
}

function postDraftListing() {
  const draft = state.postDraft;
  const details = {};
  if (draft.category === 'carries') {
    details.target = resolvedTarget(draft);
    details.lootRule = ['boss', 'trial'].includes(draft.subtype)
      ? draft.lootRule || 'carry_keeps'
      : 'not_applicable';
    if (draft.spots !== '' && Number.isFinite(Number(draft.spots))) details.spots = Number(draft.spots);
    if (draft.subtype === 'challenges' && draft.challengeCount !== '') details.challengeCount = Number(draft.challengeCount);
  } else if (draft.category === 'crafting') {
    details.craft = String(draft.craft || '').trim();
    details.collateral = draft.collateral || 'seller';
    details.materials = draft.materials || 'buyer';
    if (draft.item) details.item = String(draft.item).trim();
  } else {
    // Backend bulk types include Beasts for PoE1 Bestiary listings.
    details.bulkType = draft.bulkType || 'currency';
    details.quantity = Number(draft.quantity) || 0;
    details.unit = String(draft.unit || '').trim();
    if (draft.minQuantity !== '') details.minQuantity = Number(draft.minQuantity);
    if (draft.preview) details.preview = String(draft.preview).trim();
  }
  const seller = previewSeller();
  return {
    id: 'draft',
    sellerId: seller.id || '',
    isOwn: true,
    game: draft.game,
    league: draft.league,
    category: draft.category,
    subtype: draft.subtype,
    title: postListingTitle(draft),
    description: postListingDescription(draft),
    priceAmount: Number(draft.priceAmount) || 0,
    priceCurrency: draft.priceCurrency || 'chaos',
    details,
    bumpedLabel: 'just now',
    expiresLabel: listingLifetimeLabel(draft.category),
    status: 'open',
    seller: { ...seller, rating: { up: 0, down: 0, completed: 0 } },
    raw: null
  };
}

function postPayload() {
  const draft = state.postDraft;
  const preview = postDraftListing();
  return {
    game: draft.game,
    league: draft.league,
    category: draft.category,
    subtype: draft.subtype,
    title: postListingTitle(draft),
    description: postListingDescription(draft),
    priceAmount: Number(draft.priceAmount) || 0,
    priceCurrency: draft.priceCurrency || 'chaos',
    details: preview.details
  };
}

function validatePostDraft() {
  const draft = state.postDraft;
  const title = String(draft.title || '').trim();
  const description = String(draft.description || '').trim();
  const extraInfo = String(draft.extraInfo || '').trim();
  if (draft.priceAmount !== '' && (!Number.isFinite(Number(draft.priceAmount)) || Number(draft.priceAmount) < 0)) {
    return 'Price must be zero or a positive number.';
  }
  if (draft.priceCurrency === 'free' && Number(draft.priceAmount) > 0) return 'A free listing must have a zero price.';
  if (!leagueEntries(draft.game).some((entry) => entry.id === draft.league)) return 'Choose a game and league for this listing.';
  if (draft.category === 'carries') {
    const target = resolvedTarget(draft);
    if (!target) {
      if (draft.subtype === 'boss') return 'Choose a boss from the list, or pick “Other boss” and type its name.';
      if (draft.subtype === 'trial') return 'Choose the trial and points from the list, or pick “Other trial” and type it.';
      return 'Add the level range, map or challenge target.';
    }
    if (target.length > 80) return 'Target must be 80 characters or fewer.';
    if (['boss', 'trial'].includes(draft.subtype) && !['your_loot', 'carry_keeps', 'split'].includes(draft.lootRule)) {
      return 'Choose a loot rule for this carry.';
    }
    // Trial/Boss cards use the selected target as the title; the other carry
    // types keep a separate Title field.
    if (!['boss', 'trial'].includes(draft.subtype)) {
      if (!title) return 'Give the listing a title.';
      if (title.length > 80) return 'Title must be 80 characters or fewer.';
    }
    if (extraInfo.length > 500) return 'Extra info must be 500 characters or fewer.';
    if (draft.spots === '' || !Number.isInteger(Number(draft.spots)) || Number(draft.spots) < 1 || Number(draft.spots) > 5) {
      return 'Choose between 1 and 5 open spots.';
    }
    if (draft.subtype === 'challenges' && draft.challengeCount !== '') {
      if (!Number.isInteger(Number(draft.challengeCount)) || Number(draft.challengeCount) < 1 || Number(draft.challengeCount) > 99) {
        return 'Challenge count must be between 1 and 99.';
      }
    }
  } else if (draft.category === 'crafting') {
    if (!title) return 'Give the listing a title.';
    if (title.length > 80) return 'Title must be 80 characters or fewer.';
    if (!description) return 'Add a short description so buyers know what to expect.';
    if (description.length > 500) return 'Description must be 500 characters or fewer.';
    if (!String(draft.craft || '').trim()) return 'Describe the craft you are offering.';
    if (String(draft.craft || '').trim().length > 80) return 'Craft must be 80 characters or fewer.';
  } else if (draft.category === 'bulk') {
    // Bulk Title/Description are optional; the Bulk item (and Listing notes)
    // provide the card title/description fallbacks.
    if (title.length > 80) return 'Title must be 80 characters or fewer.';
    if (description.length > 500) return 'Description must be 500 characters or fewer.';
    if (!Number.isFinite(Number(draft.quantity)) || Number(draft.quantity) <= 0) return 'Bulk quantity must be greater than zero.';
    if (!String(draft.unit || '').trim()) return 'Add the bulk unit (for example, Exalted Orbs).';
    if (String(draft.unit || '').trim().length > 24) return 'Bulk unit must be 24 characters or fewer.';
    if (draft.minQuantity !== '' && Number(draft.minQuantity) > Number(draft.quantity)) {
      return 'Minimum per trade cannot be higher than the quantity.';
    }
  }
  return '';
}

/* ---------- UI building blocks ---------- */

function presenceDot(presence) {
  return `<span class="services-presence-dot is-${presenceState(presence)}"></span>`;
}

function avatarFor(seller) {
  return `<span class="services-avatar" aria-hidden="true">${esc(sellerInitials(seller))}</span>`;
}

function tagFor(listing) {
  const group = CATEGORY_TREE[listing.category] || CATEGORY_TREE.carries;
  const label = listing.subtype && group.subtypes[listing.subtype]
    ? group.subtypes[listing.subtype]
    : group.label;
  return `<span class="svc-tag svc-tag-${group.accent}">${icon(group.icon)}${esc(label)}</span>`;
}

function ratingMarkup(seller) {
  const totals = seller?.rating || { up: 0, down: 0, completed: 0 };
  if (!seller?.id) return '';
  return `<button class="svc-rating-btn" type="button" data-action="seller-reviews" data-seller="${esc(seller.id)}" title="Reviews from completed Nyxih requests">
    ${icon('i-star')}<b>${totals.up}</b> / ${totals.down} · ${totals.completed} completed
  </button>`;
}

function detailChips(listing) {
  const details = listing.details || {};
  const game = listing.game || defaultGame();
  const chips = [];
  if (listing.category === 'carries') {
    // Trial/Boss cards use the selected target as their title; don't repeat it
    // as a chip. Older listings with a custom title keep the target chip.
    const targetIsTitle =
      ['boss', 'trial'].includes(listing.subtype) &&
      String(listing.title || '').trim() === String(details.target || '').trim();
    if (details.target && !targetIsTitle) chips.push({ key: 'Target', value: details.target });
    if (details.lootRule && details.lootRule !== 'not_applicable') {
      chips.push({ key: 'Loot', value: LOOT_RULES[details.lootRule] || details.lootRule });
    }
    if (details.spots !== undefined && details.spots !== null) chips.push({ key: 'Spots', value: String(details.spots) });
    if (details.challengeCount) chips.push({ key: 'Challenges', value: String(details.challengeCount) });
  } else if (listing.category === 'crafting') {
    if (details.craft) chips.push({ key: 'Craft', value: details.craft });
    if (details.collateral) chips.push({ key: 'Collateral', value: COLLATERAL[details.collateral] || details.collateral });
    if (details.materials) chips.push({ key: 'Materials', value: MATERIALS[details.materials] || details.materials });
    if (details.item) chips.push({ key: 'Item', value: details.item });
  } else if (listing.category === 'bulk') {
    if (details.bulkType) chips.push({ key: 'Bulk', value: BULK_TYPES[details.bulkType] || details.bulkType });
    if (details.quantity || details.unit) {
      chips.push({
        key: 'Amount',
        value: `${details.quantity ?? '?'} × ${details.unit || 'item'}`,
        icon: bulkItemIcon(details.unit, game)
      });
    }
    if (details.minQuantity) chips.push({ key: 'Min', value: String(details.minQuantity) });
  }
  return chips;
}

function renderListingCard(listing, { preview = false } = {}) {
  if (!listing) return '';
  const seller = sellerOf(listing);
  const presence = presenceState(seller.presence);
  const available = isListingAvailable(listing);
  const full = isListingFull(listing);
  const own = preview || isOwnListing(listing);
  const group = CATEGORY_TREE[listing.category] || CATEGORY_TREE.carries;
  const chips = detailChips(listing);
  const incomingCount = own && !preview ? incomingForListing(listing.id) : 0;
  const requestButton = preview
    ? ''
    : own
      ? `<button class="svc-btn svc-btn-sm" type="button" data-action="tab" data-tab="my">Manage listing</button>`
      : available && !full
      ? `<button class="svc-btn svc-btn-positive svc-btn-sm" type="button" data-action="request" data-listing="${esc(listing.id)}">${icon('i-arrow')} Request</button>`
        : `<button class="svc-btn svc-btn-sm" type="button" disabled title="${full ? 'No open spots right now' : 'Seller is not available right now'}">${full ? 'Full' : 'Unavailable'}</button>`;
  return `<article class="svc-card svc-card-${group.accent} ${own ? 'svc-card-own' : ''} ${preview ? 'svc-card-preview' : ''}">
    <div class="svc-card-top">
      ${tagFor(listing)}
      ${preview ? '<span class="svc-own-flag">Your card</span>' : own ? '<span class="svc-own-flag">Your listing</span>' : ''}
      ${full ? '<span class="svc-full-flag">Full</span>' : ''}
      ${priceMarkup(listing.priceAmount, listing.priceCurrency, listing.game)}
    </div>
    <div class="svc-card-headline">
      <div class="svc-seller">
        ${avatarFor(seller)}
        <span class="svc-seller-copy">
          <span class="svc-seller-name"><span>${esc(seller.account)}</span>${seller.linked ? '<span class="services-linked-chip">Linked</span>' : ''}</span>
          <span class="svc-seller-meta">${esc(soldMetaLine(seller) || 'No character shown')}</span>
        </span>
        <span class="svc-avail is-${presence}">${presenceDot(seller.presence)}${esc(presenceLabel(seller))}</span>
      </div>
      <h3 class="svc-title">${esc(listing.title)}</h3>
    </div>
    ${chips.length ? `<div class="svc-chips">${chips.map((chip) => `<span class="svc-chip">${chip.icon ? `<img class="svc-item-icon" src="${esc(chip.icon)}" alt="" draggable="false" />` : ''}<b>${esc(chip.key)}</b> ${esc(chip.value)}</span>`).join('')}</div>` : ''}
    <p class="svc-desc">${esc(listing.description)}</p>
    <div class="svc-card-foot">
      ${preview ? `<span class="svc-foot-meta">${icon('i-users')} ${esc(seller.account)}</span>` : (ratingMarkup(seller) || `<span class="svc-foot-meta">${icon('i-users')} ${esc(seller.account)}</span>`)}
      <span class="svc-foot-meta">${icon('i-clock')} ${esc(listing.bumpedLabel || 'just now')} · ${esc(listing.expiresLabel || listingLifetimeLabel(listing.category))}</span>
    </div>
    ${preview ? '' : `<div class="svc-card-actions">
      ${requestButton}
      ${own && incomingCount ? `<button class="svc-btn svc-btn-sm svc-btn-ghost" type="button" data-action="open-incoming">Incoming · ${incomingCount}</button>` : ''}
      ${own ? '' : `<button class="svc-btn svc-btn-ghost svc-btn-sm svc-report-btn" type="button" data-action="report" data-listing="${esc(listing.id)}" data-target-type="listing" data-target-id="${esc(listing.id)}" title="Report this listing" aria-label="Report this listing">${icon('i-alert')} Report listing</button>`}
      ${own || !seller.id ? '' : `<button class="svc-btn svc-btn-ghost svc-btn-sm svc-report-user-btn" type="button" data-action="report" data-target-type="user" data-target-id="${esc(seller.id)}" data-target-label="${esc(seller.account)}" data-target-sub="Seller profile · reports go to moderation." title="Report this seller" aria-label="Report this seller">${icon('i-alert')} Report seller</button>`}
    </div>`}
  </article>`;
}

/** Seller info for a listing card (own listings use live identity state). */
function sellerOf(listing) {
  if (!listing) return ownSeller();
  if (listing.seller && typeof listing.seller === 'object') {
    if (isOwnListing(listing)) return { ...listing.seller, presence: ownEffectivePresence(), linked: Boolean(state.linked) };
    return listing.seller;
  }
  return ownSeller();
}

function countListings({ category = null, subtype = null, ignoreFilters = false } = {}) {
  return state.listings.filter((listing) => {
    if (listing.status !== 'open') return false;
    if (!ignoreFilters) {
      if (state.gameFilter !== 'all' && listing.game !== state.gameFilter) return false;
      if (state.availableOnly && !isListingAvailable(listing)) return false;
      if (state.search) {
        const seller = sellerOf(listing);
        const haystack = `${listing.title} ${listing.description} ${seller.account} ${seller.character} ${seller.className} ${listing.league} ${listing.details?.target || ''} ${listing.details?.craft || ''}`.toLowerCase();
        if (!haystack.includes(state.search.toLowerCase())) return false;
      }
    }
    if (category && listing.category !== category) return false;
    if (subtype && listing.subtype !== subtype) return false;
    return true;
  }).length;
}

function filteredListings() {
  return state.listings.filter((listing) => {
    if (listing.status !== 'open') return false;
    if (state.gameFilter !== 'all' && listing.game !== state.gameFilter) return false;
    if (state.availableOnly && !isListingAvailable(listing)) return false;
    if (state.category !== 'all' && listing.category !== state.category) return false;
    if (state.subtype !== 'all' && listing.subtype !== state.subtype) return false;
    if (state.search) {
      const seller = sellerOf(listing);
      const haystack = `${listing.title} ${listing.description} ${seller.account} ${seller.character} ${seller.className} ${listing.league} ${listing.details?.target || ''} ${listing.details?.craft || ''} ${listing.details?.item || ''}`.toLowerCase();
      if (!haystack.includes(state.search.toLowerCase())) return false;
    }
    return true;
  }).sort((a, b) => (isOwnListing(a) ? -1 : 0) - (isOwnListing(b) ? -1 : 0));
}

function boardHeading() {
  if (state.subtype !== 'all' && CATEGORY_TREE[state.category]) {
    return CATEGORY_TREE[state.category].subtypes[state.subtype] || 'Services';
  }
  if (state.category !== 'all' && CATEGORY_TREE[state.category]) return CATEGORY_TREE[state.category].label;
  if (state.search) return `Results for “${state.search}”`;
  return state.availableOnly ? 'Available now' : 'All services';
}

function boardSubheading() {
  const game = state.gameFilter === 'all' ? 'PoE 1 & 2' : gameName(state.gameFilter);
  if (state.category === 'all' && state.subtype === 'all') {
    return `${game} · ${state.availableOnly ? 'sellers currently available in game' : 'open listings, including AFK and offline sellers'}.`;
  }
  return `${game} · ${boardHeading()} · ${state.availableOnly ? 'available now' : 'all listings'}.`;
}

function boardRefreshedLabel() {
  if (!state.boardFetchedAt) return 'not loaded';
  return relativeTime(state.boardFetchedAt) || 'just now';
}

/* ---------- topbar, banners, sidebar ---------- */

function renderTopbar() {
  const incomingCount = activeIncomingCount();
  const tab = (key, label, badge = '') => `<button class="services-tab ${state.tab === key ? 'is-active' : ''}" type="button" data-action="tab" data-tab="${key}">${esc(label)}${badge}</button>`;
  const linked = state.linked;
  const effective = ownEffectivePresence();
  const display = ownUser()?.displayName || 'Linked';
  const ggg = gggAuthForGame(currentGameForIdentity());
  const gggPill = ggg.loggedIn
    ? `<button class="services-ggg-btn services-ggg-pill is-on" type="button" data-action="open-ggg-account" title="GGG account: ${esc(ggg.character || ggg.account || 'logged in')} — open the GGG account view">${icon('i-users')} ${esc(ggg.character || ggg.account || 'Logged in')}</button>`
    : `<button class="services-ggg-btn services-ggg-pill" type="button" data-action="open-ggg-account" title="Log in to GGG in the Companion GGG account view">${icon('i-users')} Login</button>`;
  return `<header class="services-top">
    <div class="services-brand">
      <span class="services-brand-mark"><img src="./assets/nyxih-logo.png" alt="" draggable="false" decoding="sync" /></span>
      <span class="services-brand-copy"><strong>Services</strong><span>Nyxih listing board</span></span>
    </div>
    <nav class="services-tabs" aria-label="Services sections">
      ${tab('board', 'Board')}
      ${tab('post', 'Post new')}
      ${tab('requests', 'Requests', incomingCount ? `<span class="services-tab-badge">${incomingCount}</span>` : '')}
      ${tab('my', 'My listings')}
    </nav>
    <div class="services-top-right">
      <span class="services-top-chip">${esc(state.gameFilter === 'all' ? 'PoE 1 & 2' : leagueName(state.gameFilter, leagueEntries(state.gameFilter)[0]?.text || ''))}</span>
      ${gggPill}
      ${linked
        ? `<button class="services-presence-pill" type="button" data-action="tab" data-tab="my" title="Your presence and listings">${presenceDot(effective)} ${esc(ownPresenceLabel())} · ${esc(display)}</button>`
        : state.statusLoaded
          ? `<button class="services-presence-pill" type="button" data-action="open-identity" title="Link a Services identity to post, request or set presence">${presenceDot('offline')} Link identity</button>`
          : `<span class="services-presence-pill" aria-live="polite">${presenceDot('offline')} Checking Services…</span>`}
      <button class="services-icon-btn" type="button" data-action="open-incoming" title="Incoming request">${icon('i-inbox')}${incomingCount ? `<span class="services-incoming-count">${incomingCount}</span>` : ''}</button>
      <button class="services-icon-btn" type="button" data-action="help" title="How Services works">${icon('i-info')}</button>
      <button class="services-close" type="button" data-action="close-window" title="Close Services" aria-label="Close Services">×</button>
    </div>
  </header>`;
}

function currentErrorText() {
  if (state.statusError) return state.statusError;
  if (state.statusLoaded && !state.online) {
    const detail = state.status?.backend?.error || state.status?.lastError?.message || '';
    return `Services is offline${detail ? ` — ${detail}` : ''}. Check your connection and retry.`;
  }
  if (state.tab === 'requests' && state.requestsError) return state.requestsError;
  if (state.tab === 'my' && state.myError) return state.myError;
  if (state.tab === 'board' && state.boardError) return state.boardError;
  return '';
}

function renderBanners() {
  const banners = [];
  const errorText = currentErrorText();
  if (errorText) {
    banners.push(`<div class="svc-banner is-error" role="alert">${icon('i-alert')}<span>${esc(errorText)}</span><button class="svc-btn svc-btn-sm" type="button" data-action="retry">${icon('i-refresh')} ${state.refreshing ? 'Retrying…' : 'Retry'}</button></div>`);
  }
  if (state.notice?.text) {
    const kind = state.notice.kind || 'info';
    const iconName = kind === 'error' || kind === 'warn' ? 'i-alert' : 'i-info';
    banners.push(`<div class="svc-banner is-${esc(kind)}" role="status">${icon(iconName)}<span>${esc(state.notice.text)}</span><button class="svc-banner-close" type="button" data-action="dismiss-notice" aria-label="Dismiss notice" title="Dismiss">×</button></div>`);
  }
  if (state.statusLoaded && state.online && !state.linked) {
    banners.push(`<div class="svc-banner is-info">${icon('i-info')}<span>Browsing without a linked identity — link a profile to post, request or set presence.</span><button class="svc-btn svc-btn-sm" type="button" data-action="open-identity">${icon('i-shield')} Link identity</button></div>`);
  }
  const warning = state.linked
    ? (state.status?.warnings || []).find((entry) => entry && !entry.acknowledgedAt)
    : null;
  if (warning) {
    banners.push(`<div class="svc-banner is-warn svc-mod-warning" role="alert">${icon('i-alert')}<span><strong>Moderation warning:</strong> ${esc(warning.message)}</span><button class="svc-btn svc-btn-sm" type="button" data-action="ack-warning" data-warning-id="${esc(warning.id)}">I understand</button></div>`);
  }
  return banners.length ? `<div class="services-banners">${banners.join('')}</div>` : '';
}

function renderSidebar() {
  const total = countListings();
  const categoryRow = (key) => {
    const group = CATEGORY_TREE[key];
    const active = state.category === key;
    return `<button class="services-cat-row ${active ? 'is-active' : ''}" type="button" data-action="category" data-category="${key}">
      ${icon(group.icon)}<span class="services-cat-name">${esc(group.label)}</span>
      <span class="services-cat-count">${countListings({ category: key })}</span>
    </button>
    <div class="services-cat-subs">
      ${Object.entries(group.subtypes)
        .map(([subKey, label]) => `<button class="services-cat-sub ${state.category === key && state.subtype === subKey ? 'is-active' : ''}" type="button" data-action="subtype" data-category="${key}" data-subtype="${subKey}">
          <span>${esc(label)}</span><span class="services-cat-count">${countListings({ category: key, subtype: subKey })}</span>
        </button>`)
        .join('')}
    </div>`;
  };
  const linked = state.linked;
  const user = ownUser();
  const mode = ownPresenceMode();
  const effective = ownEffectivePresence();
  const log = state.logStatus || {};
  const lastError = state.status?.lastError?.message || '';
  const presenceOptions = ['available', 'afk', 'offline'].map((presence) => `<button class="services-presence-opt ${linked && mode === presence ? 'is-active' : ''}" type="button" data-action="set-presence" data-presence="${presence}" ${linked && state.presenceBusy ? 'disabled' : ''}>
      ${presenceDot(presence)} ${presence === 'available' ? 'Available' : presence === 'afk' ? 'AFK' : 'Offline'}
    </button>`).join('');
  return `<aside class="services-side">
    <div class="services-side-group">
      <span class="services-side-title">${icon('i-services')} Browse services</span>
      <button class="services-cat-row ${state.category === 'all' ? 'is-active' : ''}" type="button" data-action="category" data-category="all">
        ${icon('i-services')}<span class="services-cat-name">All services</span>
        <span class="services-cat-count">${total}</span>
      </button>
      ${categoryRow('carries')}
      ${categoryRow('crafting')}
      ${categoryRow('bulk')}
    </div>

    <div class="services-side-group">
      <span class="services-side-title">${icon('i-users')} Your identity</span>
      <div class="services-me-card">
        ${!state.statusLoaded
          ? `<div class="services-me-top">
              <span class="services-avatar" aria-hidden="true">…</span>
              <div class="services-me-copy">
                <strong>Checking Services…</strong>
                <span>Loading your identity and presence</span>
              </div>
            </div>
            <p class="services-side-note">Connecting to the local Services bridge.</p>`
          : linked
          ? `<div class="services-me-top">
              <span class="services-avatar" aria-hidden="true">${esc(initials(user?.poeCharacter || user?.displayName || '?'))}</span>
              <div class="services-me-copy">
                <strong>${esc(user?.displayName || 'Linked identity')}</strong>
                <span>${esc(ownIdentityMeta())}</span>
              </div>
            </div>
            <span class="services-linked-chip">${icon('i-shield')} Linked via Nyxih login</span>
            <div class="services-id-rows">
              <span><b>Source</b> Nyxih login · service token encrypted on this PC</span>
            </div>
            ${ownAutoAfk() ? `<span class="services-auto-chip">${icon('i-clock')} Auto: AFK from game</span>` : ''}
            <div class="services-presence-options" role="group" aria-label="Presence">${presenceOptions}</div>
            <p class="services-side-note">${effective === 'offline' ? 'Not in game right now — presence updates while the game is running. ' : ''}AFK and return auto-sync from Client.txt; your manual mode wins.</p>
            <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="open-identity">${icon('i-shield')} Edit identity / unlink</button>`
          : `<div class="services-me-top">
              <span class="services-avatar" aria-hidden="true">?</span>
              <div class="services-me-copy">
                <strong>No identity linked</strong>
                <span>Browsing is open to everyone</span>
              </div>
            </div>
            <p class="services-side-note">Link a profile to post listings, send requests and appear as Available now. The service token stays encrypted on this PC.</p>
            <div class="services-presence-options" role="group" aria-label="Presence">${presenceOptions}</div>
            <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="open-identity">${icon('i-shield')} Link Services identity</button>`}
        <div class="services-log-row">
          <span class="services-log-dot ${log.watching ? 'is-on' : ''}"></span>
          <span>${log.watching ? 'Client.txt connected' : log.error ? 'Client.txt unavailable' : 'Client.txt not watched'}${log.error ? ` — ${esc(String(log.error))}` : ''}</span>
        </div>
        <div class="services-log-row">
          <span class="services-log-dot ${state.online ? 'is-on' : ''}"></span>
          <span>${!state.statusLoaded ? 'Checking Services…' : state.online ? 'Services online' : 'Services offline'}</span>
          ${state.statusLoaded && !state.online ? `<button class="svc-link-btn" type="button" data-action="retry">Retry</button>` : ''}
        </div>
        ${lastError ? `<p class="services-side-note">Last error: ${esc(String(lastError))}</p>` : ''}
      </div>
    </div>

    <div class="services-side-safety">
      ${icon('i-shield')}
      <div><strong>Stay safe</strong>Listing board only — no payments, escrow or account access. Never share your login, and keep trades in game.</div>
    </div>
  </aside>`;
}

/* ---------- board ---------- */

function compactEmpty(title, text, actions = '') {
  return `<div class="services-empty is-compact">
    ${icon('i-services')}
    <strong>${esc(title)}</strong>
    <span>${esc(text)}</span>
    ${actions ? `<div class="services-empty-actions">${actions}</div>` : ''}
  </div>`;
}

function renderBoard() {
  const listings = filteredListings();
  const count = listings.length;
  const activeCategory = state.category !== 'all' && CATEGORY_TREE[state.category] ? CATEGORY_TREE[state.category].label : '';
  const loading = !state.boardLoaded && state.boardLoading;
  const gameOptions = ['poe2', 'poe1'].map((game) => {
    const topLeague = leagueEntries(game)[0]?.text || '';
    return `<option value="${game}" ${state.gameFilter === game ? 'selected' : ''}>PoE ${game === 'poe2' ? '2' : '1'}${topLeague ? ` · ${esc(topLeague)}` : ''}</option>`;
  }).join('');
  let body;
  if (loading) {
    body = `<div class="services-empty">
      ${icon('i-refresh')}
      <strong>Loading the board…</strong>
      <span>Fetching live listings from the Services board.</span>
    </div>`;
  } else if (state.boardError && !state.listings.length) {
    body = `<div class="services-empty">
      ${icon('i-alert')}
      <strong>Could not load the board</strong>
      <span>${esc(state.boardError)}</span>
      <div class="services-empty-actions">
        <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="retry">${icon('i-refresh')} Retry</button>
        <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="tab" data-tab="post">${icon('i-plus')} Post new</button>
      </div>
    </div>`;
  } else if (!state.listings.length) {
    body = `<div class="services-empty">
      ${icon('i-services')}
      <strong>No open listings yet</strong>
      <span>Nobody is advertising a service right now. Post a carry, crafting service or bulk exchange, or check back soon.</span>
      <div class="services-empty-actions">
        <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="tab" data-tab="post">${icon('i-plus')} Post new</button>
      </div>
    </div>`;
  } else if (!count) {
    body = `<div class="services-empty">
      ${icon('i-search')}
      <strong>${state.availableOnly ? 'No available sellers match that menu' : 'No listings match that menu'}</strong>
      <span>Try another category, turn off “Available now only”, or check a different game. You can also post your own service.</span>
      <div class="services-empty-actions">
        <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="clear-board-filters">Clear filters</button>
        <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="tab" data-tab="post">${icon('i-plus')} Post new</button>
      </div>
    </div>`;
  } else {
    body = `<div class="services-grid">${listings.map((listing) => renderListingCard(listing)).join('')}</div>`;
  }
  return `<div class="services-page-head">
    <div>
      <span class="services-eyebrow">${state.availableOnly ? 'Available now' : 'Services board'}${activeCategory ? ` · ${esc(activeCategory)}` : ''}</span>
      <p class="services-sub">${esc(boardSubheading())}</p>
    </div>
    <div class="services-page-actions">
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="refresh" ${state.refreshing ? 'disabled' : ''}>${icon('i-refresh')} ${state.refreshing ? 'Refreshing…' : 'Refresh'}</button>
      <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="tab" data-tab="post">${icon('i-plus')} Post new</button>
    </div>
  </div>
  <div class="services-toolbar">
    <label class="services-search">${icon('i-search')}<input id="services-search" type="search" placeholder="Search service, seller or target…" value="${esc(state.search)}" autocomplete="off" /></label>
    <select class="services-select" id="services-game-filter" aria-label="Game">
      ${gameOptions}
      <option value="all" ${state.gameFilter === 'all' ? 'selected' : ''}>All games</option>
    </select>
    <label class="services-toggle"><input id="services-available-only" type="checkbox" ${state.availableOnly ? 'checked' : ''} /> Available now only</label>
    <span class="services-count">${count} listing${count === 1 ? '' : 's'} · refreshed ${esc(boardRefreshedLabel())}</span>
  </div>
  ${body}`;
}

/* ---------- post form ---------- */

function postSelect(name, options, value, extra = '') {
  return `<select class="svc-select" id="post-${name}" data-post-field="${name}" ${extra}>
    ${options.map(([key, label]) => `<option value="${esc(key)}" ${String(value) === String(key) ? 'selected' : ''}>${esc(label)}</option>`).join('')}
  </select>`;
}

function postInput(name, placeholder, value, { type = 'text', extra = '' } = {}) {
  return `<input class="svc-input" id="post-${name}" data-post-field="${name}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${extra} />`;
}

function postTextarea(name, placeholder, value, extra = '') {
  return `<textarea class="svc-textarea" id="post-${name}" data-post-field="${name}" placeholder="${esc(placeholder)}" ${extra}>${esc(value)}</textarea>`;
}

function postField(label, control, hint = '', wide = false) {
  return `<label class="svc-field ${wide ? 'svc-field-wide' : ''}">
    <span class="svc-field-label">${esc(label)}${hint ? `<em>${esc(hint)}</em>` : ''}</span>
    ${control}
  </label>`;
}

function targetGroupsFor(draft) {
  const source = draft.subtype === 'boss'
    ? state.meta?.bosses?.[draft.game]
    : draft.subtype === 'trial'
      ? state.meta?.trials?.[draft.game]
      : null;
  return Array.isArray(source) ? source : [];
}

function targetFieldMarkup(draft) {
  const bossMode = draft.subtype === 'boss';
  const trialMode = draft.subtype === 'trial';
  if (!bossMode && !trialMode) {
    const label =
      draft.subtype === 'challenges'
        ? 'Challenge / target'
        : draft.subtype === 'leveling'
          ? 'Level range or content'
          : draft.subtype === 'map'
            ? 'Map / waystone target'
            : 'Other details';
    const placeholder =
      draft.subtype === 'leveling'
        ? 'Act 1–3 campaign (group play)'
        : draft.subtype === 'map'
          ? 'T15–T16 waystones'
          : draft.subtype === 'challenges'
            ? 'e.g. 38/40 challenges — details in notes'
            : 'e.g. campaign rush, boss help or a custom run';
    return postField(
      label,
      postInput('target', placeholder, draft.target, { extra: 'maxlength="80"' }),
      'required',
      true
    );
  }
  const groups = targetGroupsFor(draft);
  const label = bossMode ? 'Which boss?' : 'Which trial & points?';
  if (!groups.length) {
    if (!state.metaLoaded) {
      return postField(label, `<select class="svc-select" id="post-target" disabled><option>Loading ${bossMode ? 'bosses' : 'trials'}…</option></select>`, 'required', true);
    }
    return postField(
      label,
      postInput('target', bossMode ? 'Type the boss name' : 'Type the trial and points', draft.target, { extra: 'maxlength="80"' }),
      'required · catalog unavailable, type the name',
      true
    );
  }
  const selected = draft.target;
  const options = groups
    .map((group) => `<optgroup label="${esc(group.group)}">${group.options.map((option) => `<option value="${esc(option)}" ${selected === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}</optgroup>`)
    .join('');
  const control = `<select class="svc-select" id="post-target" data-post-field="target">
    <option value="" ${!selected ? 'selected' : ''}>Choose ${bossMode ? 'a boss' : 'a trial / point run'}…</option>
    ${options}
    <option value="${CUSTOM_TARGET}" ${selected === CUSTOM_TARGET ? 'selected' : ''}>Other ${bossMode ? 'boss' : 'trial'} — type below</option>
  </select>`;
  const customField = selected === CUSTOM_TARGET
    ? postField(
        bossMode ? 'Boss name' : 'Trial / points',
        postInput('customTarget', bossMode ? 'e.g. New pinnacle boss' : 'e.g. Trial of Chaos — 5th–8th points', draft.customTarget, { extra: 'maxlength="80"' }),
        'required',
        true
      )
    : '';
  return `${postField(label, control, 'required · pick from the list', true)}${customField}`;
}

function bulkDisplayItems(game = defaultGame()) {
  const all = bulkItemsFor(game);
  const rank = (item) => {
    // Bestiary beasts share a generic icon; keep them in the useful second tier
    // so 600+ later items do not bury them, then sort alphabetically inside it.
    if (bulkItemIsBeast(item)) return 1;
    const value = String(item?.name || '').toLowerCase();
    if (/^(exalted|divine|chaos|mirror|orb of|scroll of|portal scroll|waystone|map \(|regal|vaal|jeweller|gemcutter|blacksmith|armourer|cartographer|artificer|chance|fusing|alteration|annulment|transmutation|augmentation|blessed|chromatic|scouring)/.test(value)) return 0;
    if (/^(lesser|greater|perfect|rune|essence|omen|fossil|scarab|delirium|breach|fragment|splinter|shard|allflame|tattoo|oil|distilled)/.test(value)) return 1;
    return 2;
  };
  return [...all].sort((a, b) => rank(a) - rank(b) || String(a?.name || '').localeCompare(String(b?.name || '')));
}

const BULK_PICKER_LIMIT = 96;

function bulkPickerMatches(draft = state.postDraft) {
  const all = bulkDisplayItems(draft.game);
  const query = String(state.bulkSearch || '').trim().toLowerCase();
  if (!query) {
    // Choosing Bulk type "Beasts" before opening the picker lands on the full
    // Bestiary list without making the user guess a search term.
    return draft.bulkType === 'beasts' ? all.filter(bulkItemIsBeast) : all;
  }
  const beastQuery = query === 'beast' || query === 'beasts';
  return all.filter((item) => {
    if (beastQuery && bulkItemIsBeast(item)) return true;
    return (
      String(item.name || '').toLowerCase().includes(query) ||
      String(item.id || '').toLowerCase().includes(query) ||
      String(item.group || '').toLowerCase().includes(query)
    );
  });
}

function bulkCountLabel(draft = state.postDraft) {
  const matches = bulkPickerMatches(draft);
  const total = bulkItemsFor(draft.game).length;
  const beasts = beastBulkCount(draft.game);
  const shown = Math.min(matches.length, BULK_PICKER_LIMIT);
  const parts = [`${shown} of ${matches.length} shown`, `${total} bulk items`];
  if (beasts) parts.push(`${beasts} beasts`);
  const base = parts.join(' · ');
  return matches.length > shown ? `${base} — refine the search to see the rest` : base;
}

function bulkGridMarkup(draft = state.postDraft) {
  const matches = bulkPickerMatches(draft);
  const shown = matches.slice(0, BULK_PICKER_LIMIT);
  if (!shown.length) {
    return '<div class="svc-bulk-none">No bulk items match that search. Try a shorter name or use “Other / custom item name”.</div>';
  }
  const selectedId = draft.bulkItemId;
  const selectedUnit = draft.unit;
  return shown
    .map((item) => `<button class="svc-bulk-item ${selectedId === item.id || selectedUnit === item.name ? 'is-selected' : ''}" type="button" data-action="pick-bulk-item" data-item-id="${esc(item.id)}" data-item-name="${esc(item.name)}"${item.group ? ` data-item-group="${esc(item.group)}"` : ''}${item.kind ? ` data-item-kind="${esc(item.kind)}"` : ''} title="${esc(item.name)}">
      <img src="${esc(item.icon)}" alt="" draggable="false" loading="lazy" />
      <span>${esc(item.name)}</span>
    </button>`)
    .join('');
}

function renderBulkItemPicker(draft) {
  const items = bulkItemsFor(draft.game);
  if (!state.metaLoaded) {
    return `<div class="svc-bulk-picker"><div class="svc-bulk-loading">${icon('i-bulk')} Loading item icons…</div></div>`;
  }
  if (state.bulkCustom || !items.length) {
    return `<div class="svc-bulk-custom">
      ${postInput('unit', 'e.g. Exalted Orbs', draft.unit, { extra: 'maxlength="24"' })}
      ${items.length ? `<button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="toggle-bulk-custom">${icon('i-bulk')} Pick from the ${items.length}-item list</button>` : `<span class="svc-foot-meta">Item catalog unavailable — custom name will show without an icon.</span>`}
    </div>`;
  }
  const selected = items.find((item) => item.id === draft.bulkItemId || item.name === draft.unit) || bulkItemFor(draft.unit, draft.game);
  const beasts = beastBulkCount(draft.game);
  const selectedCopy = selected
    ? bulkItemIsBeast(selected)
      ? 'Bestiary beast — shown with the generic beast icon on the card and preview.'
      : 'Icon and name come from the trade item data — shown on the card and preview.'
    : beasts
      ? `Search all ${items.length} bulk items by name, id or group (try “beast”) and pick one with its icon.`
      : `Search all ${items.length} bulk items by name and pick one with its icon.`;
  const placeholder = `Search ${items.length} bulk items — ${beasts ? 'Exalted, Waystone, Beast…' : 'Exalted, Waystone, Rune…'}`;
  return `<div class="svc-bulk-picker">
    <div class="svc-bulk-selected">
      ${selected?.icon ? `<img class="svc-item-icon-lg" src="${esc(selected.icon)}" alt="" draggable="false" />` : `<span class="svc-bulk-icon-empty">${icon('i-bulk')}</span>`}
      <span class="svc-bulk-selected-copy">
        <strong>${esc(selected?.name || 'Choose a bulk item')}</strong>
        <span>${selectedCopy}</span>
      </span>
      <button class="svc-btn svc-btn-sm" type="button" data-action="toggle-bulk-picker">${state.bulkPickerOpen ? 'Close list' : selected ? 'Change' : 'Choose item'}</button>
    </div>
    ${state.bulkPickerOpen ? `<div class="svc-bulk-panel">
      <label class="services-search svc-bulk-search">${icon('i-search')}<input id="post-bulk-search" type="search" placeholder="${esc(placeholder)}" value="${esc(state.bulkSearch)}" autocomplete="off" /></label>
      <div class="svc-bulk-grid" id="post-bulk-grid">${bulkGridMarkup(draft)}</div>
      <div class="svc-bulk-foot">
        <span id="post-bulk-count">${esc(bulkCountLabel(draft))}</span>
        ${beasts ? `<button class="svc-bulk-custom-link svc-bulk-beast-link" type="button" data-action="bulk-show-beasts" title="Show all ${beasts} Bestiary beasts">Show Beasts (${beasts})</button>` : ''}
        <button class="svc-bulk-custom-link" type="button" data-action="toggle-bulk-custom">Other / custom item name</button>
      </div>
    </div>` : ''}
  </div>`;
}

function postContactMarkup() {
  if (!state.linked) {
    return `<div class="svc-form-note">${icon('i-users')}<div><strong>Contact comes from your linked identity.</strong> Link a Services identity to publish; buyers will see the character and contact details from your profile. <button class="svc-link-btn" type="button" data-action="open-identity">Link identity</button></div></div>`;
  }
  const contact = ownContactLine();
  const character = ownUser()?.poeCharacter || ownProfile()?.character || '';
  const bits = [];
  if (character) bits.push(`character <b>${esc(character)}</b>`);
  if (contact !== '—') bits.push(`contact <b>${esc(contact)}</b>`);
  return `<div class="svc-form-note">${icon('i-users')}<div><strong>Contact comes from your linked identity.</strong> ${bits.length ? `Buyers will see your ${bits.join(' · ')}.` : 'Buyers will see your display name.'} <button class="svc-link-btn" type="button" data-action="open-identity">Edit identity</button></div></div>`;
}

function postCharacterMarkup() {
  const game = state.postDraft?.game === 'poe1' ? 'poe1' : 'poe2';
  const ggg = gggAuthForGame(game);
  if (!ggg.loggedIn || !ggg.characters.length) {
    return `<section class="svc-form-card svc-character-card">
      <h2 class="svc-form-title">${icon('i-users')} Character shown to buyers</h2>
      <p class="svc-auto-copy">${esc(ggg.loggedIn ? `No alive ${game === 'poe2' ? 'PoE 2' : 'PoE 1'} characters were returned for the current league. Refresh in the GGG account view or check GGG.` : `Log in with GGG to load your current ${game === 'poe2' ? 'PoE 2' : 'PoE 1'} character.`)}</p>
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="open-ggg-account">Login with GGG account</button>
    </section>`;
  }
  const roster = ggg.characters;
  const latest = roster.find((entry) => entry.latest) || roster[0] || null;
  const autoName = latest ? `${latest.name}${latest.level != null ? ` · L${latest.level}` : ''}` : '';
  const autoLabel = autoName ? `Auto — newest character: ${autoName}` : 'Auto — newest character';
  const options = [
    ['', autoLabel],
    ...roster.map((entry) => [entry.name, rosterLabel(entry)])
  ];
  const selected = ggg.active && roster.some((entry) => entry.name === ggg.active) ? ggg.active : '';
  return `<section class="svc-form-card svc-character-card">
    <h2 class="svc-form-title">${icon('i-users')} Character shown to buyers</h2>
  ${postField('Character', `<select class="svc-select" id="post-character" data-post-character="1" ${state.characterBusy ? 'disabled' : ''}>${options.map(([value, label]) => `<option value="${esc(value)}" ${selected === value ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`, `alive GGG characters · ${game === 'poe2' ? 'PoE 2' : 'PoE 1'}`)}
  <p class="svc-auto-copy">Only alive characters from your GGG account in the current league are listed. Pick one to override the newest character, or Auto to follow it again. Client.txt is not used for this list.</p>
  </section>`;
}

function renderPost() {
  const draft = state.postDraft;
  const group = CATEGORY_TREE[draft.category] || CATEGORY_TREE.carries;
  const subtype = group.subtypes[draft.subtype] ? draft.subtype : Object.keys(group.subtypes)[0];
  const preview = postDraftListing();
  const safety =
    draft.category === 'crafting'
      ? `<strong>In-game trades only.</strong> Never ask for account login or remote access. Collateral and materials are seller-declared and not enforced by Nyxih.`
      : draft.category === 'bulk'
        ? `<strong>In-game exchange only.</strong> No links, images or full item dumps. Keep quantities and units clear so buyers can whisper exactly what they need.`
        : draft.subtype === 'leveling'
          ? `<strong>Group play only.</strong> The buyer joins the party and plays or travels with you. Never log into the buyer's account, never level offline, and never pilot.`
          : `<strong>Keep it safe and clear.</strong> No account sharing, piloting, RMT or botting. Loot and spot rules are declared by you and should match what you do in game.`;
  const gameOptions = [['poe2', 'Path of Exile 2'], ['poe1', 'Path of Exile 1']];
  const leagueOptions = leagueEntries(draft.game).map((entry) => [entry.id, entry.text]);
  const currencyOptions = currencyList(draft.game).map((entry) => [entry.code, entry.label]);
  const selectedCurrency = currencyEntry(draft.priceCurrency, draft.game);
  const currencyControl = `<div class="svc-currency-control">${postSelect('priceCurrency', currencyOptions, draft.priceCurrency)}${selectedCurrency?.icon ? `<img class="svc-coin svc-currency-preview" src="${esc(selectedCurrency.icon)}" alt="" draggable="false" />` : ''}</div>`;
  const isCarry = draft.category === 'carries';
  const targetFromDropdown = isCarry && ['boss', 'trial'].includes(subtype);
  const priceFields = `<div class="svc-form-grid">
        ${postField('Price', postInput('priceAmount', '0 = free', draft.priceAmount, { type: 'number', extra: 'min="0" step="0.01"' }), 'optional')}
        ${postField('Currency', currencyControl)}
      </div>`;

  // Trial/Boss take their card title from the target dropdown, so the Listing
  // block is gone for them. Leveling/Map/Challenges/Other keep Title; Crafting
  // and Bulk keep their current Listing fields (Bulk both optional).
  let listingCard = '';
  if (!targetFromDropdown) {
    const bulk = draft.category === 'bulk';
    const crafting = draft.category === 'crafting';
    const titlePlaceholder = bulk
      ? 'Optional — defaults to the Bulk item'
      : crafting
        ? 'e.g. +2 skill amulet craft'
        : subtype === 'map'
          ? 'e.g. T15–T16 waystone runs'
          : subtype === 'challenges'
            ? 'e.g. 38/40 challenges'
            : subtype === 'other'
              ? 'e.g. Campaign rush'
              : 'e.g. Act 1–3 campaign carry';
    const titleField = postField(
      'Title',
      postInput('title', titlePlaceholder, draft.title, { extra: 'maxlength="80"' }),
      bulk ? 'optional · defaults to Bulk item · max 80' : 'required · max 80',
      true
    );
    const descriptionField = crafting
      ? postField('Description', postTextarea('description', 'What do you run, what should the buyer bring, and how does the party/trade work?', draft.description, 'maxlength="500"'), 'required · max 500', true)
      : bulk
        ? postField('Description', postTextarea('description', 'Optional — falls back to Listing notes when blank', draft.description, 'maxlength="500"'), 'optional · max 500', true)
        : '';
    listingCard = `<section class="svc-form-card">
        <h2 class="svc-form-title">${icon('i-star')} Listing</h2>
        ${titleField}
        ${descriptionField}
      </section>`;
  }

  let detailsFields = '';
  if (isCarry) {
    detailsFields = `
          ${targetFieldMarkup(draft)}
          <div class="svc-form-grid">
            ${['boss', 'trial'].includes(subtype) ? postField('Loot rule', postSelect('lootRule', [['carry_keeps', 'Carry keeps loot'], ['your_loot', 'Your loot'], ['split', 'Split loot']], draft.lootRule || 'carry_keeps')) : ''}
            ${postField('Open spots', postInput('spots', '1–5', draft.spots, { type: 'number', extra: 'min="1" max="5"' }), 'required · party join/leave only')}
            ${subtype === 'challenges' ? postField('Challenge count', postInput('challengeCount', '1–99', draft.challengeCount, { type: 'number', extra: 'min="1" max="99"' }), 'optional') : ''}
          </div>
          ${postField('Extra info', postTextarea('extraInfo', 'Anything else buyers should know (optional)', draft.extraInfo || '', 'maxlength="500"'), 'optional · max 500', true)}
          ${priceFields}`;
  } else if (draft.category === 'crafting') {
    detailsFields = `
          ${postField('Craft', postInput('craft', 'e.g. Essence + prefix craft for +2 skill amulet', draft.craft, { extra: 'maxlength="80"' }), 'required', true)}
          <div class="svc-form-grid">
            ${postField('Collateral', postSelect('collateral', Object.entries(COLLATERAL), draft.collateral))}
            ${postField('Materials', postSelect('materials', Object.entries(MATERIALS), draft.materials))}
            ${postField('Item', postInput('item', 'e.g. Crimson Amulet (ilvl 82)', draft.item, { extra: 'maxlength="80"' }), 'optional', true)}
          </div>
          ${priceFields}`;
  } else {
    detailsFields = `
          <div class="svc-form-grid three">
            ${postField('Bulk type', postSelect('bulkType', bulkTypeOptions(draft.game), draft.bulkType))}
            ${postField('Quantity', postInput('quantity', 'e.g. 1000', draft.quantity, { type: 'number', extra: 'min="1"' }), 'required')}
            ${postField('Minimum per trade', postInput('minQuantity', 'e.g. 100', draft.minQuantity, { type: 'number', extra: 'min="1"' }), 'optional')}
          </div>
          <div class="svc-field svc-field-wide">
            <span class="svc-field-label">Bulk item <em>required · icon picker · searchable</em></span>
            ${renderBulkItemPicker(draft)}
          </div>
          ${postField('Listing notes', postTextarea('preview', 'Optional plain-text notes (no links, no full item dumps)', draft.preview, 'maxlength="1000"'), 'optional', true)}
          ${priceFields}`;
  }
  const detailsTitle = isCarry ? 'Details' : `${group.label} details`;
  return `<div class="services-page-head">
    <div>
      <span class="services-eyebrow">Post new</span>
      <p class="services-sub">Pick a service type, add the details a buyer needs, and publish. The preview shows exactly how your card will look on the board. ${state.linked ? '' : 'You can draft freely — publishing asks you to link an identity first.'}</p>
    </div>
  </div>
  <div class="services-post-grid">
    <form class="svc-form" id="post-form" autocomplete="off" novalidate>
      <section class="svc-form-card">
        <h2 class="svc-form-title">${icon('i-services')} Service type</h2>
        <div class="svc-type-row">
          ${Object.entries(CATEGORY_TREE).map(([key, meta]) => `<button class="svc-type-card ${draft.category === key ? 'is-active' : ''}" type="button" data-action="post-category" data-category="${key}">
            ${icon(meta.icon)}<strong>${esc(meta.label)}</strong><span>${key === 'carries' ? 'Boss, trial, leveling, map, challenges' : key === 'crafting' ? 'Bench, essence, alloy, custom crafts' : 'Currency, fragments, maps, items'}</span>
          </button>`).join('')}
        </div>
        ${draft.category === 'carries' ? `<div class="svc-subtype-row">${Object.entries(group.subtypes).map(([key, label]) => `<button class="svc-subtype-pill ${subtype === key ? 'is-active' : ''}" type="button" data-action="post-subtype" data-subtype="${key}">${esc(label)}</button>`).join('')}</div>` : ''}
      </section>
      ${listingCard}
      <section class="svc-form-card">
        <h2 class="svc-form-title">${icon(group.icon)} ${esc(detailsTitle)}</h2>
        ${detailsFields}
      </section>
      <section class="svc-form-card">
        <h2 class="svc-form-title">${icon('i-services')} Game &amp; league</h2>
        <div class="svc-form-grid">
          ${postField('Game', postSelect('game', gameOptions, draft.game))}
          ${postField('League', postSelect('league', leagueOptions, draft.league))}
        </div>
        ${postCharacterMarkup()}
        ${postContactMarkup()}
        <div class="svc-form-note ${draft.category === 'crafting' || draft.subtype === 'leveling' ? 'is-warn' : ''}">${icon('i-shield')}<div>${safety}</div></div>
        <div class="svc-form-actions">
          <button class="svc-btn svc-btn-ghost" type="button" data-action="reset-post" ${state.publishing ? 'disabled' : ''}>Reset</button>
        </div>
      </section>
    </form>
    <aside class="svc-preview-pane">
      <div class="svc-preview-label"><span>Live card preview</span></div>
      ${renderListingCard(preview, { preview: true })}
      <button class="svc-btn svc-btn-publish" type="button" data-action="publish-listing" ${state.publishing ? 'disabled' : ''}>${icon('i-plus')} ${state.publishing ? 'Publishing…' : 'Publish listing'}</button>
      ${state.postError ? `<div class="svc-form-error" role="alert">${esc(state.postError)}</div>` : ''}
      <div class="svc-form-note">${icon('i-info')}<div>This is how buyers will see the listing on the live board. Publishing posts it for ${isCarry ? '1 hour' : '24 hours'}; you can ${isCarry ? 'refresh it, pause' : 'bump it, pause'}, edit spots or delete it from My listings.</div></div>
    </aside>
  </div>`;
}

/* ---------- requests ---------- */

function renderIncomingCard(request) {
  const actions = actionsForRequest(request);
  const status = request.status;
  const active = isActiveRequest(request);
  const listing = listingById(request.listingId);
  const acceptDisabled = !actions.canAccept;
  const inviteDisabled = !actions.canInvite;
  const inviteLabel = status === 'invited' ? `${icon('i-check')} Invited` : `${icon('i-users')} Invite`;
  const declineDisabled = !actions.canDecline;
  const markDoneVisible = ['accepted', 'invited'].includes(status) && active;
  const price = request.priceCurrency && Number.isFinite(Number(request.priceAmount))
    ? priceMarkup(request.priceAmount, request.priceCurrency, request.game)
    : request.displayPrice
      ? `<span class="svc-price"><span class="svc-price-note">${esc(request.displayPrice)}</span></span>`
      : '';
  return `<article class="svc-req-card ${active ? 'is-live' : ''}" data-request-card="${esc(request.id)}">
    <div class="svc-req-head">
      <div>
        <span class="svc-req-kicker">${icon('i-inbox')} Incoming request</span>
        <h3 class="svc-req-title">${esc(request.listingTitle || request.summary || 'Your listing')}</h3>
      </div>
      <span class="svc-code">${esc(request.code || 'Request')}</span>
    </div>
    <div class="svc-req-party">
      ${avatarFor({ character: request.buyerCharacter, account: request.buyerAccount })}
      <span class="svc-req-party-copy">
        <strong>${esc(request.buyerAccount || 'Buyer')}</strong>
        <span>${esc([request.buyerCharacter, request.buyerLevel != null ? `L${request.buyerLevel}` : '', request.buyerClass, request.createdAtLabel].filter(Boolean).join(' · ') || 'Buyer')}</span>
      </span>
      ${price}
    </div>
    <p class="svc-req-summary">${esc(request.summary || request.listingTitle || '')}</p>
    <div class="svc-req-actions" style="justify-content:space-between">
      <span class="svc-status svc-status-${esc(status)}">${esc(INCOMING_STATUS_LABEL[status] || status)}</span>
      ${request.sellerDone ? '<span class="svc-status svc-status-accepted">Marked done — awaiting buyer</span>' : ''}
    </div>
    ${request.notice ? `<div class="svc-inline-notice" role="status">${icon('i-info')}<span>${esc(request.notice)}</span></div>` : ''}
    ${request.message ? `<div class="svc-whisper">${icon('i-copy')}<span><b>@From ${esc(request.buyerCharacter)}:</b> ${esc(request.message)}</span></div>` : ''}
    ${active && ['accepted', 'invited'].includes(status) && listing?.category === 'carries' ? `<div class="svc-party-sync">
      <span class="svc-party-sync-icon">${icon('i-users')}</span>
      <span class="svc-party-sync-copy">
        <strong>Open-spot sync — automatic</strong>
        <span>When ${esc(request.buyerCharacter)} joins or leaves your party, Nyxih updates your open spots from Client.txt. Area changes and disconnects are ignored. You can still edit the allowance at any time.</span>
      </span>
    </div>` : ''}
    ${active ? `<div class="svc-req-actions">
        <button class="svc-btn svc-btn-positive svc-btn-sm" type="button" data-action="accept" data-request="${esc(request.id)}" ${acceptDisabled ? 'disabled' : ''}>${icon('i-check')} ${acceptDisabled ? 'Accepted' : 'Accept'}</button>
        <button class="svc-btn svc-btn-positive svc-btn-sm" type="button" data-action="invite" data-request="${esc(request.id)}" ${inviteDisabled ? 'disabled' : ''} title="${inviteDisabled ? (status === 'invited' ? 'Buyer already invited' : 'Accept the request first — one game action per click') : 'Send one /invite'}">${inviteLabel}</button>
      <button class="svc-btn svc-btn-danger svc-btn-sm" type="button" data-action="decline" data-request="${esc(request.id)}" ${declineDisabled ? 'disabled' : ''}>${icon('i-close')} Decline</button>
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="copy-reply" data-request="${esc(request.id)}">${icon('i-copy')} Copy reply</button>
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="copy-invite" data-request="${esc(request.id)}" ${['accepted', 'invited'].includes(status) ? '' : 'disabled'}>${icon('i-copy')} Copy /invite</button>
      <button class="svc-btn svc-btn-ghost svc-btn-sm svc-report-user-btn" type="button" data-action="report" data-target-type="request" data-target-id="${esc(request.id)}" data-target-label="${esc(request.buyerAccount || request.buyerCharacter || 'Buyer')}" data-target-sub="${esc(`Request ${request.code || ''} · reporting the buyer`)}">${icon('i-alert')} Report buyer</button>
        ${markDoneVisible ? `<button class="svc-btn svc-btn-positive svc-btn-sm" type="button" data-action="mark-done" data-request="${esc(request.id)}" ${actions.canMarkDone ? '' : 'disabled'}>${request.sellerDone ? 'Done — waiting' : 'Mark done'}</button>` : ''}
      ${['pending', 'seen'].includes(status) ? `<button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="open-incoming">Open popup</button>` : ''}
    </div>
    <p class="svc-req-note"><strong>One action per click.</strong> Accept sends one reply whisper; Invite is a separate <code>/invite ${esc(request.buyerCharacter)}</code> click; Decline sends a decline whisper. Mark done, completion and reviews are server state changes with no game input. The New request popup can Invite or Decline directly. Nothing is sent automatically; Copy is always available as a fallback.</p>` : ''}
  </article>`;
}

function renderIncomingHistoryRow(request) {
  const status = request.status;
  const extra = status === 'declined'
    ? (request.declineMessage || declineTextFor(request))
    : '';
  return `<div class="svc-history-row">
    <span class="svc-status svc-status-${esc(status)}">${esc(INCOMING_STATUS_LABEL[status] || status)}</span>
    <span class="svc-history-main">
      <strong>${esc(request.listingTitle || request.summary || 'Request')}</strong>
      <span>${esc(request.buyerAccount || 'Buyer')}${request.buyerCharacter ? ` · ${esc(request.buyerCharacter)}` : ''} · ${esc(request.code || '')} · ${esc(request.createdAtLabel || '')}${extra ? ` · ${esc(extra)}` : ''}</span>
    </span>
  </div>`;
}

function renderOutgoingCard(request) {
  const actions = actionsForRequest(request);
  const status = request.status;
  const seller = {
    id: request.sellerId,
    account: request.sellerAccount || 'Seller',
    character: request.sellerCharacter || request.sellerAccount || 'Seller',
    className: request.sellerClass || '',
    level: request.sellerLevel,
    linked: Boolean(request.sellerId)
  };
  const currentIndex = REQUEST_STEPS.indexOf(status);
  const stepDone = (index) => currentIndex >= index && currentIndex !== -1;
  const showTrack = ACTIVE_REQUEST_STATUSES.includes(status) || status === 'completed';
  const price = request.priceCurrency && Number.isFinite(Number(request.priceAmount))
    ? priceMarkup(request.priceAmount, request.priceCurrency, request.game)
    : request.displayPrice
      ? `<span class="svc-price"><span class="svc-price-note">${esc(request.displayPrice)}</span></span>`
      : '';
  return `<article class="svc-req-card ${status === 'completed' ? 'is-live' : ''}" data-request-card="${esc(request.id)}">
    <div class="svc-req-head">
      <div>
        <span class="svc-req-kicker">${icon('i-arrow')} Your request</span>
        <h3 class="svc-req-title">${esc(request.listingTitle || request.summary || seller.account)}</h3>
      </div>
      <span class="svc-code">${esc(request.code || 'Request')}</span>
    </div>
    <div class="svc-req-party">
      ${avatarFor(seller)}
      <span class="svc-req-party-copy">
        <strong>${esc(seller.account)}</strong>
        <span>${esc([seller.character, seller.level != null ? `L${seller.level}` : '', seller.className, request.createdAtLabel].filter(Boolean).join(' · ') || 'Seller')}</span>
      </span>
      ${price}
    </div>
    <p class="svc-req-summary">${esc(request.summary || '')}</p>
    <div class="svc-req-actions" style="justify-content:space-between">
      <span class="svc-status svc-status-${esc(status)}">${esc(OUTGOING_STATUS_LABEL[status] || status)}</span>
    </div>
    ${showTrack ? `<div class="svc-status-track" aria-label="Request progress">
      ${REQUEST_STEPS.map((step, index) => `<span class="svc-status-step ${stepDone(index) ? 'is-done' : ''} ${status === step ? 'is-current' : ''}">${step === 'pending' ? 'Request' : step === 'seen' ? 'Seen' : step === 'accepted' ? 'Accepted' : step === 'invited' ? 'Invited' : 'Completed'}</span>`).join('')}
    </div>` : ''}
    ${status === 'completed' ? `<div class="svc-whisper">${icon('i-check')}<span>Service confirmed by you. This is the only step that unlocks a review for ${esc(seller.account)}.</span></div>` : ''}
    <div class="svc-req-actions">
        ${actions.canComplete ? `<button class="svc-btn svc-btn-positive svc-btn-sm" type="button" data-action="buyer-complete" data-request="${esc(request.id)}">${icon('i-check')} I got the service</button>` : ''}
      ${actions.canCancel ? `<button class="svc-btn svc-btn-danger svc-btn-sm" type="button" data-action="cancel-outgoing" data-request="${esc(request.id)}">${icon('i-close')} Cancel request</button>` : ''}
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="copy-request" data-request="${esc(request.id)}">${icon('i-copy')} Copy request</button>
      <button class="svc-btn svc-btn-ghost svc-btn-sm svc-report-user-btn" type="button" data-action="report" data-target-type="request" data-target-id="${esc(request.id)}" data-target-label="${esc(request.sellerAccount || 'Seller')}" data-target-sub="${esc(`Request ${request.code || ''} · reporting the seller`)}">${icon('i-alert')} Report seller</button>
      ${['completed', 'cancelled', 'declined', 'expired'].includes(status) ? `<button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="tab" data-tab="board">Find more services</button>` : ''}
    </div>
    ${ACTIVE_REQUEST_STATUSES.includes(status) || status === 'completed' ? `<p class="svc-req-note"><strong>Buyer-confirmed completion.</strong> Click “I got the service” only after you actually received it. Unconfirmed requests auto-close; reviews are tied to this completed request.</p>` : ''}
  </article>`;
}

function renderOutgoingHistoryRow(request) {
  const status = request.status;
  return `<div class="svc-history-row">
    <span class="svc-status svc-status-${esc(status)}">${esc(OUTGOING_STATUS_LABEL[status] || status)}</span>
    <span class="svc-history-main">
      <strong>${esc(request.listingTitle || request.summary || 'Service request')}</strong>
      <span>${esc(request.sellerAccount || 'Seller')}${request.sellerCharacter ? ` · ${esc(request.sellerCharacter)}` : ''} · ${esc(request.code || '')} · ${esc(request.createdAtLabel || '')}</span>
    </span>
  </div>`;
}

function renderReviewBlock(request, textareaId) {
  const reviewState = reviewStateFor(request);
  if (reviewState === 'none') return '';
  const sellerName = request.sellerAccount || 'the seller';
  if (reviewState === 'posted') {
    const review = request.review || {};
    const value = Number(review.value) > 0 ? 'Good' : 'Bad';
    return `<div class="svc-review">
      <span class="svc-req-kicker">${icon('i-star')} Review posted</span>
      <h3 class="svc-review-title">Thanks — your review is live on ${esc(sellerName)}'s profile.</h3>
      <div class="svc-review-done">${icon(Number(review.value) > 0 ? 'i-thumb-up' : 'i-thumb-down')} ${value}${review.body ? ` — “${esc(review.body)}”` : ' — no written review'}</div>
      <p>Reviews are tied to completed request ${esc(request.code || '')}. ${actionsForRequest(request).canEditReview ? 'You can edit or delete it within 24 hours of posting.' : 'The edit window for this review has closed.'} Reports and reviews are self-reported signals, not proof of service.</p>
    </div>`;
  }
  if (reviewState === 'skipped') {
    return `<div class="svc-review">
      <span class="svc-req-kicker">${icon('i-star')} Review skipped</span>
      <h3 class="svc-review-title">No problem — we won't ask again for this request.</h3>
      <p>Skip is remembered on this PC. Reports and reviews are self-reported signals, not proof of service.</p>
    </div>`;
  }
  if (reviewState === 'closed') {
    return `<div class="svc-review">
      <span class="svc-req-kicker">${icon('i-star')} Review window closed</span>
      <h3 class="svc-review-title">The review window for this request has closed.</h3>
      <p>Reviews can be left for a short window after the buyer confirms a completed request.</p>
    </div>`;
  }
  const draft = reviewDraftFor(request.id);
  const error = state.reviewErrors[request.id] || '';
  const busy = state.reviewBusy === request.id;
  return `<div class="svc-review">
    <span class="svc-req-kicker">${icon('i-star')} Review request</span>
    <h3 class="svc-review-title">How was your service with ${esc(sellerName)}?</h3>
    <p>Only buyers with a completed request can review. This prompt appears after you confirm the service; Skip is remembered on this PC and never nags.</p>
    <div class="svc-thumbs">
      <button class="svc-thumb ${draft.value === 1 ? 'is-selected' : ''}" type="button" data-action="review-up" data-request="${esc(request.id)}">${icon('i-thumb-up')} Good</button>
      <button class="svc-thumb ${draft.value === -1 ? 'is-selected' : ''}" type="button" data-action="review-down" data-request="${esc(request.id)}">${icon('i-thumb-down')} Bad</button>
    </div>
    <textarea class="svc-textarea" id="${esc(textareaId || `review-body-${request.id}`)}" maxlength="200" data-review-field="body" data-request="${esc(request.id)}" placeholder="Optional short review (max 200 characters, no links)">${esc(draft.body)}</textarea>
    ${error ? `<div class="svc-form-error" role="alert">${esc(error)}</div>` : ''}
    <div class="svc-review-actions">
        <button class="svc-btn svc-btn-positive svc-btn-sm" type="button" data-action="review-submit" data-request="${esc(request.id)}" ${busy ? 'disabled' : ''}>${icon('i-check')} ${busy ? 'Posting…' : 'Post review'}</button>
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="review-skip" data-request="${esc(request.id)}">Skip</button>
      <span class="svc-foot-meta">One review per completed request</span>
    </div>
  </div>`;
}

function renderRequests() {
  const pageHead = `<div class="services-page-head">
    <div>
      <span class="services-eyebrow">Requests</span>
      <p class="services-sub">Seller side: Accept, Invite, Decline or Mark done. Buyer side: confirm you got the service, then leave a short review. Every game action is one explicit click.</p>
    </div>
    <div class="services-page-actions">
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="refresh-requests">${icon('i-refresh')} Refresh</button>
      <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="open-incoming">${icon('i-inbox')} Open incoming popup</button>
    </div>
  </div>`;
  if (!state.statusLoaded) {
    return `${pageHead}${compactEmpty('Checking Services…', 'Loading your request desk.')}`;
  }
  if (!state.linked) {
    return `${pageHead}
    <div class="services-empty">
      ${icon('i-inbox')}
      <strong>Link a Services identity to use the request desk</strong>
      <span>Browsing the board is open to everyone. Linking lets you receive requests as a seller, send requests as a buyer, and get incoming New request popups while Nyxih is running.</span>
      <div class="services-empty-actions">
        <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="open-identity">${icon('i-shield')} Link Services identity</button>
      </div>
    </div>
    ${renderRequestsSafetyNote()}`;
  }
  const seller = sellerRequests();
  const activeIn = seller.filter(isActiveRequest);
  const closedIn = seller.filter((request) => !isActiveRequest(request)).slice(0, 8);
  const buyer = buyerRequests();
  const activeOut = buyer.filter(isActiveRequest);
  const completedOut = buyer.filter((request) => request.status === 'completed');
  const closedOut = buyer.filter((request) => !isActiveRequest(request) && request.status !== 'completed').slice(0, 8);
  const promptIds = new Map();
  let promptIndex = 0;
  for (const request of completedOut) {
    if (reviewStateFor(request) === 'prompt') {
      promptIds.set(request.id, promptIndex === 0 ? 'review-body' : `review-body-${request.id}`);
      promptIndex += 1;
    }
  }
  const loading = !state.requestsLoaded && !state.requestsError;
  let incomingBody;
  if (loading) {
    incomingBody = compactEmpty('Loading incoming requests…', 'Checking your seller request desk.');
  } else if (state.requestsError) {
    incomingBody = compactEmpty('Could not load requests', state.requestsError, `<button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="refresh-requests">${icon('i-refresh')} Retry</button>`);
  } else if (!activeIn.length) {
    incomingBody = compactEmpty('No incoming requests yet', 'When a buyer requests one of your open listings it appears here and in the New request popup.');
  } else {
    incomingBody = activeIn.map(renderIncomingCard).join('');
  }
  const incomingHistory = closedIn.length
    ? `<div class="svc-history"><span class="svc-history-title">Recent incoming</span>${closedIn.map(renderIncomingHistoryRow).join('')}</div>`
    : '';
  let outgoingBody;
  if (loading) {
    outgoingBody = compactEmpty('Loading outgoing requests…', 'Checking your buyer request desk.');
  } else if (state.requestsError) {
    outgoingBody = compactEmpty('Could not load requests', state.requestsError, `<button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="refresh-requests">${icon('i-refresh')} Retry</button>`);
  } else if (!activeOut.length && !completedOut.length && !closedOut.length) {
    outgoingBody = compactEmpty('No outgoing requests yet', 'Use Request on an available listing to ask for a service. Your pending, active and completed requests appear here.');
  } else {
    outgoingBody = [
      ...activeOut.map(renderOutgoingCard),
      ...completedOut.map((request) => `${renderOutgoingCard(request)}${renderReviewBlock(request, promptIds.get(request.id))}`),
      closedOut.length ? `<div class="svc-history"><span class="svc-history-title">Recent outgoing</span>${closedOut.map(renderOutgoingHistoryRow).join('')}</div>` : ''
    ].join('');
  }
  return `${pageHead}
  <div class="services-req-grid">
    <section>
      <div class="svc-form-title" style="margin-bottom:7px">${icon('i-inbox')} Incoming — you as seller</div>
      ${incomingBody}
      ${incomingHistory}
    </section>
    <section>
      <div class="svc-form-title" style="margin-bottom:7px">${icon('i-arrow')} Outgoing — you as buyer</div>
      ${outgoingBody}
    </section>
  </div>
  ${renderRequestsSafetyNote()}`;
}

function renderRequestsSafetyNote() {
  return `<div class="svc-form-note" style="margin-top:12px">
    ${icon('i-shield')}
    <div><strong>One click, one game action.</strong> Accept sends one reply whisper; Invite sends one <code>/invite</code>; Decline sends one decline whisper; Mark done, completion and reviews are server state changes with no game input. Open spots follow only party join/leave lines in Client.txt; the seller can edit the 0–5 allowance at any time. Nyxih never auto-accepts, auto-invites or retries. Copy is always available as a fallback.</div>
  </div>`;
}

/* ---------- my listings ---------- */

function renderMyListings() {
  const pageHead = `<div class="services-page-head">
    <div>
      <span class="services-eyebrow">My listings</span>
      <p class="services-sub">Manage the listings tied to your Services identity. Presence changes on the left affect whether your open listings show under “Available now”.</p>
    </div>
    <div class="services-page-actions">
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="refresh-my">${icon('i-refresh')} Refresh</button>
      <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="tab" data-tab="post">${icon('i-plus')} Post new</button>
    </div>
  </div>`;
  if (!state.statusLoaded) {
    return `${pageHead}${compactEmpty('Checking Services…', 'Loading your listings.')}`;
  }
  if (!state.linked) {
    return `${pageHead}
    <div class="services-empty">
      ${icon('i-services')}
      <strong>Link a Services identity to post listings</strong>
      <span>Browsing is open to everyone. Link a profile to publish carries, crafting services or bulk exchange listings and appear as Available now.</span>
      <div class="services-empty-actions">
        <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="open-identity">${icon('i-shield')} Link Services identity</button>
      </div>
    </div>`;
  }
  const own = state.myListings;
  const user = ownUser() || {};
  const totals = ownRatingTotals();
  const loading = !state.myLoaded && !state.myError;
  let listBody;
  if (loading) {
    listBody = compactEmpty('Loading your listings…', 'Checking listings tied to your Services identity.');
  } else if (state.myError) {
    listBody = compactEmpty('Could not load your listings', state.myError, `<button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="refresh-my">${icon('i-refresh')} Retry</button>`);
  } else if (!own.length) {
    listBody = `<div class="services-empty">${icon('i-services')}<strong>No listings yet</strong><span>Post a carry, crafting service or bulk exchange to put it on the board.</span><div class="services-empty-actions"><button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="tab" data-tab="post">${icon('i-plus')} Post new</button></div></div>`;
  } else {
    listBody = own.map((listing) => {
      const group = CATEGORY_TREE[listing.category] || CATEGORY_TREE.carries;
      const incomingCount = incomingForListing(listing.id);
      const spots = listing.details?.spots;
      const spotsText = listing.category === 'carries' && spots !== undefined && spots !== null
        ? ` · ${Number(spots)} open spot${Number(spots) === 1 ? '' : 's'}`
        : '';
      const full = listing.status === 'full';
      const canRepost = full && Number(spots) > 0;
      const statusLabel = listing.status === 'open'
        ? 'Open'
        : listing.status === 'paused'
          ? 'Paused'
          : full
            ? (canRepost ? 'Ready to repost' : 'Full — hidden')
            : 'Expired';
      const expiryText = full
        ? (canRepost ? 'Repost is ready' : 'Hidden until a party member leaves')
        : (listing.expiresLabel || '—');
      const expired = listing.status === 'expired';
      const confirming = state.deleteConfirm === listing.id;
      return `<div class="svc-my-item">
        <article class="svc-my-row">
          <span class="svc-tag svc-tag-${group.accent}">${icon(group.icon)}${esc(group.subtypes[listing.subtype] || listing.subtype || group.label)}</span>
          <span class="svc-my-row-main">
            <strong>${esc(listing.title)}</strong>
            <span>${esc(priceText(listing.priceAmount, listing.priceCurrency, listing.game))} · ${esc(statusLabel)}${esc(spotsText)} · ${esc(expiryText)} · ${listing.category === 'carries' ? 'refreshed' : 'bumped'} ${esc(listing.bumpedLabel || 'just now')}</span>
          </span>
          <span class="svc-my-row-side">
            ${incomingCount ? `<span class="svc-status svc-status-pending">${incomingCount} request${incomingCount === 1 ? '' : 's'}</span>` : ''}
            ${listing.category === 'carries' && listing.status !== 'expired' ? `<button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="edit-spots" data-listing="${esc(listing.id)}">Edit spots</button>` : ''}
            ${listing.status === 'open' ? `<button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="bump-listing" data-listing="${esc(listing.id)}">${listing.category === 'carries' ? 'Refresh' : 'Bump'}</button>` : ''}
            ${full ? `<button class="svc-btn ${canRepost ? 'svc-btn-primary' : 'svc-btn-ghost'} svc-btn-sm" type="button" data-action="repost-listing" data-listing="${esc(listing.id)}" ${canRepost ? '' : 'disabled'} title="${canRepost ? 'Reopen this listing for another hour' : 'No party spot is open yet'}">${icon('i-refresh')} Repost</button>` : ''}
            ${['open', 'paused'].includes(listing.status) ? `<button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="pause-listing" data-listing="${esc(listing.id)}">${listing.status === 'open' ? 'Pause' : 'Resume'}</button>` : ''}
            ${incomingCount ? `<button class="svc-btn svc-btn-sm" type="button" data-action="tab" data-tab="requests">Incoming</button>` : ''}
            <button class="svc-btn svc-btn-danger svc-btn-sm" type="button" data-action="delete-listing" data-listing="${esc(listing.id)}">Delete</button>
          </span>
        </article>
        ${confirming ? `<div class="svc-confirm">
          <div><strong>Delete “${esc(listing.title)}”?</strong> This removes the listing from the board and cancels any active requests for it. This cannot be undone.</div>
          <div class="svc-confirm-actions">
            <button class="svc-btn svc-btn-danger svc-btn-sm" type="button" data-action="delete-listing-confirm" data-listing="${esc(listing.id)}">${icon('i-close')} Delete listing</button>
            <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="delete-listing-cancel">Keep listing</button>
          </div>
        </div>` : ''}
        ${expired ? `<div class="svc-inline-notice">${icon('i-info')}<span>This listing has expired and is no longer on the board. Post a new one to advertise again.</span></div>` : ''}
        ${full ? `<div class="svc-inline-notice">${icon('i-info')}<span>${canRepost ? 'A party spot is open. Repost reopens this same listing for another hour without rebuilding it.' : 'Full — hidden from the board. Only real party joins and leaves from your Client.txt change this count; Repost becomes available when a party member leaves.'}</span></div>` : ''}
      </div>`;
    }).join('');
  }
  return `${pageHead}
  <div class="services-my-grid">
    <section class="svc-my-list">
      ${listBody}
      <div class="svc-form-note" style="margin-top:2px">${icon('i-info')}<div><strong>Listing limits (server-enforced):</strong> up to 5 active listings. Carries last 1 hour and can be refreshed every 30 minutes; bulk exchange and crafting services last 24 hours and can be bumped once per hour. Carries hide automatically when their party spots fill, stay reusable as Full, and can be reposted for another hour after a party member leaves. Only party join/leave lines in your Client.txt update spots; you can edit the 0–5 allowance at any time.</div></div>
    </section>
    <aside class="svc-me-panel">
      <div class="services-me-top">
        <span class="services-avatar" aria-hidden="true">${esc(initials(user.poeCharacter || user.displayName || '?'))}</span>
        <span class="services-me-copy">
          <strong>${esc(user.displayName || 'Linked identity')}</strong>
          <span>${esc(ownIdentityMeta())}</span>
        </span>
      </div>
      <span class="services-linked-chip">${icon('i-shield')} Linked via Nyxih login</span>
      <div class="services-id-rows">
        <span><b>Source</b> Nyxih login · service token encrypted on this PC</span>
      </div>
      <div class="svc-me-stats">
        <div class="svc-me-stat"><b>${totals.up}</b><span>Good</span></div>
        <div class="svc-me-stat"><b>${totals.down}</b><span>Bad</span></div>
        <div class="svc-me-stat"><b>${totals.completed}</b><span>completed</span></div>
      </div>
      <div class="svc-me-panel-actions">
        <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="open-reviews" data-seller="${esc(user.id || '')}">${icon('i-star')} Reviews</button>
        <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="open-identity">${icon('i-shield')} Identity</button>
      </div>
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="help">${icon('i-info')} How it works</button>
      <p class="services-side-note">Identity is linked through your Nyxih login, not verified by GGG OAuth. The service token is stored encrypted on this PC; the server stores only its hash.</p>
    </aside>
  </div>`;
}

/* ---------- modals ---------- */

function renderRequestModal() {
  if (!state.modal || state.modal.type !== 'request') return '';
  const modal = state.modal;
  const listing = modal.listing || listingById(modal.listingId);
  if (!listing) return '';
  const seller = sellerOf(listing);
  const prep = modal.prep;
  const title = listing.title || prep?.request?.summary || 'Send request';
  return `<div class="svc-modal-backdrop" data-modal-backdrop="1">
    <div class="svc-modal" role="dialog" aria-modal="true" aria-label="Send request">
      <div class="svc-modal-head">
        <div>
          <span class="svc-modal-kicker">${icon('i-arrow')} Send request</span>
          <h2 class="svc-modal-title">${esc(title)}</h2>
          <p class="svc-modal-sub">${esc(seller.account)}${seller.character ? ` · ${esc(seller.character)}` : ''} · ${esc(priceText(listing.priceAmount, listing.priceCurrency, listing.game))}</p>
        </div>
        <button class="svc-modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="svc-modal-body">
        ${modal.loading
          ? `<div class="svc-bulk-loading">${icon('i-refresh')} Preparing request…</div>`
          : prep
            ? `<div class="svc-req-party">
                ${avatarFor(seller)}
                <span class="svc-req-party-copy"><strong>${esc(seller.account)}</strong><span>${esc(soldMetaLine(seller) || 'Seller')} · ${esc(presenceLabel(seller))}</span></span>
                ${priceMarkup(listing.priceAmount, listing.priceCurrency, listing.game)}
              </div>
              ${modal.error ? `<div class="svc-form-error" role="alert">${esc(modal.error)}</div>` : ''}`
            : `<div class="svc-form-error" role="alert">${esc(modal.error || 'Could not prepare the request.')}</div>
              <div class="svc-modal-info">${icon('i-info')}<div>No request was created. Close this dialog and try again, or check the board for another available seller.</div></div>`}
      </div>
      <div class="svc-modal-actions">
        ${prep
          ? `<button class="svc-btn svc-btn-positive" type="button" data-action="send-request" ${modal.busy ? 'disabled' : ''}>${icon('i-arrow')} ${modal.busy ? 'Sending…' : 'Send request'}</button>
             <button class="svc-btn svc-btn-ghost" type="button" data-action="close-modal" ${modal.busy ? 'disabled' : ''}>Cancel</button>`
          : `<button class="svc-btn svc-btn-primary" type="button" data-action="retry-prepare" data-listing="${esc(listing.id)}" ${modal.loading ? 'disabled' : ''}>${icon('i-refresh')} ${modal.loading ? 'Preparing…' : 'Try again'}</button>
             <button class="svc-btn svc-btn-ghost" type="button" data-action="close-modal">Close</button>`}
      </div>
    </div>
  </div>`;
}

function renderHelpModal() {
  if (!state.modal || state.modal.type !== 'help') return '';
  return `<div class="svc-modal-backdrop" data-modal-backdrop="1">
    <div class="svc-modal" role="dialog" aria-modal="true" aria-label="How Services works">
      <div class="svc-modal-head">
        <div>
          <span class="svc-modal-kicker">${icon('i-info')} How Services works</span>
          <h2 class="svc-modal-title">A listing board for in-game services</h2>
          <p class="svc-modal-sub">Carries, crafting help and bulk exchange — with presence so you know who is actually online.</p>
        </div>
        <button class="svc-modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="svc-modal-body">
        <ul class="svc-help-list">
          <li>${icon('i-users')}<span><strong>Presence:</strong> sellers show Available, AFK or Offline. While you are in game, AFK and return are read from Client.txt; “Available now” hides AFK/offline sellers. Listings are not deleted when someone goes offline.</span></li>
          <li>${icon('i-inbox')}<span><strong>Requests:</strong> clicking Request sends one whisper — <code>/w Name requests: …</code>. The seller sees a minimal <strong>New request</strong> popup with Invite / Decline. Invite sends one <code>/invite</code>; Decline sends a polite “your request was declined” whisper. The desk keeps Accept, Copy, Mark done and open-spot sync.</span></li>
          <li>${icon('i-users')}<span><strong>Open spots:</strong> the advertiser sets a base allowance (1–5 when posting) and can edit it anytime. Only accepted/invited buyers actually joining or leaving your <strong>party</strong> change open spots from Client.txt; area changes and disconnects do not count. When spots reach 0 the carry hides as Full, and a party leave makes the same listing ready to Repost.</span></li>
          <li>${icon('i-check')}<span><strong>Completion:</strong> the buyer confirms “I got the service”; only that unlocks a review. Unconfirmed requests auto-close.</span></li>
          <li>${icon('i-star')}<span><strong>Reviews:</strong> one Good or Bad vote plus optional short text per completed request; no open voting or star ratings. Self-reported signal, not proof.</span></li>
          <li>${icon('i-shield')}<span><strong>Safety:</strong> listing board only — no payments, escrow, account access or automation. Leveling is group play only; crafting is in-game trades with collateral.</span></li>
        </ul>
        <div class="svc-modal-info">${icon('i-info')}<div><strong>Live services:</strong> listings, presence, requests, reviews and reports come from the Nyxih Services backend through the desktop bridge. This window never talks to the network or holds the service token; the main process stores the token encrypted on this PC. ${state.online ? 'The service is online right now.' : 'The service is currently offline — check your connection and retry.'}</div></div>
      </div>
      <div class="svc-modal-actions">
        <button class="svc-btn svc-btn-primary" type="button" data-action="close-modal">Got it</button>
      </div>
    </div>
  </div>`;
}

function renderReportModal() {
  if (!state.modal || state.modal.type !== 'report') return '';
  const report = state.report || {};
  const kind = { listing: 'listing', user: 'seller', review: 'review', request: 'request' }[report.targetType] || 'report';
  const aria = `Report ${kind}`;
  return `<div class="svc-modal-backdrop" data-modal-backdrop="1">
    <div class="svc-modal" role="dialog" aria-modal="true" aria-label="${aria}">
      <div class="svc-modal-head">
        <div>
          <span class="svc-modal-kicker">${icon('i-alert')} Report ${esc(kind)}</span>
          <h2 class="svc-modal-title">${esc(report.targetLabel || 'Report')}</h2>
          <p class="svc-modal-sub">${esc(report.targetSub || 'Reports go to moderation; no game input is sent.')}</p>
        </div>
        <button class="svc-modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="svc-modal-body">
        <label class="svc-field">
          <span class="svc-field-label">Reason</span>
          <select class="svc-select" data-report-field="reason">
            ${REPORT_REASONS.map(([key, label]) => `<option value="${key}" ${state.report.reason === key ? 'selected' : ''}>${esc(label)}</option>`).join('')}
          </select>
        </label>
        <label class="svc-field">
          <span class="svc-field-label">Short note <em>optional</em></span>
          <textarea class="svc-textarea" id="report-note" data-report-field="note" maxlength="500" placeholder="What happened? Plain text only.">${esc(report.note || '')}</textarea>
        </label>
        <div class="svc-modal-info">${icon('i-shield')}<div>Reports go to moderation. Repeated fake reports are rate-limited. Banned services include account sharing, piloting, RMT, botting and automation.</div></div>
        ${report.error ? `<div class="svc-form-error" role="alert">${esc(report.error)}</div>` : ''}
      </div>
      <div class="svc-modal-actions">
        <button class="svc-btn svc-btn-primary" type="button" data-action="submit-report" ${report.busy ? 'disabled' : ''}>${icon('i-alert')} ${report.busy ? 'Submitting…' : 'Submit report'}</button>
        <button class="svc-btn svc-btn-ghost" type="button" data-action="close-modal" ${report.busy ? 'disabled' : ''}>Cancel</button>
      </div>
    </div>
  </div>`;
}

function renderReviewsModal() {
  if (!state.modal || state.modal.type !== 'reviews') return '';
  const seller = state.modal.seller || { id: state.modal.sellerId, account: 'Seller', character: '', className: '', level: null, rating: { up: 0, down: 0, completed: 0 } };
  const cache = state.reviewsCache[state.modal.sellerId];
  const actionRating = seller.rating || { up: 0, down: 0, completed: 0 };
  const totals = cache?.summary
    ? {
        up: Number(cache.summary.positive) || 0,
        down: Number(cache.summary.negative) || 0,
        completed: Number(cache.summary.completedRequests) || 0
      }
    : actionRating;
  const reviews = cache?.reviews || [];
  const metaLine = soldMetaLine(seller);
  let body;
  if (state.modal.loading) {
    body = `<div class="svc-bulk-loading">${icon('i-refresh')} Loading reviews…</div>`;
  } else if (state.modal.error) {
    body = `<div class="svc-form-error" role="alert">${esc(state.modal.error)}</div>
      <div class="svc-modal-actions"><button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="retry-reviews">${icon('i-refresh')} Retry</button></div>`;
  } else if (reviews.length) {
    body = `<div class="svc-modal-list">${reviews.map((review) => `<div class="svc-review-row">
      <div class="svc-review-row-head">
        ${icon(review.value > 0 ? 'i-thumb-up' : 'i-thumb-down', review.value > 0 ? 'up' : 'down')}
        <b>${esc(review.buyer)}</b>${review.ago ? ` · ${esc(review.ago)}` : ''}
      </div>
      <p>${esc(review.body || 'No written review.')}</p>
      <button class="svc-btn svc-btn-ghost svc-btn-sm svc-report-user-btn" type="button" data-action="report" data-target-type="review" data-target-id="${esc(review.id)}" data-target-label="${esc(`Review by ${review.buyer}`)}" data-target-sub="${esc(`Review on ${seller.account || 'this seller'} · reports go to moderation`)}">${icon('i-alert')} Report review</button>
    </div>`).join('')}</div>`;
  } else {
    body = `<div class="svc-form-note">${icon('i-info')}<div>No reviews yet. Reviews unlock only after a buyer confirms a completed request.</div></div>`;
  }
  return `<div class="svc-modal-backdrop" data-modal-backdrop="1">
    <div class="svc-modal" role="dialog" aria-modal="true" aria-label="Seller reviews">
      <div class="svc-modal-head">
        <div>
          <span class="svc-modal-kicker">${icon('i-star')} Seller reviews</span>
          <h2 class="svc-modal-title">${esc(seller.account || 'Seller')}</h2>
          <p class="svc-modal-sub">${esc([metaLine, `${totals.up} good · ${totals.down} bad · ${totals.completed} completed Nyxih requests`].filter(Boolean).join(' · '))}</p>
        </div>
        <button class="svc-modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="svc-modal-body">
        ${body}
        <div class="svc-modal-info">${icon('i-shield')}<div>Only the buyer of a completed Nyxih request can leave one Good or Bad vote and an optional short review. No open voting, no star ratings; reviews are self-reported.</div></div>
      </div>
      <div class="svc-modal-actions">
        <button class="svc-btn svc-btn-primary" type="button" data-action="close-modal">Close</button>
      </div>
    </div>
  </div>`;
}

function renderSpotsModal() {
  if (!state.modal || state.modal.type !== 'spots') return '';
  const listing = myListingById(state.modal.listingId);
  if (!listing || !isOwnListing(listing)) return '';
  const current = listing.baseSpots != null ? Number(listing.baseSpots) : Number(listing.details?.spots ?? 0);
  const value = state.spotsDraft.listingId === listing.id ? state.spotsDraft.value : String(current);
  const statusText = listing.status === 'open'
    ? 'Open'
    : listing.status === 'paused'
      ? 'Paused'
      : listing.status === 'full'
        ? 'Full — hidden'
        : 'Expired';
  return `<div class="svc-modal-backdrop" data-modal-backdrop="1">
    <div class="svc-modal" role="dialog" aria-modal="true" aria-label="Edit party spots">
      <div class="svc-modal-head">
        <div>
          <span class="svc-modal-kicker">${icon('i-users')} Edit party spots</span>
          <h2 class="svc-modal-title">${esc(listing.title)}</h2>
          <p class="svc-modal-sub">${esc(priceText(listing.priceAmount, listing.priceCurrency, listing.game))} · ${statusText}</p>
        </div>
        <button class="svc-modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="svc-modal-body">
        <label class="svc-field">
          <span class="svc-field-label">Free spot allowance <em>0–5 · includes the poster's party</em></span>
          <select class="svc-select" id="spots-value" data-spots-field="value">
            ${[0, 1, 2, 3, 4, 5].map((count) => `<option value="${count}" ${String(value) === String(count) ? 'selected' : ''}>${count} free spot${count === 1 ? '' : 's'}${count === 0 ? ' — full' : ''}</option>`).join('')}
          </select>
        </label>
        <div class="svc-form-note">
          ${icon('i-info')}
          <div><strong>This sets your total free-spot allowance.</strong> Nyxih subtracts each accepted/invited buyer who actually joins your <strong>party</strong> and adds the spot back when they leave the party. It never counts area joins, disconnects or sent invites. Your new allowance is recalculated against the current party immediately.</div>
        </div>
        ${state.spotsError ? `<div class="svc-form-error" role="alert">${esc(state.spotsError)}</div>` : ''}
        <div class="svc-modal-info">${icon('i-users')}<div>Only “has joined the party” and “has left the party” lines in your Client.txt count. Nothing is sent to the game from this dialog.</div></div>
      </div>
      <div class="svc-modal-actions">
        <button class="svc-btn svc-btn-primary" type="button" data-action="save-spots" ${state.spotsBusy ? 'disabled' : ''}>${icon('i-check')} ${state.spotsBusy ? 'Saving…' : 'Save spots'}</button>
        <button class="svc-btn svc-btn-ghost" type="button" data-action="close-modal" ${state.spotsBusy ? 'disabled' : ''}>Cancel</button>
      </div>
    </div>
  </div>`;
}

function renderIdentityModal() {
  if (!state.modal || state.modal.type !== 'identity' || !state.identity) return '';
  const identity = state.identity;
  const fields = identity.fields;
  const linked = state.linked;
  const user = ownUser() || {};
  const confirm = identity.confirm;
  const identityGame = currentGameForIdentity();
  const ggg = gggAuthForGame(identityGame);
  const roster = ggg.characters;
  const loggedIn = ggg.loggedIn;
  const useRoster = loggedIn && roster.length > 0;
  const needsLogin = !loggedIn;
  const selectedEntry = useRoster
    ? roster.find((entry) => String(entry.name).toLowerCase() === String(ggg.character || '').toLowerCase()) ||
      roster.find((entry) => entry.latest) ||
      roster[0]
    : null;
  const gameLabel = identityGame === 'poe2' ? 'Path of Exile 2' : 'Path of Exile';
  const accountName = String(user.poeAccount || ggg.account || state.gggAccount || '').trim();
  const characterLabel = selectedEntry
    ? `${selectedEntry.name}${selectedEntry.level != null ? ` · L${selectedEntry.level}` : ''}${selectedEntry.className ? ` · ${selectedEntry.className}` : ''}`
    : String(user.poeCharacter || ownProfile()?.character || '').trim();
  let gggStatusText = '';
  if (state.charactersBusy) gggStatusText = 'Loading characters from your GGG account…';
  else if (state.gggError) gggStatusText = state.gggError;
  else if (loggedIn) {
    const who = ggg.account
      ? `Logged in as ${ggg.account}.`
      : state.gggAccount
        ? `Logged in as ${state.gggAccount}.`
        : 'Logged in to GGG.';
    gggStatusText = roster.length
      ? `${who} ${roster.length} ${gameLabel} character${roster.length === 1 ? '' : 's'} loaded. Change character in the Companion GGG account view.`
      : `${who} No alive ${gameLabel} characters were returned. Wait a moment and press Refresh characters; if it stays empty, check GGG is logged in to the right game/league.`;
  } else {
    gggStatusText = `Log in with GGG in the Companion GGG account view to load your ${gameLabel} characters.`;
  }
  const submitDisabled = identity.busy || identity.refreshing || !useRoster;
  const gggRow = loggedIn
    ? `<div class="svc-auto-row ggg-row">
        <div class="svc-auto-copy">${icon('i-users')}<div><strong>GGG account characters</strong><span>${esc(gggStatusText)}</span></div></div>
        <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="refresh-ggg" ${state.charactersBusy ? 'disabled' : ''}>${icon('i-refresh')} ${state.charactersBusy ? 'Loading…' : 'Refresh characters'}</button>
        <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="open-ggg-account">Change character</button>
      </div>`
    : '';
  const loginPrompt = `<div class="svc-login-prompt">
      <div class="svc-login-prompt-head">${icon('i-users')}<strong>Log in with GGG to load your characters</strong></div>
      <p>Your character comes only from your live GGG account: alive characters in <strong>${esc(gameLabel)}</strong> and the league you are playing now. Old, deleted, Standard and Client.txt characters are not used.</p>
      <p>Log in with your GGG username and password in the Companion GGG account view; it clears old GGG sessions, cookies and cached pages first.</p>
      <p>Linking creates a random Services token on this PC; the server stores only its hash. No PoE passwords or session cookies are sent to the Services backend.</p>
      <div class="svc-confirm-actions">
        <button class="svc-btn svc-btn-primary" type="button" data-action="open-ggg-account">Login with GGG account</button>
        <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="refresh-ggg" ${state.charactersBusy ? 'disabled' : ''}>${icon('i-refresh')} Refresh</button>
      </div>
    </div>`;
  return `<div class="svc-modal-backdrop" data-modal-backdrop="1">
    <div class="svc-modal svc-identity-modal" role="dialog" aria-modal="true" aria-label="${linked ? 'Services identity' : 'Link Services identity'}">
      <div class="svc-modal-head">
        <div>
          <span class="svc-modal-kicker">${icon('i-shield')} ${linked ? 'Services identity' : 'Link identity'}</span>
          <h2 class="svc-modal-title">${linked ? esc(user.displayName || 'Your Services identity') : 'Link a Services identity'}</h2>
          <p class="svc-modal-sub">${linked
            ? 'Your Services character follows the character selected in the Companion GGG account view. You can unlink this PC below.'
            : 'Browsing is open to everyone. Log in with GGG first and select your character in the Companion GGG account view; linking is local to this PC and lets you post listings, send requests, set presence and receive incoming request popups.'}</p>
        </div>
        <button class="svc-modal-close" type="button" data-action="close-modal" aria-label="Close" ${identity.busy ? 'disabled' : ''}>×</button>
      </div>
      <div class="svc-modal-body">
        ${linked
          ? `<div class="services-id-rows">
              <span><b>Account</b> ${esc(accountName || '—')} · <b>Character</b> ${esc(characterLabel || '—')}</span>
              <span><b>Source</b> Linked via Nyxih login on this PC. Service token is stored encrypted with Windows DPAPI; the server stores only its hash.</span>
              <span><b>Service</b> ${state.online ? 'Online' : 'Offline'}${user.banned ? ' · Account banned — posting and requests are blocked' : ''}</span>
            </div>`
          : ''}
        ${confirm === 'unlink'
          ? `<div class="svc-confirm">
              <div><strong>Unlink this PC?</strong> The Services token is removed from this PC and presence stops. Your listings, requests and reviews stay on the server. You can link again later and keep the same identity only if you still have the token — otherwise a new identity is created.</div>
              <div class="svc-confirm-actions">
                <button class="svc-btn svc-btn-danger svc-btn-sm" type="button" data-action="identity-confirm-unlink" ${identity.busy ? 'disabled' : ''}>${icon('i-close')} ${identity.busy ? 'Unlinking…' : 'Confirm unlink'}</button>
                <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="identity-confirm-cancel" ${identity.busy ? 'disabled' : ''}>Keep linked</button>
              </div>
            </div>`
          : confirm === 'delete'
            ? `<div class="svc-confirm">
                <div><strong>Delete Services data?</strong> This permanently deletes your Services identity, listings, requests and reviews from the server, then unlinks this PC. This cannot be undone.</div>
                <div class="svc-confirm-actions">
                  <button class="svc-btn svc-btn-danger svc-btn-sm" type="button" data-action="identity-confirm-delete" ${identity.busy ? 'disabled' : ''}>${icon('i-close')} ${identity.busy ? 'Deleting…' : 'Delete Services data'}</button>
                  <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="identity-confirm-cancel" ${identity.busy ? 'disabled' : ''}>Cancel</button>
                </div>
              </div>`
            : needsLogin
              ? loginPrompt
              : `${gggRow}
                ${useRoster
                  ? ''
                  : `<p class="svc-auto-copy">Pick your character in the Companion GGG account view, then press Refresh characters.</p>`}
                <div class="svc-modal-info">${icon('i-shield')}<div><strong>Your characters:</strong> your Character and Level come from the character selected in the Companion GGG account view — alive characters in the game and league you are playing now. Deleted, old-league and Client.txt characters are not shown or used here. One GGG login powers Trade Search, Live Search and Services; linking creates a random Services token on this PC and the server stores only its hash. No PoE passwords or session cookies are sent to the Services backend. ${user.banned ? '<strong>This Services account is banned; posting and requests are blocked.</strong>' : ''}</div></div>`
        }
        ${identity.error ? `<div class="svc-form-error" role="alert">${esc(identity.error)}</div>` : ''}
      </div>
      <div class="svc-modal-actions">
        ${confirm
          ? `<button class="svc-btn svc-btn-ghost" type="button" data-action="identity-confirm-cancel" ${identity.busy ? 'disabled' : ''}>Back</button>`
          : needsLogin
            ? `<button class="svc-btn svc-btn-primary" type="button" data-action="identity-submit" disabled title="Log in with GGG and choose a character first">${icon('i-shield')} ${linked ? 'Save changes' : 'Link identity'}</button>
               <button class="svc-btn svc-btn-ghost" type="button" data-action="close-modal" ${identity.busy ? 'disabled' : ''}>Close</button>`
            : linked
              ? `<button class="svc-btn svc-btn-primary" type="button" data-action="identity-submit" ${submitDisabled ? 'disabled' : ''}>${icon('i-check')} ${identity.busy ? 'Saving…' : 'Save changes'}</button>
                 <button class="svc-btn svc-btn-danger" type="button" data-action="identity-unlink" ${identity.busy ? 'disabled' : ''}>Unlink this PC</button>
                 <button class="svc-btn svc-btn-danger" type="button" data-action="identity-delete" ${identity.busy ? 'disabled' : ''}>Delete Services data</button>
                 <button class="svc-btn svc-btn-ghost" type="button" data-action="close-modal" ${identity.busy ? 'disabled' : ''}>Close</button>`
              : `<button class="svc-btn svc-btn-primary" type="button" data-action="identity-submit" ${submitDisabled ? 'disabled' : ''}>${icon('i-shield')} ${identity.busy ? 'Linking…' : 'Link identity'}</button>
                 <button class="svc-btn svc-btn-ghost" type="button" data-action="close-modal" ${identity.busy ? 'disabled' : ''}>Cancel</button>`}
      </div>
    </div>
  </div>`;
}
function renderModal() {
  if (!state.modal) return '';
  if (state.modal.type === 'request') return renderRequestModal();
  if (state.modal.type === 'help') return renderHelpModal();
  if (state.modal.type === 'report') return renderReportModal();
  if (state.modal.type === 'reviews') return renderReviewsModal();
  if (state.modal.type === 'spots') return renderSpotsModal();
  if (state.modal.type === 'identity') return renderIdentityModal();
  return '';
}

function renderContent() {
  if (state.tab === 'post') return renderPost();
  if (state.tab === 'requests') return renderRequests();
  if (state.tab === 'my') return renderMyListings();
  return renderBoard();
}

function renderApp() {
  return `<div class="services-shell">
    ${renderTopbar()}
    ${renderBanners()}
    <div class="services-layout">
      ${renderSidebar()}
      <main class="services-content" id="services-content">${renderContent()}</main>
    </div>
  </div>
  ${renderModal()}
  ${state.toast ? `<div class="svc-toast" role="status">${esc(state.toast)}</div>` : ''}`;
}

function render({ keepScroll = true } = {}) {
  const root = document.getElementById('services-root');
  if (!root) return;
  const active = document.activeElement;
  const activeId = active && active.id && root.contains(active) ? active.id : null;
  const selectionStart = activeId && typeof active.selectionStart === 'number' ? active.selectionStart : null;
  const selectionEnd = activeId && typeof active.selectionEnd === 'number' ? active.selectionEnd : null;
  const previousContent = root.querySelector('.services-content');
  const scrollTop = keepScroll && previousContent ? previousContent.scrollTop : 0;
  root.innerHTML = renderApp();
  const nextContent = root.querySelector('.services-content');
  if (nextContent) nextContent.scrollTop = scrollTop;
  if (activeId) {
    const restored = document.getElementById(activeId);
    if (restored && typeof restored.focus === 'function') {
      restored.focus({ preventScroll: true });
      if (selectionStart !== null && typeof restored.setSelectionRange === 'function') {
        try { restored.setSelectionRange(selectionStart, selectionEnd); } catch { /* non-text input */ }
      }
    }
  }
}

function renderFresh() {
  render({ keepScroll: false });
}

function isEditingField() {
  const root = document.getElementById('services-root');
  const active = document.activeElement;
  if (!root || !active || !root.contains(active)) return false;
  const tag = String(active.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function renderIfIdle({ force = false } = {}) {
  if (force || !isEditingField()) render({ keepScroll: true });
}

/* ---------- toasts / notices ---------- */

function showToast(message) {
  state.toast = String(message || '');
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    state.toast = '';
    state.toastTimer = null;
    render({ keepScroll: true });
  }, TOAST_MS);
  render({ keepScroll: true });
}

/**
 * Persistent banner notice (copy fallback, server errors, confirmations) plus a
 * transient toast with the same text.
 */
function notify(text, kind = 'info', { toast = true } = {}) {
  const value = String(text || '').trim();
  state.notice = value ? { text: value, kind } : null;
  if (toast && value) {
    state.toast = value;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      state.toast = '';
      state.toastTimer = null;
      render({ keepScroll: true });
    }, TOAST_MS);
  }
  render({ keepScroll: true });
}

function dismissNotice() {
  state.notice = null;
  render({ keepScroll: true });
}

async function copyWithToast(text, message) {
  try {
    if (window.nyxih?.servicesCopy) {
      await window.nyxih.servicesCopy(text);
    } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      throw new Error('clipboard unavailable');
    }
    showToast(message || 'Copied to clipboard.');
  } catch {
    showToast('Could not copy — clipboard is unavailable.');
  }
}

/* ---------- data loading ---------- */

function isVisible() {
  return typeof document !== 'undefined' && document.visibilityState !== 'hidden';
}

function applyStatusPayload(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (payload.ok === false) {
    state.statusLoaded = true;
    state.statusError = errorMessage(payload, 'Services status unavailable.');
    state.online = false;
    return { status: null, changed: true, identityChanged: false };
  }
  const st = payload.status && typeof payload.status === 'object' ? payload.status : payload;
  if (typeof st.linked !== 'boolean' && typeof st.online !== 'boolean' && !st.user && !st.backend) return null;
  const wasLinked = state.linked;
  const sig = JSON.stringify({
    linked: st.linked,
    online: st.online,
    user: st.user || null,
    warnings: st.warnings || [],
    presence: st.presence || null,
    profile: st.profile || null,
    characters: st.characters || null,
    log: st.log || null,
    lastError: st.lastError || null,
    backend: st.backend || null
  });
  const changed = sig !== state.statusSig;
  state.statusSig = sig;
  state.status = st;
  state.statusLoaded = true;
  state.statusError = '';
  state.linked = Boolean(st.linked);
  state.online = st.online !== false && st.backend?.ok !== false;
  state.logStatus = { ...state.logStatus, ...(st.log && typeof st.log === 'object' ? st.log : {}) };
  if (st.characters && typeof st.characters === 'object') state.characters = st.characters;
  if (!state.linked) {
    state.requests = [];
    state.requestsSig = '';
    state.requestsError = '';
    state.requestsLoaded = true;
    state.myListings = [];
    state.mySig = '';
    state.myError = '';
    state.myLoaded = true;
    state.incomingState = null;
    state.incomingRawSig = '';
    state.actionBusy = '';
    if (wasLinked) {
      state.boardLoaded = false;
      state.boardSig = '';
    }
  }
  // Character/level auto values are derived from this status; keep an open
  // identity modal in sync and make sure callers re-render when they change.
  const identityChanged = syncIdentityAutoFields();
  return { status: st, changed: changed || identityChanged, identityChanged };
}

async function loadStatus({ silent = false } = {}) {
  let result;
  if (typeof window.nyxih?.servicesStatus !== 'function') {
    result = { ok: false, error: { code: 'bridge_unavailable', message: 'Services bridge is unavailable in this build.' } };
  } else {
    try {
      result = await window.nyxih.servicesStatus();
    } catch (error) {
      result = { ok: false, error: { code: 'bridge_error', message: String(error?.message || error) } };
    }
  }
  const applied = applyStatusPayload(result);
  if (!applied) {
    if (!silent) render({ keepScroll: true });
    return false;
  }
  if (!silent) render({ keepScroll: true });
  else if (applied.changed) {
    if (state.modal?.type === 'identity') render({ keepScroll: true });
    else renderIfIdle();
  }
  return true;
}

async function loadMeta() {
  try {
    const meta = await window.nyxih?.servicesMeta?.();
    if (meta && typeof meta === 'object') {
      state.meta = meta;
      state.logStatus = { watching: false, path: null, error: null, afk: false, ...(meta.log || {}) };
    }
  } catch {
    /* fall back to static catalogs and free-text targets */
  }
  state.metaLoaded = true;
  syncDraftDefaults();
  return Boolean(state.meta);
}

async function loadBoard({ silent = false } = {}) {
  if (!silent) {
    state.boardLoading = true;
    render({ keepScroll: true });
  }
  if (typeof window.nyxih?.servicesBoard !== 'function') {
    state.boardLoading = false;
    state.boardLoaded = true;
    state.boardError = 'Services bridge is unavailable in this build.';
    if (!silent) render({ keepScroll: true });
    return false;
  }
  let res;
  try {
    res = await window.nyxih.servicesBoard({ available: 0, limit: 50 });
  } catch (error) {
    res = { ok: false, error: { code: 'bridge_error', message: String(error?.message || error) } };
  }
  state.boardLoading = false;
  state.boardLoaded = true;
  if (!res || res.ok === false) {
    state.boardError = errorMessage(res, 'Could not load the Services board.');
    if (!silent) render({ keepScroll: true });
    return false;
  }
  const rawListings = Array.isArray(res.listings) ? res.listings : [];
  const sig = JSON.stringify(rawListings);
  const changed = sig !== state.boardSig;
  state.boardSig = sig;
  state.boardError = '';
  state.boardTotal = Number(res.total) || rawListings.length;
  const fetched = toEpochMs(res.fetchedAt);
  state.boardFetchedAt = fetched || Date.now();
  state.listings = rawListings.map((raw) => mapListing(raw)).filter(Boolean);
  if (!silent) render({ keepScroll: true });
  else if (changed) renderIfIdle();
  return true;
}

async function loadRequests({ silent = false } = {}) {
  if (!state.linked) {
    state.requests = [];
    state.requestsSig = '';
    state.requestsError = '';
    state.requestsLoaded = true;
    if (!silent) render({ keepScroll: true });
    return true;
  }
  if (typeof window.nyxih?.servicesRequests !== 'function') {
    state.requestsError = 'Services bridge is unavailable in this build.';
    state.requestsLoaded = true;
    if (!silent) render({ keepScroll: true });
    return false;
  }
  let res;
  try {
    res = await window.nyxih.servicesRequests();
  } catch (error) {
    res = { ok: false, error: { code: 'bridge_error', message: String(error?.message || error) } };
  }
  if (!res || res.ok === false) {
    if (isNotLinkedError(res)) {
      state.requests = [];
      state.requestsSig = '';
      state.requestsError = '';
      state.requestsLoaded = true;
      void loadStatus({ silent: true });
      if (!silent) render({ keepScroll: true });
      return true;
    }
    state.requestsError = errorMessage(res, 'Could not load requests.');
    state.requestsLoaded = true;
    if (!silent) render({ keepScroll: true });
    return false;
  }
  const list = Array.isArray(res.requests) ? res.requests : [];
  const sig = JSON.stringify(list);
  const changed = sig !== state.requestsSig;
  state.requestsSig = sig;
  state.requestsError = '';
  state.requestsLoaded = true;
  state.requests = list;
  if (!silent) render({ keepScroll: true });
  else if (changed) renderIfIdle();
  return true;
}

async function loadMyListings({ silent = false } = {}) {
  if (!state.linked) {
    state.myListings = [];
    state.mySig = '';
    state.myError = '';
    state.myLoaded = true;
    if (!silent) render({ keepScroll: true });
    return true;
  }
  if (typeof window.nyxih?.servicesMyListings !== 'function') {
    state.myError = 'Services bridge is unavailable in this build.';
    state.myLoaded = true;
    if (!silent) render({ keepScroll: true });
    return false;
  }
  let res;
  try {
    res = await window.nyxih.servicesMyListings();
  } catch (error) {
    res = { ok: false, error: { code: 'bridge_error', message: String(error?.message || error) } };
  }
  if (!res || res.ok === false) {
    if (isNotLinkedError(res)) {
      state.myListings = [];
      state.mySig = '';
      state.myError = '';
      state.myLoaded = true;
      void loadStatus({ silent: true });
      if (!silent) render({ keepScroll: true });
      return true;
    }
    state.myError = errorMessage(res, 'Could not load your listings.');
    state.myLoaded = true;
    if (!silent) render({ keepScroll: true });
    return false;
  }
  const list = Array.isArray(res.listings) ? res.listings : [];
  const sig = JSON.stringify(list);
  const changed = sig !== state.mySig;
  state.mySig = sig;
  state.myError = '';
  state.myLoaded = true;
  state.myListings = list
    .map((raw) => mapListing(raw, { own: true }))
    .filter((listing) => listing && listing.status !== 'removed');
  if (!silent) render({ keepScroll: true });
  else if (changed) renderIfIdle();
  return true;
}

async function refreshFromLog() {
  if (!isVisible()) return;
  await Promise.all([
    loadStatus({ silent: true }),
    loadBoard({ silent: true }),
    state.linked ? loadRequests({ silent: true }) : null,
    state.linked ? loadMyListings({ silent: true }) : null
  ]);
}

async function refreshOnShow() {
  await Promise.all([
    loadStatus({ silent: true }),
    loadBoard({ silent: true }),
    state.linked ? loadRequests({ silent: true }) : null,
    state.linked ? loadMyListings({ silent: true }) : null
  ]);
  renderIfIdle({ force: true });
}

async function refreshAll({ silent = false } = {}) {
  await Promise.all([
    loadStatus({ silent }),
    loadBoard({ silent }),
    state.linked ? loadRequests({ silent }) : null,
    state.linked ? loadMyListings({ silent }) : null
  ]);
}

async function manualRefresh() {
  if (state.refreshing) return;
  state.refreshing = true;
  render({ keepScroll: true });
  const statusOk = await loadStatus();
  const boardOk = await loadBoard();
  state.refreshing = false;
  if (statusOk && boardOk) {
    showToast('Board refreshed from the live Services board.');
  } else {
    render({ keepScroll: true });
  }
  await Promise.all([loadRequests({ silent: true }), loadMyListings({ silent: true })]);
  renderIfIdle({ force: true });
}

/* ---------- incoming state events ---------- */

function scheduleRequestsRefresh() {
  if (state.incomingRefreshTimer) return;
  state.incomingRefreshTimer = setTimeout(() => {
    state.incomingRefreshTimer = null;
    if (state.linked) {
      void loadRequests({ silent: true });
      void loadMyListings({ silent: true });
      void loadBoard({ silent: true });
    }
  }, 350);
}

function applyIncomingStateFromMain(incoming) {
  const rawSig = JSON.stringify(incoming ?? null);
  const changed = rawSig !== state.incomingRawSig;
  state.incomingRawSig = rawSig;
  state.incomingState = normalizeIncomingLive(incoming);
  if (incoming && incoming.notice) {
    state.notice = { text: String(incoming.notice), kind: 'warn' };
  }
  if (!changed) return;
  renderIfIdle();
  scheduleRequestsRefresh();
}

function applyIncomingActionFromMain(payload = {}) {
  if (!payload || typeof payload !== 'object') return;
  if ('state' in payload) {
    state.incomingState = normalizeIncomingLive(payload.state);
    state.incomingRawSig = JSON.stringify(payload.state ?? null);
  }
  const action = String(payload.action || '');
  const copied = Boolean(payload.gameAction?.copied || payload.copied);
  const failedSend = Boolean(payload.gameAction && payload.gameAction.ok === false && !copied);
  const detail = String(payload.message || '').trim();
  let text = String(payload.notice || '').trim();
  if (payload.error) {
    notify(errorMessage({ error: payload.error }, 'Request action failed.'), 'error');
  } else {
    if (!text) {
      if (copied) text = 'Copied to clipboard — paste in game.';
      else if (action === 'invite') text = detail ? `Invite sent: ${detail}` : 'Invite sent — one /invite command.';
      else if (action === 'decline') text = detail ? `Declined — sent: ${detail}` : 'Request declined — decline whisper sent.';
    }
    if (text) notify(text, copied || failedSend ? 'warn' : 'ok');
    else render({ keepScroll: true });
  }
  scheduleRequestsRefresh();
}

function handleStatusEvent(payload) {
  const wasLinked = state.linked;
  const wasOnline = state.online;
  const applied = applyStatusPayload(payload);
  if (!applied) return;
  const linkedChanged = wasLinked !== state.linked;
  const onlineChanged = wasOnline !== state.online;
  if (linkedChanged || onlineChanged || state.status?.lastError) {
    scheduleRequestsRefresh();
    if (state.online) void loadBoard({ silent: true });
  }
  // While the identity modal is open a status/profile update re-syncs the
  // read-only Character/Level fields (and Client.txt status copy) and re-renders
  // even if the user is typing Display name or Contact IGN.
  if (state.modal?.type === 'identity') render({ keepScroll: true });
  else renderIfIdle();
}

function handleLogEvent(event) {
  if (!event || typeof event !== 'object') return;
  if (event.type === 'status') {
    state.logStatus = { ...state.logStatus, ...(event.status || {}) };
    if (state.modal?.type === 'identity') render({ keepScroll: true });
    else renderIfIdle();
    return;
  }
  if (event.type === 'reset') {
    state.logStatus = { ...state.logStatus, afk: false };
  }
  if (['afk', 'area', 'party', 'reset'].includes(event.type)) {
    if (state.logRefreshTimer) clearTimeout(state.logRefreshTimer);
    state.logRefreshTimer = setTimeout(() => {
      state.logRefreshTimer = null;
      void refreshFromLog();
    }, 500);
  }
}

/* ---------- incoming popup ---------- */

async function livePopupState() {
  try {
    const live = await window.nyxih?.incomingRequestState?.();
    if (live && (!live.status || ['pending', 'seen', 'accepted'].includes(live.status))) return live;
    return null;
  } catch {
    return null;
  }
}

async function openIncomingModal() {
  const live = await livePopupState();
  if (live) {
    let res;
    try {
      res = await window.nyxih?.openIncomingRequest?.({});
    } catch (error) {
      res = { ok: false, error: { message: String(error?.message || error) } };
    }
    if (res && res.ok === false) {
      const text = res.reason === 'none' || errorCode(res) === 'none'
        ? 'No active incoming request right now.'
        : errorMessage(res, 'Could not open the request popup.');
      notify(text, 'warn');
    } else if (state.notice && state.notice.kind === 'info' && /No active incoming request/i.test(state.notice.text)) {
      state.notice = null;
      render({ keepScroll: true });
    }
    return;
  }
  if (sellerRequests().some((request) => ['accepted', 'invited'].includes(request.status))) {
    // Accepted/invited requests are handled in the request desk, not the popup.
    state.tab = 'requests';
    state.modal = null;
    renderFresh();
    return;
  }
  notify('No active incoming request right now.', 'info');
}

/* ---------- identity modal ---------- */

const IDENTITY_NAME_RE = /^[\p{L}\p{N}_' .-]{2,32}$/u;

function validAutoLevel(value) {
  if (value === null || value === undefined || value === '') return null;
  const level = Number(value);
  return Number.isInteger(level) && level >= 1 && level <= 100 ? level : null;
}

/**
 * Character and level are read from Client.txt by the main process and arrive
 * through `servicesStatus().profile` (presence is a fallback; linked updates can
 * fall back to the stored identity character). They are never typed by hand.
 */
function identityAutoValues() {
  const profile = ownProfile() || {};
  const presence = ownPresence() || {};
  const user = ownUser() || {};
  const linked = state.linked;
  // Profile first, then the live presence character, then (for linked updates
  // only) the stored identity character; skip any invalid value on the way.
  const candidates = [
    profile.character,
    presence.character,
    linked ? user.poeCharacter : ''
  ].map((value) => String(value || '').trim());
  const character = candidates.find((value) => IDENTITY_NAME_RE.test(value)) || '';
  const level = validAutoLevel(profile.level) ?? validAutoLevel(presence.level);
  return { character, level };
}

/** Missing-field message for the Character/Level fields. */
function identityAutoIssue() {
  const auto = identityAutoValues();
  const missing = [];
  if (!auto.character) missing.push('character');
  if (auto.level == null) missing.push('level');
  if (!missing.length) return { missing, message: '', auto };
  let message;
  if (missing.length === 2) {
    message = 'Character and level are not available from Client.txt yet. Type them below once (Nyxih will save them), or log in, level up once and choose Refresh from Client.txt. Changing areas alone does not record them.';
  } else if (missing[0] === 'character') {
    message = 'Character is not available from Client.txt yet. Type it below, or log in and level up once, then choose Refresh from Client.txt.';
  } else {
    message = 'Level is not available from Client.txt yet. Type it below, or log in with that character and level up once, then choose Refresh from Client.txt.';
  }
  const log = state.logStatus || {};
  if (state.statusError) message += ` Services status could not be refreshed (${state.statusError}).`;
  else if (log.error) message += ` Client.txt: ${String(log.error)}`;
  else if (!log.watching) message += ' Client.txt is not watched right now.';
  return { missing, message, auto };
}

/**
 * Re-sync the identity fields from the latest status/profile. When the character
 * was entered manually, typed values are preserved; an explicit Refresh with a
 * full auto value (or any auto value while the user has not typed) switches
 * back to the read-only Client.txt fields.
 */
function syncIdentityAutoFields({ fromRefresh = false } = {}) {
  if (!state.identity || state.modal?.type !== 'identity') return false;
  // With a saved/GGG character roster the modal uses the Character dropdown;
  // never let a Client.txt auto-read overwrite that selection.
  if (identityRoster().length) return false;
  const auto = identityAutoValues();
  const complete = Boolean(auto.character) && auto.level != null;
  const nextCharacter = auto.character;
  const nextLevel = auto.level == null ? '' : String(auto.level);
  let changed = false;
  if (!state.identity.manual) {
    if (state.identity.fields.poeCharacter !== nextCharacter) {
      state.identity.fields.poeCharacter = nextCharacter;
      changed = true;
    }
    if (state.identity.fields.level !== nextLevel) {
      state.identity.fields.level = nextLevel;
      changed = true;
    }
    // Auto data became incomplete: let the user type the missing values rather
    // than trapping them behind read-only fields.
    if (!complete) {
      state.identity.manual = true;
      state.identity.manualTouched = false;
      changed = true;
    }
    return changed;
  }
  if (complete && (fromRefresh || !state.identity.manualTouched)) {
    state.identity.manual = false;
    state.identity.manualTouched = false;
    state.identity.fields.poeCharacter = nextCharacter;
    state.identity.fields.level = nextLevel;
    changed = true;
    return changed;
  }
  // Before the user types anything, keep the fields in step with whatever the
  // profile currently has (including clearing them when it becomes invalid).
  if (!state.identity.manualTouched) {
    if (state.identity.fields.poeCharacter !== nextCharacter) {
      state.identity.fields.poeCharacter = nextCharacter;
      changed = true;
    }
    if (state.identity.fields.level !== nextLevel) {
      state.identity.fields.level = nextLevel;
      changed = true;
    }
    return changed;
  }
  // Never overwrite something the user typed manually; only fill blanks.
  if (!String(state.identity.fields.poeCharacter || '').trim() && nextCharacter) {
    state.identity.fields.poeCharacter = nextCharacter;
    changed = true;
  }
  if (!String(state.identity.fields.level || '').trim() && nextLevel) {
    state.identity.fields.level = nextLevel;
    changed = true;
  }
  return changed;
}

function openIdentityModal({ intent = null } = {}) {
  const linked = state.linked;
  const user = ownUser() || {};
  const auto = identityAutoValues();
  const manual = identityAutoIssue().missing.length > 0;
  state.pendingIntent = intent || null;
  state.identity = {
    mode: linked ? 'update' : 'link',
    fields: {
      // Display name is optional: blank means main/server fall back to the
      // character name (and on update, a blank value resets it to the character).
      displayName: linked ? (user.displayName || '') : '',
      poeCharacter: auto.character,
      level: auto.level == null ? '' : String(auto.level),
      contactIgn: user.contactIgn || '',
      showLevel: user.showLevel !== false
    },
    error: '',
    busy: false,
    confirm: '',
    refreshing: false,
    manual,
    manualTouched: false
  };
  state.modal = { type: 'identity' };
  if (identityRoster().length) syncIdentityRosterSelection();
  render({ keepScroll: true });
  // Refresh every time the modal opens: a login may have finished in the
  // background while the modal was closed, and a stale "logged out" state must
  // never survive a reopen.
  if (!state.charactersBusy) void loadGggCharacters({ refresh: true });
}

function validateIdentityFields() {
  const fields = state.identity?.fields || {};
  const ggg = gggAuthForGame(currentGameForIdentity());
  if (ggg.loggedIn && ggg.characters.length) {
    if (String(fields.contactIgn || '').trim().length > 32) return 'Contact IGN must be 32 characters or fewer.';
    return '';
  }
  if (state.identity?.manual) {
    const character = String(fields.poeCharacter || '').trim();
    const rawLevel = String(fields.level || '').trim();
    if (!character) return 'Enter your character name.';
    if (!IDENTITY_NAME_RE.test(character)) {
      return 'Character name must be 2–32 characters: letters, numbers, spaces, and _ \' . - only.';
    }
    if (!rawLevel) return 'Enter your character level (1–100).';
    if (!/^\d{1,3}$/.test(rawLevel) || Number(rawLevel) < 1 || Number(rawLevel) > 100) {
      return 'Level must be a whole number from 1 to 100.';
    }
  } else {
    const issue = identityAutoIssue();
    if (issue.missing.length) return issue.message;
  }
  if (String(fields.contactIgn || '').trim().length > 32) return 'Contact IGN must be 32 characters or fewer.';
  return '';
}

function identityPayload() {
  const fields = state.identity.fields;
  const ggg = gggAuthForGame(currentGameForIdentity());
  const roster = ggg.characters;
  const selected =
    roster.find((entry) => String(entry.name || '').toLowerCase() === String(ggg.character || '').toLowerCase()) ||
    roster.find((entry) => entry.latest) ||
    roster[0] ||
    null;
  const character = selected ? selected.name : String(fields.poeCharacter || '').trim();
  const level = selected ? selected.level : Number(fields.level);
  return {
    // Blank displayName is sent as-is: main/server fall back to the character
    // (and reset the stored display name to the character on update).
    displayName: '',
    // Character selection lives in the Companion GGG account view; Services
    // follows that selection instead of keeping its own duplicate picker.
    poeCharacter: character,
    level,
    // Discord contact is no longer collected in Services. Send an empty value so
    // linking/updating clears any legacy stored handle; the backend still accepts
    // the field, so older clients and the server stay compatible.
    contactDiscord: '',
    contactIgn: String(fields.contactIgn || '').trim(),
    // Level/class are part of the Services identity; there is no hide option.
    showLevel: true
  };
}

/**
 * Reload status. `servicesRefreshProfile()` force-reads the Client.txt profile
 * (bypassing the bridge's short profile cache); older builds fall back to
 * `servicesStatus()`.
 */
async function reloadStatusForIdentity() {
  if (typeof window.nyxih?.servicesRefreshProfile === 'function') {
    let res;
    try {
      res = await window.nyxih.servicesRefreshProfile();
    } catch (error) {
      res = { ok: false, error: { code: 'bridge_error', message: String(error?.message || error) } };
    }
    if (res && res.ok !== false) {
      const applied = applyStatusPayload(res.status || res);
      if (applied) return true;
    } else {
      state.statusLoaded = true;
      state.statusError = errorMessage(res, 'Could not refresh from Client.txt.');
    }
  }
  return loadStatus({ silent: true });
}

/** Reload status and re-read the auto Character/Level values from Client.txt. */
async function refreshIdentityFromClient() {
  if (!state.identity || state.identity.refreshing || state.identity.busy) return false;
  state.identity.refreshing = true;
  state.identity.error = '';
  render({ keepScroll: true });
  await reloadStatusForIdentity();
  if (!state.identity || state.modal?.type !== 'identity') return false;
  syncIdentityAutoFields({ fromRefresh: true });
  state.identity.refreshing = false;
  render({ keepScroll: true });
  return true;
}

function rosterCharacters() {
  return Array.isArray(state.characters?.roster) ? state.characters.roster : [];
}

/** The game the Services window is currently working in. */
function currentGameForIdentity() {
  const game = ownProfile()?.game;
  if (game === 'poe1' || game === 'poe2') return game;
  if (state.characters?.game === 'poe1' || state.characters?.game === 'poe2') return state.characters.game;
  return 'poe2';
}

/**
 * Only show characters for the selected game. GGG/client entries carry their
 * game; manual fallback entries without a game stay usable for either game.
 * This keeps PoE 1 characters (including another account's old PoE 1 list) out
 * of a PoE 2 player's identity and Post new dropdowns.
 */
function rosterForGame(game) {
  const target = game === 'poe1' ? 'poe1' : 'poe2';
  return rosterCharacters().filter((entry) => !entry.game || entry.game === target);
}

/** GGG-only auth + alive character list for a game (never Client.txt/manual). */
function gggAuthForGame(game) {
  const target = game === 'poe1' ? 'poe1' : 'poe2';
  const login = state.gggLogin?.[target] || {};
  const characters = rosterForGame(target).filter((entry) => entry.source === 'ggg');
  const latest = characters.find((entry) => entry.latest) || characters[0] || null;
  const activeSetting = String(state.characters?.active || '').trim();
  const active = characters.some((entry) => entry.name.toLowerCase() === activeSetting.toLowerCase())
    ? activeSetting
    : '';
  const hasLoginState = Boolean(
    state.gggLogin && Object.prototype.hasOwnProperty.call(state.gggLogin, target)
  );
  return {
    loggedIn: hasLoginState ? Boolean(login.loggedIn) : characters.length > 0,
    account: state.gggAccount || login.account || '',
    character: active || latest?.name || '',
    league: latest?.league || '',
    characters,
    active
  };
}

/** GGG-only character roster for the running game (identity modal). */
function identityRoster() {
  return gggAuthForGame(currentGameForIdentity()).characters;
}

function rosterLabel(entry) {
  return `${entry.name} · L${entry.level}${entry.className ? ` · ${entry.className}` : ''}${
    entry.game ? ` · ${entry.game === 'poe2' ? 'PoE2' : 'PoE1'}` : ''
  }${entry.source === 'ggg' ? ' · GGG' : entry.source === 'manual' ? ' · manual' : ' · Client.txt'}`;
}

/**
 * When a character roster came from GGG (or saved entries), use it as the
 * identity picker: select the active/current character if present, otherwise
 * the GGG latest one. Selecting a dropdown entry is a manual override (sent to
 * main, saved, and made active) so it works before and after linking.
 */
function syncIdentityRosterSelection({ prefer = '' } = {}) {
  if (!state.identity || state.modal?.type !== 'identity') return false;
  const roster = identityRoster();
  if (!roster.length) return false;
  const fields = state.identity.fields;
  const requested = String(
    prefer ||
      fields.poeCharacter ||
      state.characters?.active ||
      identityAutoValues().character ||
      ''
  ).trim().toLowerCase();
  const entry =
    roster.find((item) => String(item.name).toLowerCase() === requested) ||
    roster.find((item) => item.latest) ||
    roster[0];
  if (!entry) return false;
  const changed = fields.poeCharacter !== entry.name || fields.level !== String(entry.level);
  fields.poeCharacter = entry.name;
  fields.level = String(entry.level);
  state.identity.manual = true;
  state.identity.manualTouched = true;
  return changed;
}

/**
 * Load the GGG account character list for identity/post dropdowns. Uses the
 * normal trade login session; missing sessions show login buttons instead.
 */
async function loadGggCharacters({ refresh = true } = {}) {
  if (state.charactersBusy || typeof window.nyxih?.servicesCharacters !== 'function') return false;
  state.charactersBusy = true;
  state.gggError = '';
  if (state.modal?.type === 'identity') render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih.servicesCharacters({ refresh });
  } catch (error) {
    res = { ok: false, message: String(error?.message || error || 'Could not load GGG characters.') };
  }
  state.charactersBusy = false;
  if (res && res.skipped) {
    state.gggLogin = null;
    return false;
  }
  if (res && res.characters) state.characters = res.characters;
  if (res && res.login) state.gggLogin = res.login;
  if (res) state.gggAccount = String(res.account || '');
  if (res && res.status) applyStatusPayload(res.status);
  if (!res || res.ok === false) {
    state.gggError = errorMessage(res, 'Could not load GGG characters.');
  }
  if (state.identity && state.modal?.type === 'identity') {
    if (gggAuthForGame(currentGameForIdentity()).characters.length) syncIdentityRosterSelection();
    else syncIdentityAutoFields({ fromRefresh: true });
  }
  render({ keepScroll: true });
  return Boolean(res && res.ok !== false);
}

/** Open the normal GGG trade login for one game and wait for its characters. */
async function loginGgg(game) {
  const target = game === 'poe1' ? 'poe1' : 'poe2';
  if (state.gggLoginBusy || typeof window.nyxih?.tradeSearchLogin !== 'function') return;
  state.gggLoginBusy = target;
  state.gggError = '';
  // Always start a fresh login for this game: clear its old GGG session first
  // so the login window cannot silently authenticate a previously logged-in
  // account (which showed that account's characters instead of the user's).
  if (typeof window.nyxih?.tradeSearchLogout === 'function') {
    try {
      // Clear all GGG sessions, not just this realm: shared pathofexile.com SSO
      // silently re-authenticated the old account when only the target realm
      // was cleared, so the account switch appeared to do nothing.
      await window.nyxih.tradeSearchLogout({});
    } catch {
      /* best effort; the login window still opens */
    }
  }
  if (state.characters?.roster) {
    state.characters = {
      ...state.characters,
      roster: state.characters.roster.filter((entry) => entry.source !== 'ggg')
    };
  }
  state.gggLogin = {
    ...(state.gggLogin || {}),
    [target]: { loggedIn: false, loginRequired: true, error: null }
  };
  notify(
    `Log in to ${target === 'poe2' ? 'Path of Exile 2' : 'Path of Exile'} in the window that opens; your characters load automatically.`,
    'ok'
  );
  render({ keepScroll: true });
  try {
    await window.nyxih.tradeSearchLogin({ game: target });
  } catch {
    /* polling below reports the outcome */
  }
  for (let attempt = 0; attempt < 75; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    if (state.gggLoginBusy !== target) break;
    let res;
    try {
      res = await window.nyxih.servicesCharacters?.({ refresh: true });
    } catch {
      res = null;
    }
    if (res && res.skipped) break;
    if (res?.login?.[target]?.loggedIn) {
      if (res.characters) state.characters = res.characters;
      state.gggLogin = res.login;
      if (res.status) applyStatusPayload(res.status);
      state.gggError = '';
      state.gggLoginBusy = '';
      if (state.identity) syncIdentityRosterSelection();
      notify('GGG characters loaded.', 'ok');
      render({ keepScroll: true });
      return;
    }
  }
  state.gggLoginBusy = '';
  render({ keepScroll: true });
}

/** Let the user point Nyxih at Client.txt (non-Steam/unusual install folders). */
async function chooseClientLogFile() {
  if (typeof window.nyxih?.chooseClientLogPath !== 'function') {
    notify('Locating Client.txt is unavailable in this build.', 'error');
    return;
  }
  let res;
  try {
    res = await window.nyxih.chooseClientLogPath();
  } catch (error) {
    res = { ok: false, message: String(error?.message || error || 'Could not open the file picker.') };
  }
  if (!res || res.canceled) return;
  if (res.ok === false) {
    if (res.status) applyStatusPayload(res.status);
    notify(errorMessage(res, 'Could not use that Client.txt file.'), 'error');
    render({ keepScroll: true });
    return;
  }
  if (res.status) applyStatusPayload(res.status);
  if (state.identity) syncIdentityAutoFields({ fromRefresh: true });
  notify('Using Client.txt at ' + String(res.path || 'the chosen file') + '.', 'ok');
  render({ keepScroll: true });
}

/** Pick a saved character (or Auto) as the active Services identity. */
async function selectPostCharacter(value) {
  if (state.characterBusy || typeof window.nyxih?.servicesSelectCharacter !== 'function') return;
  const requested = String(value || '').trim();
  state.characterBusy = true;
  state.postError = '';
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih.servicesSelectCharacter({ name: requested || 'auto' });
  } catch (error) {
    res = { ok: false, message: String(error?.message || error || 'Could not change character.') };
  }
  state.characterBusy = false;
  if (!res || res.ok === false) {
    notify(errorMessage(res, 'Could not change character.'), 'error');
    render({ keepScroll: true });
    return;
  }
  if (res.status) applyStatusPayload(res.status);
  notify(requested ? `Character set to ${requested}.` : 'Following the latest Client.txt character again.', 'ok');
  render({ keepScroll: true });
}

async function submitIdentity() {
  if (!state.identity || state.identity.busy || state.identity.refreshing) return;
  if (!gggAuthForGame(currentGameForIdentity()).loggedIn || !identityRoster().length) {
    state.identity.error = 'Log in with GGG and choose a character first.';
    state.identity.busy = false;
    render({ keepScroll: true });
    return;
  }
  if (identityRoster().length) syncIdentityRosterSelection();
  const fields = state.identity.fields || {};
  const typedBoth = Boolean(
    String(fields.poeCharacter || '').trim() && String(fields.level || '').trim()
  );
  // With no complete auto or typed values, choosing Link identity / Save
  // changes first force-reads the latest Client.txt level-up. If Client.txt has
  // nothing, the editable Character/Level fields remain for a manual first-link
  // entry (validated below and saved by main before the bridge links).
  const autoIssue = identityAutoIssue();
  if (!typedBoth && (state.identity.manual || autoIssue.missing.length)) {
    state.identity.error = '';
    state.identity.refreshing = true;
    render({ keepScroll: true });
    await reloadStatusForIdentity();
    if (!state.identity || state.modal?.type !== 'identity') return;
    syncIdentityAutoFields({ fromRefresh: true });
    state.identity.refreshing = false;
    render({ keepScroll: true });
  }
  const error = validateIdentityFields();
  state.identity.error = error;
  if (error) {
    render({ keepScroll: true });
    return;
  }
  const mode = state.identity.mode;
  state.identity.busy = true;
  state.identity.confirm = '';
  render({ keepScroll: true });
  let res;
  try {
    res = mode === 'link'
      ? await window.nyxih?.servicesLink?.(identityPayload())
      : await window.nyxih?.servicesUpdateProfile?.(identityPayload());
  } catch (err) {
    res = { ok: false, error: { code: 'bridge_error', message: String(err?.message || err) } };
  }
  if (!res || res.ok === false) {
    state.identity.busy = false;
    state.identity.error = errorMessage(res, mode === 'link' ? 'Could not link the Services identity.' : 'Could not update the identity.');
    // The bridge refused because Client.txt does not currently provide a
    // character/level even though the modal had stale values: force a profile
    // refresh so the read-only fields and missing-field state match.
    if (['character_required', 'character_invalid', 'level_required'].includes(errorCode(res))) {
      await reloadStatusForIdentity();
      if (state.identity) syncIdentityAutoFields();
    }
    render({ keepScroll: true });
    return;
  }
  const applied = applyStatusPayload(res.status || res);
  if (!applied || !state.linked) {
    // Some responses wrap status; fall back to a status read.
    await loadStatus({ silent: true });
  }
  if (mode === 'link' && !state.linked) {
    state.identity.busy = false;
    state.identity.error = 'Linking did not complete. Check the Services status and try again.';
    render({ keepScroll: true });
    return;
  }
  state.identity.busy = false;
  const intent = state.pendingIntent;
  state.pendingIntent = null;
  state.modal = null;
  await Promise.all([
    loadBoard({ silent: true }),
    state.linked ? loadRequests({ silent: true }) : null,
    state.linked ? loadMyListings({ silent: true }) : null
  ]);
  notify(mode === 'link' ? 'Services identity linked to this PC.' : 'Identity updated.', 'ok');
  renderIfIdle({ force: true });
  if (intent) await runIntent(intent);
}

async function runIntent(intent) {
  if (!intent || typeof intent !== 'object') return;
  if (intent.type === 'post') {
    await publishListing();
    return;
  }
  if (intent.type === 'request') {
    await openRequestModal(intent.listingId);
    return;
  }
  if (intent.type === 'presence') {
    await setPresence(intent.mode);
    return;
  }
  if (intent.type === 'report') {
    openReport(intent.targetType || 'listing', intent.targetId || intent.listingId, {
      label: intent.label,
      sub: intent.sub
    });
    return;
  }
  if (intent.type === 'reviews') {
    openReviews(intent.sellerId);
  }
}

async function executeUnlink() {
  if (!state.identity || state.identity.busy) return;
  state.identity.busy = true;
  state.identity.error = '';
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesUnlink?.({});
  } catch (error) {
    res = { ok: false, error: { message: String(error?.message || error) } };
  }
  if (!res || res.ok === false) {
    state.identity.busy = false;
    state.identity.error = errorMessage(res, 'Could not unlink this PC.');
    render({ keepScroll: true });
    return;
  }
  await finishUnlink(res, 'Unlinked from this PC. Your server data is unchanged.');
}

async function executeDelete() {
  if (!state.identity || state.identity.busy) return;
  state.identity.busy = true;
  state.identity.error = '';
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesUnlink?.({ deleteRemote: true });
  } catch (error) {
    res = { ok: false, error: { message: String(error?.message || error) } };
  }
  if (!res || res.ok === false) {
    state.identity.busy = false;
    state.identity.error = errorMessage(res, 'Could not delete Services data.');
    render({ keepScroll: true });
    return;
  }
  await finishUnlink(res, 'Services data deleted from the server and unlinked from this PC.');
}

async function finishUnlink(res, message) {
  if (res.status) applyStatusPayload(res.status);
  else await loadStatus({ silent: true });
  state.linked = false;
  state.requests = [];
  state.requestsSig = '';
  state.myListings = [];
  state.mySig = '';
  state.incomingState = null;
  state.incomingRawSig = '';
  state.identity = null;
  state.pendingIntent = null;
  state.modal = null;
  state.deleteConfirm = '';
  await loadBoard({ silent: true });
  notify(message, 'ok');
  renderIfIdle({ force: true });
}

/* ---------- presence ---------- */

async function setPresence(mode) {
  if (!['available', 'afk', 'offline'].includes(mode)) return;
  if (!state.linked) {
    openIdentityModal({ intent: { type: 'presence', mode } });
    return;
  }
  if (state.presenceBusy) return;
  state.presenceBusy = true;
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesSetPresence?.({ mode });
  } catch (error) {
    res = { ok: false, error: { message: String(error?.message || error) } };
  }
  state.presenceBusy = false;
  if (!res || res.ok === false) {
    notify(errorMessage(res, 'Could not update presence.'), 'error');
    return;
  }
  if (res.status) applyStatusPayload(res.status);
  else await loadStatus({ silent: true });
  const label = mode === 'available' ? 'Available' : mode === 'afk' ? 'AFK' : 'Offline';
  notify(`Presence set to ${label}.`, 'ok');
  void loadBoard({ silent: true });
  void loadMyListings({ silent: true });
}

/* ---------- request modal (prepare / send / cancel) ---------- */

async function cancelRequestQuietly(requestId) {
  if (!requestId || typeof window.nyxih?.servicesRequestAction !== 'function') return;
  try {
    await window.nyxih.servicesRequestAction({ id: requestId, action: 'cancel' });
  } catch {
    /* pending requests expire on their own */
  }
  scheduleRequestsRefresh();
}

async function openRequestModal(listingId) {
  const listing = listingById(String(listingId || ''));
  if (!listing) {
    notify('That listing is no longer on the board.', 'warn');
    return;
  }
  if (isOwnListing(listing)) {
    notify('This is your own listing — manage it from My listings.', 'info');
    return;
  }
  if (!state.linked) {
    openIdentityModal({ intent: { type: 'request', listingId: listing.id } });
    return;
  }
  if (!isListingAvailable(listing)) {
    notify('That seller is not available right now.', 'warn');
    return;
  }
  if (isListingFull(listing)) {
    notify('That listing has no open spots right now.', 'warn');
    return;
  }
  if (state.modal?.type === 'request' && state.modal.busy) return;
  const modal = { type: 'request', listingId: listing.id, listing, loading: true, prep: null, error: '', busy: false, sent: false };
  state.modal = modal;
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesPrepareRequest?.(listing.id);
  } catch (error) {
    res = { ok: false, error: { code: 'bridge_error', message: String(error?.message || error) } };
  }
  if (state.modal !== modal) {
    // Closed while preparing: cancel the request the server just created.
    if (res?.ok && res.request?.id) await cancelRequestQuietly(res.request.id);
    return;
  }
  modal.loading = false;
  if (!res || res.ok === false || !res.request) {
    modal.error = errorMessage(res, 'Could not prepare the request.');
    render({ keepScroll: true });
    return;
  }
  modal.prep = res;
  modal.error = '';
  render({ keepScroll: true });
}

async function sendPreparedRequest() {
  const modal = state.modal;
  if (!modal || modal.type !== 'request' || !modal.prep || modal.busy) return;
  const requestId = modal.prep.request?.id;
  if (!requestId) return;
  modal.busy = true;
  modal.error = '';
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesSendRequest?.(requestId);
  } catch (error) {
    res = { ok: false, error: { code: 'bridge_error', message: String(error?.message || error) } };
  }
  if (!res || res.ok === false) {
    modal.busy = false;
    modal.error = errorMessage(res, 'Could not send the request.');
    render({ keepScroll: true });
    return;
  }
  const copied = Boolean(res.gameAction?.copied || res.copied);
  const failedSend = Boolean(res.gameAction && res.gameAction.ok === false && !copied);
  let text = String(res.notice || '').trim();
  if (!text && copied) text = 'Direct send failed — whisper copied to clipboard. Paste it in game.';
  if (!text && failedSend) text = 'The request was created, but the whisper could not be sent. Copy it from the Requests tab and paste it in game.';
  if (!text) text = 'Request sent — one whisper was sent to the seller.';
  modal.busy = false;
  modal.sent = true;
  if (state.modal === modal) state.modal = null;
  state.tab = 'requests';
  state.notice = { text, kind: copied || failedSend ? 'warn' : 'ok' };
  state.toast = text;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    state.toast = '';
    state.toastTimer = null;
    render({ keepScroll: true });
  }, TOAST_MS);
  renderFresh();
  await Promise.all([loadRequests({ silent: true }), loadMyListings({ silent: true }), loadBoard({ silent: true })]);
  renderIfIdle({ force: true });
}

/* ---------- request actions ---------- */

function actionLabel(action) {
  return {
    accept: 'accept',
    invite: 'invite',
    decline: 'decline',
    done: 'mark done',
    complete: 'complete',
    cancel: 'cancel',
    review: 'review',
    seen: 'mark seen'
  }[action] || action;
}

function actionSuccessText(action) {
  if (action === 'accept') return 'Accepted — one reply whisper sent.';
  if (action === 'invite') return 'Invited — one /invite command sent.';
  if (action === 'decline') return 'Declined — one decline whisper sent.';
  if (action === 'done') return 'Marked done — waiting for the buyer to confirm.';
  if (action === 'complete') return 'Service confirmed. Review prompt unlocked.';
  if (action === 'cancel') return 'Request cancelled.';
  if (action === 'review') return 'Review posted.';
  if (action === 'seen') return 'Marked seen.';
  return 'Request updated.';
}

function upsertRequest(raw) {
  if (!raw || !raw.id) return;
  const index = state.requests.findIndex((entry) => entry.id === raw.id);
  if (index >= 0) state.requests = [...state.requests.slice(0, index), { ...state.requests[index], ...raw }, ...state.requests.slice(index + 1)];
  else state.requests = [raw, ...state.requests];
  state.requestsSig = '';
}

async function requestAction(requestId, action, { value, body } = {}) {
  const id = String(requestId || '');
  if (!id || state.actionBusy) return;
  state.actionBusy = `${action}:${id}`;
  render({ keepScroll: true });
  const payload = { id, action };
  if (value !== undefined) payload.value = value;
  if (body !== undefined) payload.body = body;
  let res;
  try {
    res = await window.nyxih?.servicesRequestAction?.(payload);
  } catch (error) {
    res = { ok: false, error: { code: 'bridge_error', message: String(error?.message || error) } };
  }
  state.actionBusy = '';
  if (!res || res.ok === false) {
    const message = errorMessage(res, `Could not ${actionLabel(action)} the request.`);
    await loadRequests({ silent: true });
    notify(message, 'error');
    return;
  }
  if (res.request?.id) upsertRequest(res.request);
  if ('state' in res) {
    state.incomingState = normalizeIncomingLive(res.state);
    state.incomingRawSig = JSON.stringify(res.state ?? null);
  }
  const copied = Boolean(res.copied || res.gameAction?.copied);
  const failedSend = Boolean(res.gameAction && res.gameAction.ok === false && !copied);
  let text = String(res.notice || '').trim();
  let kind = 'ok';
  if (action === 'review') {
    const requestIdKey = id;
    delete state.reviewErrors[requestIdKey];
    state.reviewBusy = '';
  }
  if (copied) {
    text = text || 'Copied to clipboard — paste in game.';
    kind = 'warn';
  } else if (failedSend) {
    text = text || 'The request was updated, but the game message could not be sent. Use Copy as a fallback.';
    kind = 'warn';
  } else if (!text) {
    text = actionSuccessText(action);
    const detail = action === 'accept'
      ? String(res.replyWhisper || '').trim()
      : action === 'invite'
        ? String(res.inviteCommand || '').trim()
        : action === 'decline'
          ? String(res.replyWhisper || '').trim()
          : '';
    if (detail && ['accept', 'invite', 'decline'].includes(action)) {
      text = `${text.replace(/\.$/, '')} — ${detail}`;
    }
  }
  if (action === 'cancel') state.deleteConfirm = '';
  await Promise.all([loadRequests({ silent: true }), loadMyListings({ silent: true }), loadBoard({ silent: true })]);
  if (action === 'review') {
    const sellerId = requestById(id)?.sellerId;
    if (sellerId) delete state.reviewsCache[sellerId];
  }
  notify(text, kind);
  renderIfIdle({ force: true });
}

async function submitReview(requestId) {
  const id = String(requestId || '');
  if (!id || state.reviewBusy) return;
  const draft = reviewDraftFor(id);
  if (draft.value !== 1 && draft.value !== -1) {
    state.reviewErrors[id] = 'Choose Good or Bad first.';
    render({ keepScroll: true });
    return;
  }
  const body = String(draft.body || '').trim().slice(0, 200);
  state.reviewBusy = id;
  state.reviewErrors[id] = '';
  render({ keepScroll: true });
  state.reviewBusy = '';
  await requestAction(id, 'review', { value: draft.value, body });
}

function skipReview(requestId) {
  const id = String(requestId || '');
  if (!id) return;
  state.skippedReviews.add(id);
  persistSkippedReviews();
  notify('Review skipped — no more prompts for this request on this PC.', 'info');
}

/* ---------- report modal ---------- */

function emptyReportState() {
  return { targetType: 'listing', targetId: null, targetLabel: '', targetSub: '', reason: 'scam', note: '', busy: false, error: '' };
}

function openReport(targetTypeOrId = 'listing', targetIdArg = '', context = {}) {
  const types = ['listing', 'user', 'review', 'request'];
  const asType = types.includes(targetTypeOrId);
  const targetType = asType ? targetTypeOrId : 'listing';
  const targetId = String((asType ? targetIdArg : targetTypeOrId) || '');
  if (!targetId) return;
  let targetLabel = String(context.label || '');
  let targetSub = String(context.sub || '');
  if (targetType === 'listing') {
    const listing = listingById(targetId);
    if (!listing) {
      notify('That listing is no longer on the board.', 'warn');
      return;
    }
    if (isOwnListing(listing)) {
      notify('You cannot report your own listing.', 'info');
      return;
    }
    targetLabel = listing.title;
    targetSub = `${sellerOf(listing).account} · reports go to moderation; no game input is sent.`;
  } else if (targetType === 'user' && targetId === ownUser()?.id) {
    notify('You cannot report your own profile.', 'info');
    return;
  }
  targetLabel = targetLabel || (targetType === 'user' ? 'Report seller' : targetType === 'review' ? 'Report review' : 'Report request');
  targetSub = targetSub || 'Reports go to moderation; no game input is sent.';
  if (!state.linked) {
    openIdentityModal({ intent: { type: 'report', targetType, targetId, label: targetLabel, sub: targetSub } });
    return;
  }
  state.report = { ...emptyReportState(), targetType, targetId, targetLabel, targetSub };
  state.modal = { type: 'report' };
  render({ keepScroll: true });
}

async function submitReport() {
  if (!state.report || state.report.busy) return;
  const { targetType, targetId } = state.report;
  if (!targetId) return;
  state.report.busy = true;
  state.report.error = '';
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesReport?.({
      targetType,
      targetId,
      reason: state.report.reason,
      note: String(state.report.note || '').trim()
    });
  } catch (error) {
    res = { ok: false, error: { code: 'bridge_error', message: String(error?.message || error) } };
  }
  state.report.busy = false;
  if (!res || res.ok === false) {
    state.report.error = errorMessage(res, 'Could not submit the report.');
    render({ keepScroll: true });
    return;
  }
  state.modal = null;
  state.report = emptyReportState();
  notify('Report submitted to moderation.', 'ok');
}

async function acknowledgeWarning(id) {
  if (!id || state.warningBusy) return;
  state.warningBusy = id;
  let res;
  try {
    res = await window.nyxih?.servicesAckWarning?.(id);
  } catch (error) {
    res = { ok: false, error: { code: 'bridge_error', message: String(error?.message || error) } };
  }
  state.warningBusy = '';
  if (!res || res.ok === false) {
    notify(errorMessage(res, 'Could not acknowledge the warning.'), 'error');
    return;
  }
  notify('Warning acknowledged.', 'ok');
  await loadStatus({ silent: true });
  render({ keepScroll: true });
}

/* ---------- reviews modal ---------- */

async function fetchReviews(sellerId) {
  if (!sellerId) return;
  if (state.modal?.type === 'reviews' && state.modal.sellerId === sellerId) {
    state.modal.loading = true;
    state.modal.error = '';
    render({ keepScroll: true });
  }
  let res;
  try {
    res = await window.nyxih?.servicesReviews?.(sellerId);
  } catch (error) {
    res = { ok: false, error: { code: 'bridge_error', message: String(error?.message || error) } };
  }
  if (state.modal?.type === 'reviews' && state.modal.sellerId === sellerId) {
    if (!res || res.ok === false) {
      state.modal.loading = false;
      state.modal.error = errorMessage(res, 'Could not load reviews.');
      render({ keepScroll: true });
      return;
    }
    const reviews = (Array.isArray(res.reviews) ? res.reviews : []).map((raw, index) => ({
      id: raw.id || `review-${index}`,
      value: Number(raw.value) > 0 ? 1 : -1,
      body: raw.body || '',
      buyer: raw.buyerCharacter || 'Buyer',
      ago: relativeTime(raw.createdAt) || ''
    }));
    state.reviewsCache[sellerId] = {
      reviews,
      summary: res.summary && typeof res.summary === 'object' ? res.summary : null
    };
    state.modal.loading = false;
    state.modal.error = '';
    if (res.seller?.displayName && state.modal.seller) state.modal.seller = { ...state.modal.seller, account: res.seller.displayName };
    render({ keepScroll: true });
  }
}

function openReviews(sellerId) {
  const id = String(sellerId || '');
  if (!id) return;
  const seller = sellerInfoById(id);
  state.modal = {
    type: 'reviews',
    sellerId: id,
    seller: seller || { id, account: 'Seller', character: '', className: '', level: null, rating: { up: 0, down: 0, completed: 0 } },
    loading: true,
    error: ''
  };
  render({ keepScroll: true });
  void fetchReviews(id);
}

/* ---------- my listing actions ---------- */

function actionError(res, fallback) {
  return errorMessage(res, fallback);
}

async function bumpListing(listingId) {
  const listing = myListingById(listingId);
  if (!listing || state.actionBusy) return;
  state.actionBusy = `bump:${listing.id}`;
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesBumpListing?.(listing.id);
  } catch (error) {
    res = { ok: false, error: { message: String(error?.message || error) } };
  }
  state.actionBusy = '';
  if (!res || res.ok === false) {
    await loadMyListings({ silent: true });
    notify(actionError(res, listing.category === 'carries' ? 'Could not refresh the listing.' : 'Could not bump the listing.'), 'error');
    return;
  }
  await Promise.all([loadMyListings({ silent: true }), loadBoard({ silent: true })]);
  notify(listing.category === 'carries'
    ? 'Carry listing refreshed — it is live for another hour.'
    : 'Listing bumped — it moves to the top of the board.', 'ok');
}

async function repostListing(listingId) {
  const listing = myListingById(listingId);
  if (!listing || state.actionBusy) return;
  state.actionBusy = `repost:${listing.id}`;
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesRepostListing?.(listing.id);
  } catch (error) {
    res = { ok: false, error: { message: String(error?.message || error) } };
  }
  state.actionBusy = '';
  if (!res || res.ok === false) {
    await loadMyListings({ silent: true });
    notify(actionError(res, 'Could not repost the carry.'), 'error');
    return;
  }
  await Promise.all([loadMyListings({ silent: true }), loadBoard({ silent: true })]);
  notify('Carry reposted — the same listing is live for another hour.', 'ok');
}

async function togglePauseListing(listingId) {
  const listing = myListingById(listingId);
  if (!listing || state.actionBusy) return;
  const paused = listing.status === 'open';
  state.actionBusy = `pause:${listing.id}`;
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesPauseListing?.(listing.id, paused);
  } catch (error) {
    res = { ok: false, error: { message: String(error?.message || error) } };
  }
  state.actionBusy = '';
  if (!res || res.ok === false) {
    await loadMyListings({ silent: true });
    notify(actionError(res, paused ? 'Could not pause the listing.' : 'Could not resume the listing.'), 'error');
    return;
  }
  await Promise.all([loadMyListings({ silent: true }), loadBoard({ silent: true })]);
  notify(paused ? 'Listing paused — hidden from the board until you resume it.' : 'Listing resumed — it is back on the board.', 'ok');
}

async function deleteListing(listingId) {
  const listing = myListingById(listingId);
  if (!listing || state.actionBusy) return;
  state.actionBusy = `delete:${listing.id}`;
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesDeleteListing?.(listing.id);
  } catch (error) {
    res = { ok: false, error: { message: String(error?.message || error) } };
  }
  state.actionBusy = '';
  if (!res || res.ok === false) {
    await loadMyListings({ silent: true });
    notify(actionError(res, 'Could not delete the listing.'), 'error');
    return;
  }
  state.deleteConfirm = '';
  await Promise.all([loadMyListings({ silent: true }), loadRequests({ silent: true }), loadBoard({ silent: true })]);
  notify('Listing deleted from the board.', 'ok');
}

function openSpotsModal(listingId) {
  const listing = myListingById(listingId);
  if (!listing || !isOwnListing(listing) || listing.category !== 'carries') return;
  state.spotsDraft = {
    listingId: listing.id,
    value: String(listing.baseSpots != null ? Number(listing.baseSpots) : Number(listing.details?.spots ?? 0))
  };
  state.spotsError = '';
  state.spotsBusy = false;
  state.modal = { type: 'spots', listingId: listing.id };
  render({ keepScroll: true });
}

async function saveSpots() {
  if (!state.modal || state.modal.type !== 'spots' || state.spotsBusy) return;
  const listing = myListingById(state.modal.listingId);
  if (!listing || !isOwnListing(listing)) return;
  const value = Number(document.getElementById('spots-value')?.value ?? state.spotsDraft.value);
  if (!Number.isInteger(value) || value < 0 || value > 5) {
    state.spotsError = 'Choose between 0 and 5 free spots.';
    render({ keepScroll: true });
    return;
  }
  state.spotsBusy = true;
  state.spotsError = '';
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesSetListingSpots?.(listing.id, value);
  } catch (error) {
    res = { ok: false, error: { message: String(error?.message || error) } };
  }
  state.spotsBusy = false;
  if (!res || res.ok === false) {
    state.spotsError = actionError(res, 'Could not update open spots.');
    render({ keepScroll: true });
    return;
  }
  state.modal = null;
  await Promise.all([loadMyListings({ silent: true }), loadBoard({ silent: true })]);
  notify(`Free spot allowance updated to ${value} — open spots recalculated.`, 'ok');
}

/* ---------- posting ---------- */

function sidebarPostSelection() {
  const category = CATEGORY_TREE[state.category] ? state.category : 'carries';
  const subtypes = CATEGORY_TREE[category].subtypes;
  const subtype = state.subtype && subtypes[state.subtype] ? state.subtype : Object.keys(subtypes)[0];
  return { category, subtype };
}

function clearPostTransientState() {
  state.postError = '';
  state.bulkPickerOpen = false;
  state.bulkSearch = '';
  state.bulkCustom = false;
}

/**
 * Clicking Post new opens the type selected on the left. Switching to a
 * different category/subtype starts a fresh draft; opening the same type keeps
 * whatever is already in the form.
 */
function syncPostDraftToSelection() {
  const selection = sidebarPostSelection();
  const draft = state.postDraft || defaultPostDraft();
  if (draft.category === selection.category && draft.subtype === selection.subtype) return false;
  state.postDraft = { ...defaultPostDraft(), category: selection.category, subtype: selection.subtype };
  clearPostTransientState();
  syncDraftDefaults();
  return true;
}

function resetPostForm({ keepType = true } = {}) {
  const previous = state.postDraft || {};
  const keep = keepType && CATEGORY_TREE[previous.category];
  const selection = keep
    ? {
        category: previous.category,
        subtype: CATEGORY_TREE[previous.category].subtypes[previous.subtype]
          ? previous.subtype
          : Object.keys(CATEGORY_TREE[previous.category].subtypes)[0]
      }
    : sidebarPostSelection();
  state.postDraft = { ...defaultPostDraft(), category: selection.category, subtype: selection.subtype };
  clearPostTransientState();
  syncDraftDefaults();
}

async function publishListing() {
  if (state.publishing) return;
  if (!state.linked) {
    openIdentityModal({ intent: { type: 'post' } });
    return;
  }
  const error = validatePostDraft();
  if (error) {
    state.postError = error;
    render({ keepScroll: true });
    return;
  }
  const payload = postPayload();
  state.publishing = true;
  state.postError = '';
  render({ keepScroll: true });
  let res;
  try {
    res = await window.nyxih?.servicesCreateListing?.(payload);
  } catch (err) {
    res = { ok: false, error: { code: 'bridge_error', message: String(err?.message || err) } };
  }
  state.publishing = false;
  if (!res || res.ok === false || !res.listing) {
    state.postError = errorMessage(res, 'Could not publish the listing.');
    render({ keepScroll: true });
    return;
  }
  resetPostForm();
  state.tab = 'my';
  state.modal = null;
  await Promise.all([loadMyListings({ silent: true }), loadBoard({ silent: true })]);
  notify(`Listing published — it is live on the board for ${payload.category === 'carries' ? '1 hour' : '24 hours'}.`, 'ok');
  renderIfIdle({ force: true });
}

/* ---------- navigation / modal close ---------- */

function setTab(tab, { fresh = true } = {}) {
  if (!['board', 'post', 'requests', 'my'].includes(tab)) return;
  if (tab === 'post') syncPostDraftToSelection();
  state.tab = tab;
  state.modal = null;
  state.postError = '';
  if (tab === 'requests' && state.linked) void loadRequests({ silent: true });
  if (tab === 'my' && state.linked) void loadMyListings({ silent: true });
  if (fresh) renderFresh(); else render();
}

function selectCategory(category, subtype = 'all') {
  if (category === 'all' || !CATEGORY_TREE[category]) {
    state.category = 'all';
    state.subtype = 'all';
  } else {
    state.category = category;
    state.subtype = subtype && CATEGORY_TREE[category].subtypes[subtype] ? subtype : 'all';
  }
  state.tab = 'board';
  state.modal = null;
  renderFresh();
}

function closeModal() {
  if (!state.modal) return;
  const modal = state.modal;
  if (modal.type === 'identity') {
    if (modal && state.identity?.busy) return;
    state.pendingIntent = null;
    state.identity = null;
    state.modal = null;
    render({ keepScroll: true });
    return;
  }
  if (modal.type === 'request') {
    if (modal.busy) return;
    const prep = modal.prep;
    state.modal = null;
    render({ keepScroll: true });
    if (prep?.request?.id && !modal.sent) void cancelRequestQuietly(prep.request.id);
    return;
  }
  if (modal.type === 'spots') {
    if (state.spotsBusy) return;
    state.spotsError = '';
  }
  if (modal.type === 'report') {
    if (state.report?.busy) return;
    state.report = emptyReportState();
  }
  state.modal = null;
  render({ keepScroll: true });
}

/* ---------- open payload from main ---------- */

function applyPayload(payload) {
  if (!payload || typeof payload !== 'object') return;
  if (payload.tab && ['board', 'post', 'requests', 'my'].includes(payload.tab)) state.tab = payload.tab;
  if (payload.category && CATEGORY_TREE[payload.category]) {
    state.category = payload.category;
    state.subtype = payload.subtype && CATEGORY_TREE[payload.category].subtypes[payload.subtype] ? payload.subtype : 'all';
    if (!payload.tab) state.tab = 'board';
    if (payload.game && ['poe1', 'poe2'].includes(payload.game)) state.gameFilter = payload.game;
  }
  if (payload.incoming) {
    state.tab = 'requests';
    state.modal = null;
  }
  // Opening Post new from the companion menu / main process should also pick up
  // the selected category/subtype (or fall back to Boss carry).
  if (state.tab === 'post') syncPostDraftToSelection();
}

let listening = false;
let initialized = false;
let pendingPayload = null;
let boardTimer = null;
let requestTimer = null;
let statusTimer = null;

async function handleOpenPayload(payload) {
  if (!state.metaLoaded) {
    pendingPayload = payload;
    return;
  }
  applyPayload(payload);
  state.modal = null;
  renderFresh();
  await refreshOnShow();
  if (payload && payload.incoming) await openIncomingModal();
}

function startTimers() {
  if (boardTimer || typeof setInterval !== 'function') return;
  boardTimer = setInterval(() => {
    if (!isVisible()) return;
    void loadStatus({ silent: true });
    void loadBoard({ silent: true });
    if (state.linked) {
      void loadRequests({ silent: true });
      void loadMyListings({ silent: true });
    }
  }, POLL_BOARD_MS);
  requestTimer = setInterval(() => {
    if (!isVisible() || !state.linked) return;
    void loadRequests({ silent: true });
  }, POLL_REQUESTS_MS);
  statusTimer = setInterval(() => {
    if (!isVisible()) return;
    void loadStatus({ silent: true });
  }, POLL_STATUS_MS);
}

function handleVisibility() {
  if (isVisible()) void refreshOnShow();
}

async function bootstrap() {
  await Promise.all([loadStatus({ silent: true }), loadMeta()]);
  // GGG account characters power the identity/post dropdowns. This runs in the
  // background; a missing login simply surfaces login buttons in the modal.
  void loadGggCharacters({ refresh: true });
  await Promise.all([
    loadBoard({ silent: true }),
    state.linked ? loadRequests({ silent: true }) : Promise.resolve(true),
    state.linked ? loadMyListings({ silent: true }) : Promise.resolve(true)
  ]);
  renderFresh();
  if (pendingPayload) {
    const payload = pendingPayload;
    pendingPayload = null;
    await handleOpenPayload(payload);
  }
}

/* ---------- event handlers ---------- */

async function handleClick(event) {
  const target = event.target?.closest?.('[data-action]') || null;
  const backdrop = event.target?.closest?.('[data-modal-backdrop]') || null;
  if (backdrop && event.target === backdrop) {
    closeModal();
    return;
  }
  if (!target) return;
  const action = target.dataset.action;
  const listingId = target.dataset.listing || '';
  const request = () => requestFromTarget(target, 'incoming');

  if (action === 'tab') {
    setTab(target.dataset.tab);
    return;
  }
  if (action === 'category') {
    selectCategory(target.dataset.category, 'all');
    return;
  }
  if (action === 'subtype') {
    selectCategory(target.dataset.category, target.dataset.subtype);
    return;
  }
  if (action === 'clear-board-filters') {
    state.category = 'all';
    state.subtype = 'all';
    state.search = '';
    state.availableOnly = true;
    state.gameFilter = 'poe2';
    renderFresh();
    return;
  }
  if (action === 'refresh' || action === 'retry') {
    void manualRefresh();
    return;
  }
  if (action === 'refresh-requests') {
    void loadRequests({ silent: false });
    return;
  }
  if (action === 'refresh-my') {
    void loadMyListings({ silent: false });
    return;
  }
  if (action === 'request') {
    void openRequestModal(listingId);
    return;
  }
  if (action === 'report') {
    openReport(target.dataset.targetType || 'listing', target.dataset.targetId || listingId, {
      label: target.dataset.targetLabel || '',
      sub: target.dataset.targetSub || ''
    });
    return;
  }
  if (action === 'ack-warning') {
    await acknowledgeWarning(target.dataset.warningId || '');
    return;
  }
  if (action === 'seller-reviews' || action === 'open-reviews') {
    openReviews(target.dataset.seller || listingId);
    return;
  }
  if (action === 'open-incoming') {
    void openIncomingModal();
    return;
  }
  if (action === 'close-modal') {
    closeModal();
    return;
  }
  if (action === 'close-window') {
    window.nyxih?.closeServices?.();
    return;
  }
  if (action === 'help') {
    state.modal = { type: 'help' };
    render({ keepScroll: true });
    return;
  }
  if (action === 'dismiss-notice') {
    dismissNotice();
    return;
  }
  if (action === 'open-identity') {
    openIdentityModal();
    return;
  }
  if (action === 'identity-refresh') {
    void refreshIdentityFromClient();
    return;
  }
  if (action === 'choose-client-log') {
    void chooseClientLogFile();
    return;
  }
  if (action === 'login-ggg') {
    void loginGgg(target?.dataset?.game || ownProfile()?.game || 'poe2');
    return;
  }
  if (action === 'open-ggg-account') {
    if (state.modal) closeModal();
    void window.nyxih?.openGggAccount?.();
    return;
  }
  if (action === 'switch-ggg') {
    void loginGgg(target?.dataset?.game || currentGameForIdentity());
    return;
  }
  if (action === 'refresh-ggg') {
    void loadGggCharacters({ refresh: true });
    return;
  }
  if (action === 'identity-submit') {
    void submitIdentity();
    return;
  }
  if (action === 'identity-unlink') {
    if (state.identity && !state.identity.busy) {
      state.identity.confirm = 'unlink';
      state.identity.error = '';
      render({ keepScroll: true });
    }
    return;
  }
  if (action === 'identity-delete') {
    if (state.identity && !state.identity.busy) {
      state.identity.confirm = 'delete';
      state.identity.error = '';
      render({ keepScroll: true });
    }
    return;
  }
  if (action === 'identity-confirm-cancel') {
    if (state.identity && !state.identity.busy) {
      state.identity.confirm = '';
      state.identity.error = '';
      render({ keepScroll: true });
    }
    return;
  }
  if (action === 'identity-confirm-unlink') {
    void executeUnlink();
    return;
  }
  if (action === 'identity-confirm-delete') {
    void executeDelete();
    return;
  }
  if (action === 'set-presence') {
    void setPresence(target.dataset.presence);
    return;
  }
  if (action === 'accept') {
    const item = request();
    if (item) void requestAction(item.id, 'accept');
    return;
  }
  if (action === 'invite') {
    const item = request();
    if (item) void requestAction(item.id, 'invite');
    return;
  }
  if (action === 'decline') {
    const item = request();
    if (item) void requestAction(item.id, 'decline');
    return;
  }
  if (action === 'mark-done') {
    const item = request();
    if (item) void requestAction(item.id, 'done');
    return;
  }
  if (action === 'copy-reply') {
    const item = request();
    if (item) void copyWithToast(replyTextFor(item), 'Reply whisper copied.');
    return;
  }
  if (action === 'copy-invite') {
    const item = request();
    if (item) void copyWithToast(inviteTextFor(item), 'Invite command copied.');
    return;
  }
  if (action === 'buyer-complete') {
    const item = requestFromTarget(target, 'outgoing');
    if (item) void requestAction(item.id, 'complete');
    return;
  }
  if (action === 'cancel-outgoing') {
    const item = requestFromTarget(target, 'outgoing');
    if (item) void requestAction(item.id, 'cancel');
    return;
  }
  if (action === 'copy-request') {
    const item = requestFromTarget(target, 'outgoing');
    if (item) void copyWithToast(requestWhisperFor(item), 'Request whisper copied.');
    return;
  }
  if (action === 'send-request') {
    void sendPreparedRequest();
    return;
  }
  if (action === 'retry-prepare') {
    const modal = state.modal;
    if (modal?.type === 'request') {
      const id = modal.listingId;
      state.modal = null;
      void openRequestModal(id);
    }
    return;
  }
  if (action === 'review-up' || action === 'review-down') {
    const id = target.dataset.request;
    if (id) {
      reviewDraftFor(id).value = action === 'review-up' ? 1 : -1;
      delete state.reviewErrors[id];
      render({ keepScroll: true });
    }
    return;
  }
  if (action === 'review-submit') {
    void submitReview(target.dataset.request);
    return;
  }
  if (action === 'review-skip') {
    skipReview(target.dataset.request);
    return;
  }
  if (action === 'post-category') {
    const category = target.dataset.category;
    if (CATEGORY_TREE[category]) {
      state.postDraft.category = category;
      state.postDraft.subtype = Object.keys(CATEGORY_TREE[category].subtypes)[0];
      state.postDraft.target = '';
      state.postDraft.customTarget = '';
      if (category === 'carries') state.postDraft.lootRule = 'carry_keeps';
      state.bulkPickerOpen = false;
      state.bulkSearch = '';
      state.bulkCustom = false;
      state.postError = '';
      render({ keepScroll: true });
    }
    return;
  }
  if (action === 'post-subtype') {
    const subtype = target.dataset.subtype;
    if (CATEGORY_TREE[state.postDraft.category]?.subtypes[subtype]) {
      const oldSubtype = state.postDraft.subtype;
      state.postDraft.subtype = subtype;
      if (['boss', 'trial'].includes(subtype) || ['boss', 'trial'].includes(oldSubtype)) {
        state.postDraft.target = '';
        state.postDraft.customTarget = '';
      }
      if (['boss', 'trial'].includes(subtype) && !['your_loot', 'carry_keeps', 'split'].includes(state.postDraft.lootRule)) {
        state.postDraft.lootRule = 'carry_keeps';
      }
      state.postError = '';
      render({ keepScroll: true });
    }
    return;
  }
  if (action === 'toggle-bulk-picker') {
    state.bulkPickerOpen = !state.bulkPickerOpen;
    state.bulkSearch = '';
    render({ keepScroll: true });
    return;
  }
  if (action === 'toggle-bulk-custom') {
    state.bulkCustom = !state.bulkCustom;
    state.bulkPickerOpen = false;
    state.bulkSearch = '';
    if (state.bulkCustom) {
      state.postDraft.unit = '';
      state.postDraft.bulkItemId = '';
    }
    state.postError = '';
    render({ keepScroll: true });
    return;
  }
  if (action === 'bulk-show-beasts') {
    state.bulkSearch = 'beasts';
    state.bulkPickerOpen = true;
    state.bulkCustom = false;
    state.postError = '';
    render({ keepScroll: true });
    return;
  }
  if (action === 'pick-bulk-item') {
    const name = target.dataset.itemName || '';
    const id = target.dataset.itemId || '';
    const picked = bulkItemsFor(state.postDraft.game).find((item) => item.id === id || item.name === name) || {
      id,
      name,
      kind: target.dataset.itemKind || '',
      group: target.dataset.itemGroup || ''
    };
    state.postDraft.unit = name;
    state.postDraft.bulkItemId = id;
    if (bulkItemIsBeast(picked)) state.postDraft.bulkType = 'beasts';
    state.bulkCustom = false;
    state.bulkPickerOpen = false;
    state.bulkSearch = '';
    state.postError = '';
    render({ keepScroll: true });
    return;
  }
  if (action === 'publish-listing') {
    void publishListing();
    return;
  }
  if (action === 'reset-post') {
    resetPostForm();
    render({ keepScroll: true });
    return;
  }
  if (action === 'edit-spots') {
    openSpotsModal(listingId);
    return;
  }
  if (action === 'save-spots') {
    void saveSpots();
    return;
  }
  if (action === 'bump-listing') {
    void bumpListing(listingId);
    return;
  }
  if (action === 'repost-listing') {
    void repostListing(listingId);
    return;
  }
  if (action === 'pause-listing') {
    void togglePauseListing(listingId);
    return;
  }
  if (action === 'delete-listing') {
    state.deleteConfirm = listingId;
    render({ keepScroll: true });
    return;
  }
  if (action === 'delete-listing-cancel') {
    state.deleteConfirm = '';
    render({ keepScroll: true });
    return;
  }
  if (action === 'delete-listing-confirm') {
    void deleteListing(listingId);
    return;
  }
  if (action === 'submit-report') {
    void submitReport();
    return;
  }
  if (action === 'retry-reviews') {
    if (state.modal?.type === 'reviews') void fetchReviews(state.modal.sellerId);
  }
}

function handleInput(event) {
  const target = event.target;
  if (!target) return;
  if (target.id === 'post-bulk-search') {
    state.bulkSearch = target.value;
    const grid = document.getElementById('post-bulk-grid');
    if (grid) grid.innerHTML = bulkGridMarkup();
    const count = document.getElementById('post-bulk-count');
    if (count) count.textContent = bulkCountLabel();
    return;
  }
  if (target.id === 'services-search') {
    state.search = target.value;
    render({ keepScroll: true });
    return;
  }
  if (target.dataset.postField) {
    const field = target.dataset.postField;
    state.postDraft[field] = target.value;
    state.postError = '';
    // Keep the form DOM (and the caret, especially in number fields) intact:
    // only the live preview card updates while typing.
    updatePostPreview();
    return;
  }
  if (target.dataset.reviewField === 'body') {
    const id = target.dataset.request;
    if (id) {
      reviewDraftFor(id).body = target.value;
      delete state.reviewErrors[id];
    }
    return;
  }
  if (target.dataset.reportField === 'note') {
    state.report.note = target.value;
    return;
  }
  if (target.dataset.identityField) {
    const field = target.dataset.identityField;
    // Character and level are read-only auto values unless the modal is in
    // manual first-link mode (no Client.txt character was found).
    if (field === 'poeCharacter' || field === 'level') {
      if (!state.identity?.manual) return;
      if (state.identity?.fields) {
        state.identity.fields[field] = target.value;
        state.identity.manualTouched = true;
        state.identity.error = '';
      }
      return;
    }
    if (state.identity?.fields) {
      state.identity.fields[field] = target.type === 'checkbox' ? Boolean(target.checked) : target.value;
      state.identity.error = '';
    }
  }
}

function handleChange(event) {
  const target = event.target;
  if (!target) return;
  if (target.id === 'services-game-filter') {
    state.gameFilter = ['poe2', 'poe1', 'all'].includes(target.value) ? target.value : 'poe2';
    state.category = 'all';
    state.subtype = 'all';
    state.search = '';
    renderFresh();
    return;
  }
  if (target.id === 'services-available-only') {
    state.availableOnly = Boolean(target.checked);
    render({ keepScroll: true });
    return;
  }
  if (target.dataset.spotsField === 'value') {
    state.spotsDraft.value = target.value;
    return;
  }
  if (target.dataset.reportField === 'reason') {
    state.report.reason = target.value;
    return;
  }
  if (target.dataset.identityCharacterSelect !== undefined) {
    const roster = identityRoster();
    const entry = roster.find((item) => item.name === target.value);
    if (entry && state.identity?.fields) {
      state.identity.fields.poeCharacter = entry.name;
      state.identity.fields.level = String(entry.level);
      state.identity.manual = true;
      state.identity.manualTouched = true;
      state.identity.error = '';
      render({ keepScroll: true });
    }
    return;
  }
  if (target.dataset.identityField) {
    const field = target.dataset.identityField;
    if (field === 'poeCharacter' || field === 'level') {
      if (!state.identity?.manual) return;
      if (state.identity?.fields) {
        state.identity.fields[field] = target.value;
        state.identity.manualTouched = true;
        state.identity.error = '';
      }
      return;
    }
    if (state.identity?.fields) {
      state.identity.fields[field] = target.type === 'checkbox' ? Boolean(target.checked) : target.value;
      state.identity.error = '';
    }
    return;
  }
  if (target.dataset.postCharacter !== undefined) {
    void selectPostCharacter(target.value);
    return;
  }
  if (target.dataset.postField) {
    const field = target.dataset.postField;
    state.postDraft[field] = target.value;
    if (field === 'game') {
      const nextGame = state.postDraft.game;
      state.postDraft.league = defaultLeagueFor(nextGame);
      if (state.postDraft.priceCurrency !== 'free' && !currencyList(nextGame).some((entry) => entry.code === state.postDraft.priceCurrency)) {
        state.postDraft.priceCurrency = 'chaos';
      }
      if (['boss', 'trial'].includes(state.postDraft.subtype)) {
        state.postDraft.target = '';
        state.postDraft.customTarget = '';
      }
      if (state.postDraft.unit && !bulkItemFor(state.postDraft.unit, nextGame)) {
        state.postDraft.unit = '';
        state.postDraft.bulkItemId = '';
      }
      if (state.postDraft.bulkType === 'beasts' && nextGame !== 'poe1') {
        state.postDraft.bulkType = 'currency';
      }
      state.bulkPickerOpen = false;
      state.bulkSearch = '';
      state.bulkCustom = false;
    }
    if (field === 'target' && state.postDraft.target !== CUSTOM_TARGET) {
      state.postDraft.customTarget = '';
    }
    state.postError = '';
    render({ keepScroll: true });
    return;
  }
}

function handleKeydown(event) {
  if (event.key === 'Escape' && state.modal) {
    closeModal();
  }
}

function updatePostPreview() {
  const card = document.querySelector('.svc-preview-pane .svc-card');
  if (card) card.outerHTML = renderListingCard(postDraftListing(), { preview: true });
  const error = document.querySelector('.svc-form-error');
  if (error) error.remove();
  state.postError = '';
}

/* ---------- init ---------- */

function init() {
  const root = document.getElementById('services-root');
  if (!root) return;
  if (!listening) {
    listening = true;
    root.addEventListener('click', handleClick);
    root.addEventListener('input', handleInput);
    root.addEventListener('change', handleChange);
    root.addEventListener('submit', (event) => event.preventDefault());
    document.addEventListener('keydown', handleKeydown);
  }
  if (initialized) {
    renderFresh();
    void refreshOnShow();
    return;
  }
  initialized = true;
  loadSkippedReviews();
  window.nyxih?.onServicesOpen?.((payload) => {
    void handleOpenPayload(payload);
  });
  window.nyxih?.onServicesStatus?.((payload) => handleStatusEvent(payload));
  window.nyxih?.onServicesLog?.((event) => handleLogEvent(event));
  window.nyxih?.onTradeSearchLogin?.((info) => {
    if (info && info.game) void loadGggCharacters({ refresh: true });
  });
  /* Sync validated auth state from main. On login/logout we refresh the GGG
     character list; character selection updates the active person in place. */
  window.nyxih?.onAuthChanged?.((info) => {
    if (!info || !info.auth || !info.game) return;
    const game = info.game;
    const wasLoggedIn = Boolean(state.gggLogin?.[game]?.loggedIn);
    state.gggLogin = {
      ...(state.gggLogin || {}),
      [game]: info.auth
    };
    if (info.auth.account) state.gggAccount = info.auth.account;
    if (wasLoggedIn !== Boolean(info.auth.loggedIn)) {
      // First login (or logout) needs the fresh GGG roster; loadGggCharacters
      // broadcasts auth again, but the second pass sees no login-state change.
      void loadGggCharacters({ refresh: true });
    } else if (info.auth.loggedIn && state.characters) {
      const active = info.auth.active || '';
      const entry = (state.characters.roster || []).find(
        (item) => item.source === 'ggg' && item.name.toLowerCase() === String(active).toLowerCase()
      );
      state.characters = {
        ...state.characters,
        active,
        ...(active && entry
          ? { resolved: { character: entry.name, className: entry.className || null, level: entry.level } }
          : {})
      };
    }
    if (isVisible()) {
      render({ keepScroll: true });
    }
  });
  window.nyxih?.onServicesIncomingState?.((incoming) => applyIncomingStateFromMain(incoming));
  window.nyxih?.onServicesIncomingAction?.((payload) => applyIncomingActionFromMain(payload));
  // Optional bridge hints (when exposed): buyer replies and main-side listing
  // changes (auto-spot sync, popup actions) refresh the desk without waiting
  // for the next poll.
  window.nyxih?.onServicesRequestsChanged?.((info) => {
    if (!isVisible()) return;
    void loadRequests({ silent: true });
    if (info && typeof info === 'object' && (info.code || info.reply)) scheduleRequestsRefresh();
  });
  window.nyxih?.onServicesListingsChanged?.((info) => {
    if (!isVisible() || !state.linked) return;
    if (info && typeof info === 'object' && info.reason === 'create') return;
    void loadMyListings({ silent: true });
    void loadBoard({ silent: true });
  });
  document.addEventListener('visibilitychange', handleVisibility);
  startTimers();
  renderFresh();
  void bootstrap();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
