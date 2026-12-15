'use strict';

/* ==========================================================================
   Nyxih Services — preview window
   Sample data only for now. Nothing here sends game input, network requests
   or payments; the live Worker/backend bridge is the next integration step.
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

const REGIONS = [
  ['EU', 'Europe'],
  ['NA', 'North America'],
  ['ASIA', 'Asia'],
  ['OCE', 'OCE'],
  ['OTHER', 'Other']
];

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
  ['transmute', 'Transmutation'],
  ['augment', 'Augmentation'],
  ['wisdom', 'Wisdom'],
  ['portal', 'Portal'],
  ['whetstone', 'Whetstone'],
  ['armourer', 'Armourer'],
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

const LEAGUES_BY_GAME = {
  poe2: ['Conquerors of Wraeclast', 'Standard'],
  poe1: ['Standard', 'Covens']
};

const REQUEST_STEPS = ['pending', 'seen', 'accepted', 'invited', 'completed'];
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
  expired: 'Expired'
};

const DEMO_USER_ID = 'u-you';
const DEFAULT_SELLER_ID = 'u-vaal';
const DEMO_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CUSTOM_TARGET = '__custom__';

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

function gameName(game) {
  return game === 'poe1' ? 'PoE 1' : 'PoE 2';
}

function leagueName(game, league) {
  return `${gameName(game)} · ${league || 'Standard'}`;
}

function defaultGame() {
  return state.gameFilter === 'poe1' ? 'poe1' : 'poe2';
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
  const presence = presenceState(seller.presence);
  if (presence === 'available') return 'Available now';
  if (presence === 'afk') return `AFK${seller.afkLabel ? ` ${seller.afkLabel}` : ''}`;
  return `Last seen ${seller.lastSeenLabel || 'recently'}`;
}

function sellerInitials(seller) {
  return initials(seller.character || seller.account || '?');
}

function makeCode() {
  let out = '';
  for (let index = 0; index < 8; index += 1) {
    out += DEMO_CODE_ALPHABET[Math.floor(Math.random() * DEMO_CODE_ALPHABET.length)];
  }
  return `NX-${out}`;
}

/* ---------- demo data ---------- */

function demoSellers() {
  const seller = (id, account, character, className, level, region, presence, rating, extra = {}) => ({
    id,
    account,
    character,
    className,
    level,
    region,
    presence,
    afkLabel: extra.afkLabel || '',
    lastSeenLabel: extra.lastSeenLabel || '',
    linked: true,
    rating
  });
  return {
    'u-vaal': seller('u-vaal', 'VaalBossRuns', 'VaalQueen', 'Stormweaver', 94, 'EU', 'available', { up: 18, down: 1, completed: 24 }),
    'u-sekhemas': seller('u-sekhemas', 'SekhemasSprint', 'Sekhema', 'Deadeye', 91, 'EU', 'available', { up: 9, down: 0, completed: 11 }),
    'u-courier': seller('u-courier', 'CampaignCourier', 'Courier', 'Warbringer', 78, 'EU', 'afk', { up: 6, down: 1, completed: 7 }, { afkLabel: '4m' }),
    'u-warden': seller('u-warden', 'WaystoneWarden', 'Warden', 'Pathfinder', 90, 'EU', 'offline', { up: 4, down: 0, completed: 5 }, { lastSeenLabel: '2h ago' }),
    'u-crafty': seller('u-crafty', 'CraftyMira', 'Mira', 'Sorceress', 95, 'EU', 'available', { up: 12, down: 1, completed: 15 }),
    'u-bulk': seller('u-bulk', 'BulkWraeclast', 'Bulkman', 'Merchant', 84, 'EU', 'available', { up: 30, down: 2, completed: 41 }),
    'u-shaper': seller('u-shaper', 'ShaperSlayer', 'Slayer', 'Slayer', 96, 'NA', 'available', { up: 22, down: 0, completed: 26 }),
    'u-bench': seller('u-bench', 'BenchAndBeyond', 'Bench', 'Trickster', 92, 'EU', 'afk', { up: 11, down: 1, completed: 13 }, { afkLabel: '7m' })
  };
}

function demoListings() {
  return [
    {
      id: 'l-boss',
      sellerId: 'u-vaal',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'carries',
      subtype: 'boss',
      title: 'The Arbiter & Xesht — loot yours',
      description: 'Fast duo boss carry. I tank and damage; you stay alive and take the loot. Two spots per run — whisper for the next one.',
      priceAmount: 2,
      priceCurrency: 'divine',
      region: 'EU',
      details: { target: 'The Arbiter + Xesht (T15+)', lootRule: 'your_loot', spots: 2 },
      bumpedLabel: '2m ago',
      expiresLabel: '41h left',
      status: 'open'
    },
    {
      id: 'l-trial',
      sellerId: 'u-sekhemas',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'carries',
      subtype: 'trial',
      title: 'Sekhemas trial carry — 4 floors, all relics yours',
      description: 'Full four-floor Sekhemas run. You keep every relic and the final reward; I handle the rooms and boss.',
      priceAmount: 80,
      priceCurrency: 'chaos',
      region: 'EU',
      details: { target: 'Sekhemas, Trial of the Sekhemas (4 floors)', lootRule: 'your_loot', spots: 1 },
      bumpedLabel: '6m ago',
      expiresLabel: '37h left',
      status: 'open'
    },
    {
      id: 'l-level',
      sellerId: 'u-courier',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'carries',
      subtype: 'leveling',
      title: 'Act 1–3 campaign run — group play, you play',
      description: 'We party up and run Act 1–3 together. You join, play and travel with me — no account access, no piloting, no offline leveling.',
      priceAmount: 60,
      priceCurrency: 'exalted',
      region: 'EU',
      details: { target: 'Act 1–3 campaign (group play)', lootRule: 'not_applicable', spots: 3 },
      bumpedLabel: '11m ago',
      expiresLabel: '29h left',
      status: 'open'
    },
    {
      id: 'l-map',
      sellerId: 'u-warden',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'carries',
      subtype: 'map',
      title: 'T15–T16 waystone runs — 10 maps',
      description: 'Ten juiced T15–T16 waystones back-to-back. You keep maps and drops; I bring the damage and waystones.',
      priceAmount: 25,
      priceCurrency: 'chaos',
      region: 'EU',
      details: { target: 'T15–T16 waystones (10 runs)', lootRule: 'not_applicable', spots: 2 },
      bumpedLabel: '2h ago',
      expiresLabel: '22h left',
      status: 'open'
    },
    {
      id: 'l-craft',
      sellerId: 'u-crafty',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'crafting',
      subtype: 'crafting',
      title: 'Essence + prefix craft — +2 skill amulet project',
      description: 'I craft your amulet in game: essence slam then prefix work. Collateral and materials follow the listing terms; every step is shown in the party or on stream.',
      priceAmount: 3,
      priceCurrency: 'divine',
      region: 'EU',
      details: { craft: 'Essence + prefix craft for +2 skill amulet', collateral: 'seller', materials: 'buyer', item: 'Crimson Amulet (ilvl 82)' },
      bumpedLabel: '8m ago',
      expiresLabel: '46h left',
      status: 'open'
    },
    {
      id: 'l-bulk',
      sellerId: 'u-bulk',
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'bulk',
      subtype: 'bulk',
      title: 'Exalted Orbs in bulk — 1000 available',
      description: 'Selling Exalted Orbs in bulk. Minimum 100 per trade; fast invite, in-game trade only.',
      priceAmount: 12,
      priceCurrency: 'divine',
      region: 'EU',
      details: { bulkType: 'currency', quantity: 1000, unit: 'Exalted Orbs', minQuantity: 100 },
      bumpedLabel: '4m ago',
      expiresLabel: '44h left',
      status: 'open'
    },
    {
      id: 'l-shaper',
      sellerId: 'u-shaper',
      game: 'poe1',
      league: 'Standard',
      category: 'carries',
      subtype: 'boss',
      title: 'Uber Shaper carry — loot yours',
      description: 'Uber Shaper carry for PoE 1. Loot is yours; one spot per run, ready in Standard.',
      priceAmount: 40,
      priceCurrency: 'chaos',
      region: 'NA',
      details: { target: 'Uber Shaper', lootRule: 'your_loot', spots: 1 },
      bumpedLabel: '9m ago',
      expiresLabel: '38h left',
      status: 'open'
    },
    {
      id: 'l-bench',
      sellerId: 'u-bench',
      game: 'poe1',
      league: 'Standard',
      category: 'crafting',
      subtype: 'crafting',
      title: 'Delve + essence craft — 30% quality bow',
      description: 'PoE 1 bow craft: Delve/essence quality and endgame prefixes. In-game trade with collateral; never account access.',
      priceAmount: 150,
      priceCurrency: 'chaos',
      region: 'EU',
      details: { craft: 'Delve + essence bow craft (30% quality)', collateral: 'buyer', materials: 'buyer', item: 'Spine Bow (ilvl 86)' },
      bumpedLabel: '5m ago',
      expiresLabel: '40h left',
      status: 'open'
    },
    {
      id: 'l-own',
      sellerId: DEMO_USER_ID,
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      category: 'carries',
      subtype: 'map',
      title: 'T16 Waystone carry — 5 runs',
      description: 'Five T16 waystone runs. You keep drops; I bring the damage. Group play only — join the party and play with me.',
      priceAmount: 30,
      priceCurrency: 'chaos',
      region: 'EU',
      details: { target: 'T16 Waystones (5 runs)', lootRule: 'not_applicable', spots: 2 },
      partyMembers: [],
      spotCapacity: 2,
      bumpedLabel: 'just now',
      expiresLabel: '47h left',
      status: 'open'
    }
  ];
}

function demoReviews() {
  return {
    'u-vaal': [
      { buyer: 'AstraVale', character: 'Astra', value: 1, body: 'Clean Arbiter kill, loot was mine, no fuss.', ago: '2h ago' },
      { buyer: 'Tane', character: 'Tane', value: 1, body: 'Fast invite and a smooth run. Would book again.', ago: '1d ago' },
      { buyer: 'Rin', character: 'Rin', value: -1, body: 'Took a few minutes to get the invite.', ago: '3d ago' }
    ],
    'u-sekhemas': [
      { buyer: 'Mira', character: 'Mira', value: 1, body: 'Smooth four floors and all relics kept.', ago: '5h ago' }
    ],
    'u-crafty': [
      { buyer: 'Tane', character: 'Tane', value: 1, body: 'Explained every step and used collateral as listed.', ago: '1d ago' },
      { buyer: 'Vex', character: 'Vex', value: 1, body: 'Great amulet craft, no account nonsense.', ago: '2d ago' }
    ],
    'u-bulk': [
      { buyer: 'Rin', character: 'Rin', value: 1, body: 'Quick bulk trade, exact amount.', ago: '3h ago' },
      { buyer: 'Kade', character: 'Kade', value: 1, body: 'Sold 600 ex in two trades, easy.', ago: '1d ago' }
    ],
    'u-shaper': [
      { buyer: 'Vex', character: 'Vex', value: 1, body: 'One-shot Uber Shaper, loot all mine.', ago: '1d ago' }
    ],
    'u-you': [
      { buyer: 'AstraVale', character: 'Astra', value: 1, body: 'Fun waystone runs, drops were mine as promised.', ago: '1d ago' }
    ]
  };
}

function defaultIncoming() {
  return {
    id: 'req-in-1',
    code: 'NX-7K3F2A',
    buyerAccount: 'AstraVale',
    buyerCharacter: 'Astra',
    buyerClass: 'Deadeye',
    buyerLevel: 88,
    listingId: 'l-own',
    summary: 'Map carry — T16 Waystones (5 runs) — 30 Chaos',
    priceAmount: 30,
    priceCurrency: 'chaos',
    game: 'poe2',
    message: 'Ready when you are — I can join right now.',
    status: 'pending',
    sellerDone: false,
    createdAtLabel: 'just now'
  };
}

function defaultOutgoing() {
  return {
    id: 'req-out-1',
    code: 'NX-4M2P9Q',
    sellerId: 'u-crafty',
    listingId: 'l-craft',
    summary: 'Crafting service — Essence + prefix craft for +2 skill amulet — 3 Divine',
    priceAmount: 3,
    priceCurrency: 'divine',
    game: 'poe2',
    status: 'invited',
    buyerCharacter: 'NyxihTester',
    createdAtLabel: '6m ago'
  };
}

function defaultPostDraft() {
  return {
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    region: 'EU',
    category: 'carries',
    subtype: 'boss',
    title: '',
    description: '',
    priceAmount: '',
    priceCurrency: 'chaos',
    contactIgn: 'NyxihTester',
    contactDiscord: '',
    target: '',
    customTarget: '',
    lootRule: 'your_loot',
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
    bulkItemId: ''
  };
}

/* ---------- state ---------- */

const state = {
  tab: 'board',
  gameFilter: 'poe2',
  category: 'all',
  subtype: 'all',
  availableOnly: true,
  search: '',
  sellers: demoSellers(),
  listings: demoListings(),
  reviews: demoReviews(),
  meta: null,
  metaLoaded: false,
  bulkPickerOpen: false,
  bulkSearch: '',
  bulkCustom: false,
  spotsDraft: { listingId: null, value: '2' },
  logStatus: { watching: false, path: null, error: null, afk: false },
  user: {
    account: 'NyxihTester',
    character: 'NyxihTester',
    className: 'Stormweaver',
    level: 87,
    region: 'EU',
    presence: 'available',
    autoPresence: null,
    rating: { up: 7, down: 0, completed: 8 }
  },
  incoming: defaultIncoming(),
  outgoing: defaultOutgoing(),
  review: { requestId: 'req-out-1', value: 0, body: '', submitted: false, skipped: false },
  postDraft: defaultPostDraft(),
  postError: '',
  modal: null,
  report: { listingId: null, reason: 'scam', note: '' },
  toast: '',
  toastTimer: null,
  nextListingId: 1,
  nextOutgoingId: 1,
  refreshedLabel: 'just now'
};

/* ---------- selectors / helpers ---------- */

function ownSeller() {
  return {
    id: DEMO_USER_ID,
    account: state.user.account,
    character: state.user.character,
    className: state.user.className,
    level: state.user.level,
    region: state.user.region,
    presence: state.user.presence,
    autoPresence: state.user.autoPresence?.mode || null,
    afkLabel: state.user.presence === 'afk' ? 'just now' : '',
    lastSeenLabel: state.user.presence === 'offline' ? 'just now' : '',
    linked: true,
    rating: state.user.rating,
    isOwn: true
  };
}

function sellerFor(listing) {
  if (!listing) return ownSeller();
  if (listing.sellerId === DEMO_USER_ID) return ownSeller();
  return state.sellers[listing.sellerId] || ownSeller();
}

function sellerById(id) {
  if (id === DEMO_USER_ID) return ownSeller();
  return state.sellers[id] || ownSeller();
}

function listingById(id) {
  return state.listings.find((listing) => listing.id === id) || null;
}

function isOwnListing(listing) {
  return listing && listing.sellerId === DEMO_USER_ID;
}

function isListingAvailable(listing) {
  if (!listing || listing.status !== 'open') return false;
  const seller = sellerFor(listing);
  return seller.presence === 'available';
}

function isListingFull(listing) {
  return listing?.category === 'carries' && Number(listing.details?.spots ?? 0) <= 0;
}

function isListingRequestable(listing) {
  return isListingAvailable(listing) && !isListingFull(listing);
}

function partyMembersFor(listing) {
  return Array.isArray(listing?.partyMembers) ? listing.partyMembers : [];
}

function isBuyerInParty(listing, character) {
  const wanted = String(character || '').trim().toLowerCase();
  if (!wanted) return false;
  return partyMembersFor(listing).some((name) => String(name).toLowerCase() === wanted);
}

function activeIncoming() {
  return ['pending', 'seen', 'accepted', 'invited'].includes(state.incoming.status);
}

function currentListingForIncoming() {
  return listingById(state.incoming.listingId) || listingById('l-own');
}

function reviewsFor(sellerId) {
  return state.reviews[sellerId] || [];
}

function ratingTotals(seller) {
  const rating = seller.rating || { up: 0, down: 0, completed: 0 };
  return {
    up: rating.up || 0,
    down: rating.down || 0,
    completed: rating.completed || 0
  };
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

function bulkGameForIncoming() {
  return currentListingForIncoming()?.game || state.incoming.game || defaultGame();
}

function bulkGameForOutgoing() {
  return listingById(state.outgoing.listingId)?.game || state.outgoing.game || defaultGame();
}

function detailChips(listing) {
  const details = listing.details || {};
  const game = listing.game || defaultGame();
  const chips = [];
  if (listing.category === 'carries') {
    if (details.target) chips.push({ key: 'Target', value: details.target });
    if (details.lootRule && details.lootRule !== 'not_applicable') {
      chips.push({ key: 'Loot', value: LOOT_RULES[details.lootRule] || details.lootRule });
    }
    if (details.spots !== undefined) chips.push({ key: 'Spots', value: String(details.spots) });
    if (partyMembersFor(listing).length) {
      chips.push({ key: 'In party', value: partyMembersFor(listing).join(', ') });
    }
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

function countListings({ category = null, subtype = null, ignoreFilters = false } = {}) {
  return state.listings.filter((listing) => {
    if (listing.status !== 'open') return false;
    if (!ignoreFilters) {
      if (state.gameFilter !== 'all' && listing.game !== state.gameFilter) return false;
      if (state.availableOnly && !isListingAvailable(listing)) return false;
      if (state.search) {
        const seller = sellerFor(listing);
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
      const seller = sellerFor(listing);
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

function postDraftListing() {
  const draft = state.postDraft;
  const details = {};
  if (draft.category === 'carries') {
    details.target = draft.target === CUSTOM_TARGET
      ? String(draft.customTarget || '').trim()
      : String(draft.target || '').trim();
    details.lootRule = ['boss', 'trial'].includes(draft.subtype)
      ? draft.lootRule || 'your_loot'
      : 'not_applicable';
    if (draft.spots !== '' && Number.isFinite(Number(draft.spots))) details.spots = Number(draft.spots);
    if (draft.subtype === 'challenges' && draft.challengeCount !== '') details.challengeCount = Number(draft.challengeCount);
  } else if (draft.category === 'crafting') {
    details.craft = String(draft.craft || '').trim();
    details.collateral = draft.collateral || 'seller';
    details.materials = draft.materials || 'buyer';
    if (draft.item) details.item = String(draft.item).trim();
  } else {
    details.bulkType = draft.bulkType || 'currency';
    details.quantity = Number(draft.quantity) || 0;
    details.unit = String(draft.unit || '').trim();
    if (draft.minQuantity !== '') details.minQuantity = Number(draft.minQuantity);
    if (draft.preview) details.preview = String(draft.preview).trim();
  }
  return {
    id: 'preview',
    sellerId: DEMO_USER_ID,
    game: draft.game,
    league: draft.league,
    category: draft.category,
    subtype: draft.subtype,
    title: String(draft.title || '').trim() || 'Your listing title',
    description: String(draft.description || '').trim() || 'Describe your service, what the buyer needs to bring, and how you will run it.',
    priceAmount: Number(draft.priceAmount) || 0,
    priceCurrency: draft.priceCurrency || 'chaos',
    region: draft.region,
    details,
    bumpedLabel: 'just now',
    expiresLabel: '48h left',
    status: 'open'
  };
}

function validatePostDraft() {
  const draft = state.postDraft;
  const title = String(draft.title || '').trim();
  const description = String(draft.description || '').trim();
  if (!title) return 'Give the listing a title.';
  if (title.length > 80) return 'Title must be 80 characters or fewer.';
  if (!description) return 'Add a short description so buyers know what to expect.';
  if (description.length > 500) return 'Description must be 500 characters or fewer.';
  if (draft.priceAmount !== '' && (!Number.isFinite(Number(draft.priceAmount)) || Number(draft.priceAmount) < 0)) {
    return 'Price must be zero or a positive number.';
  }
  if (draft.priceCurrency === 'free' && Number(draft.priceAmount) > 0) return 'A free listing must have a zero price.';
  if (!LEAGUES_BY_GAME[draft.game]?.includes(draft.league)) return 'Choose a game and league for this listing.';
  if (draft.category === 'carries') {
    const target = draft.target === CUSTOM_TARGET
      ? String(draft.customTarget || '').trim()
      : String(draft.target || '').trim();
    if (!target) {
      if (draft.subtype === 'boss') return 'Choose a boss from the list, or pick “Other boss” and type its name.';
      if (draft.subtype === 'trial') return 'Choose the trial and points from the list, or pick “Other trial” and type it.';
      return 'Add the level range, map or challenge target.';
    }
    if (target.length > 80) return 'Target must be 80 characters or fewer.';
    if (['boss', 'trial'].includes(draft.subtype) && !['your_loot', 'carry_keeps', 'split'].includes(draft.lootRule)) {
      return 'Choose a loot rule for this carry.';
    }
    if (draft.spots === '' || !Number.isInteger(Number(draft.spots)) || Number(draft.spots) < 1 || Number(draft.spots) > 6) {
      return 'Choose between 1 and 6 open spots.';
    }
    if (draft.subtype === 'challenges' && draft.challengeCount !== '') {
      if (!Number.isInteger(Number(draft.challengeCount)) || Number(draft.challengeCount) < 1 || Number(draft.challengeCount) > 99) {
        return 'Challenge count must be between 1 and 99.';
      }
    }
  } else if (draft.category === 'crafting') {
    if (!String(draft.craft || '').trim()) return 'Describe the craft you are offering.';
  } else if (draft.category === 'bulk') {
    if (!Number.isFinite(Number(draft.quantity)) || Number(draft.quantity) <= 0) return 'Bulk quantity must be greater than zero.';
    if (!String(draft.unit || '').trim()) return 'Add the bulk unit (for example, Exalted Orbs).';
  }
  if (!String(draft.contactIgn || '').trim() && !String(draft.contactDiscord || '').trim()) {
    return 'Add an in-game name or Discord contact.';
  }
  return '';
}

function incomingReplyText() {
  const incoming = state.incoming;
  if (incoming.status === 'declined') {
    return `/w ${incoming.buyerCharacter} Nyxih #${incoming.code} declined — sorry, I can't take it right now`;
  }
  return `/w ${incoming.buyerCharacter} Nyxih #${incoming.code} accepted — invite coming`;
}

function incomingInviteText() {
  return `/invite ${state.incoming.buyerCharacter}`;
}

function requestWhisper(listing) {
  const seller = sellerFor(listing);
  return `/w ${seller.character} requests: ${listingSummary(listing)}`;
}

function outgoingWhisper() {
  const seller = sellerById(state.outgoing.sellerId);
  return `/w ${seller.character} requests: ${state.outgoing.summary}`;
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
  const totals = ratingTotals(seller);
  return `<button class="svc-rating-btn" type="button" data-action="seller-reviews" data-seller="${esc(seller.id)}" title="Reviews from completed Nyxih requests">
    ${icon('i-star')}<b>${totals.up}</b> / ${totals.down} · ${totals.completed} completed
  </button>`;
}

function renderListingCard(listing, { preview = false } = {}) {
  if (!listing) return '';
  const seller = sellerFor(listing);
  const presence = presenceState(seller.presence);
  const available = isListingAvailable(listing);
  const full = isListingFull(listing);
  const own = isOwnListing(listing);
  const group = CATEGORY_TREE[listing.category] || CATEGORY_TREE.carries;
  const chips = detailChips(listing);
  const incomingForThis = own && activeIncoming() && state.incoming.listingId === listing.id;
  const requestButton = preview
    ? ''
    : own
      ? `<button class="svc-btn svc-btn-sm" type="button" data-action="tab" data-tab="my">Manage listing</button>`
      : `<button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="request" data-listing="${esc(listing.id)}" ${available && !full ? '' : `disabled title="${full ? 'No open spots right now' : 'Seller is not available right now'}"`}>${icon('i-arrow')} ${full ? 'Full' : 'Request'}</button>`;
  return `<article class="svc-card svc-card-${group.accent} ${own ? 'svc-card-own' : ''} ${preview ? 'svc-card-preview' : ''}">
    <div class="svc-card-top">
      ${tagFor(listing)}
      ${preview ? '<span class="svc-own-flag">Preview</span>' : own ? '<span class="svc-own-flag">Your listing</span>' : ''}
      ${full ? '<span class="svc-full-flag">Full</span>' : ''}
      ${priceMarkup(listing.priceAmount, listing.priceCurrency, listing.game)}
    </div>
    <div class="svc-card-headline">
      <div class="svc-seller">
        ${avatarFor(seller)}
        <span class="svc-seller-copy">
          <span class="svc-seller-name"><span>${esc(seller.account)}</span>${seller.linked ? '<span class="services-linked-chip">Linked</span>' : ''}</span>
          <span class="svc-seller-meta">${esc(seller.character)} · L${esc(seller.level)} ${esc(seller.className)}</span>
        </span>
        <span class="svc-avail is-${presence}">${presenceDot(seller.presence)}${esc(presenceLabel(seller))}</span>
      </div>
      <h3 class="svc-title">${esc(listing.title)}</h3>
    </div>
    ${chips.length ? `<div class="svc-chips">${chips.map((chip) => `<span class="svc-chip">${chip.icon ? `<img class="svc-item-icon" src="${esc(chip.icon)}" alt="" draggable="false" />` : ''}<b>${esc(chip.key)}</b> ${esc(chip.value)}</span>`).join('')}</div>` : ''}
    <p class="svc-desc">${esc(listing.description)}</p>
    <div class="svc-card-foot">
      ${preview ? `<span class="svc-foot-meta">${icon('i-users')} ${esc(seller.account)}</span>` : ratingMarkup(seller)}
      <span class="svc-foot-meta">${icon('i-clock')} ${esc(listing.bumpedLabel || 'just now')} · ${esc(listing.expiresLabel || '48h left')}</span>
    </div>
    ${preview ? '' : `<div class="svc-card-actions">
      ${requestButton}
      ${own && incomingForThis ? `<button class="svc-btn svc-btn-sm svc-btn-ghost" type="button" data-action="open-incoming">Incoming · 1</button>` : ''}
      ${own ? '' : `<button class="svc-btn svc-btn-ghost svc-btn-sm svc-report-btn" type="button" data-action="report" data-listing="${esc(listing.id)}" title="Report this listing" aria-label="Report this listing">${icon('i-alert')}</button>`}
    </div>`}
  </article>`;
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
  const user = state.user;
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
      <span class="services-side-title">${icon('i-users')} Your presence</span>
      <div class="services-me-card">
        <div class="services-me-top">
          <span class="services-avatar" aria-hidden="true">${esc(initials(user.character))}</span>
          <div class="services-me-copy">
            <strong>${esc(user.account)}</strong>
            <span>${esc(user.character)} · L${esc(user.level)} ${esc(user.className)}</span>
          </div>
        </div>
        <span class="services-linked-chip">${icon('i-shield')} Linked via Nyxih login</span>
        ${user.autoPresence?.mode === 'afk' ? `<span class="services-auto-chip">${icon('i-clock')} Auto: AFK from game</span>` : ''}
        <div class="services-presence-options" role="group" aria-label="Preview presence">
          ${['available', 'afk', 'offline'].map((presence) => `<button class="services-presence-opt ${user.presence === presence ? 'is-active' : ''}" type="button" data-action="set-presence" data-presence="${presence}">
            ${presenceDot(presence)} ${presence === 'available' ? 'Available' : presence === 'afk' ? 'AFK' : 'Offline'}
          </button>`).join('')}
        </div>
        <p class="services-side-note">Preview identity — linked locally. AFK/return auto-syncs from Client.txt.</p>
        <div class="services-log-row">
          <span class="services-log-dot ${state.logStatus.watching ? 'is-on' : ''}"></span>
          <span>${state.logStatus.watching ? 'Client.txt connected' : 'Client.txt not connected'}</span>
        </div>
        <div class="services-auto-btns" aria-label="Preview Client.txt events">
          <button type="button" data-action="demo-afk" title="Preview: simulate Client.txt AFK mode ON">${icon('i-clock')} AFK</button>
          <button type="button" data-action="demo-return" title="Preview: simulate Client.txt AFK mode OFF">${icon('i-check')} Return</button>
        </div>
      </div>
    </div>

    <div class="services-side-safety">
      ${icon('i-shield')}
      <div><strong>Stay safe</strong>Listing board only — no payments, escrow or account access. Never share your login, and keep trades in game.</div>
    </div>
  </aside>`;
}

function renderTopbar() {
  const incomingCount = activeIncoming() ? 1 : 0;
  const tab = (key, label, badge = '') => `<button class="services-tab ${state.tab === key ? 'is-active' : ''}" type="button" data-action="tab" data-tab="${key}">${esc(label)}${badge}</button>`;
  const userPresence = presenceState(state.user.presence);
  const userPresenceLabel = userPresence === 'available'
    ? 'Available'
    : userPresence === 'afk'
      ? (state.user.autoPresence?.mode === 'afk' ? 'AFK · auto' : 'AFK')
      : 'Offline';
  return `<header class="services-top">
    <div class="services-brand">
      <span class="services-brand-mark"><img src="./assets/nyxih-logo.png" alt="" draggable="false" decoding="sync" /></span>
      <span class="services-brand-copy"><strong>Services</strong><span>Nyxih listing board</span></span>
    </div>
    <nav class="services-tabs" aria-label="Services sections">
      ${tab('board', 'Board')}
      ${tab('post', 'Post a service')}
      ${tab('requests', 'Requests', incomingCount ? `<span class="services-tab-badge">${incomingCount}</span>` : '')}
      ${tab('my', 'My listings')}
    </nav>
    <div class="services-top-right">
      <span class="services-preview-pill">${icon('i-info')} Preview</span>
      <span class="services-top-chip">${esc(state.gameFilter === 'all' ? 'PoE 1 & 2' : leagueName(state.gameFilter, LEAGUES_BY_GAME[state.gameFilter]?.[0]))}</span>
      <button class="services-presence-pill" type="button" data-action="tab" data-tab="my" title="Your preview presence and listings">${presenceDot(userPresence)} ${esc(userPresenceLabel)} · ${esc(state.user.account)}</button>
      <button class="services-icon-btn" type="button" data-action="open-incoming" title="Incoming request">${icon('i-inbox')}${incomingCount ? '<span class="services-incoming-count">1</span>' : ''}</button>
      <button class="services-icon-btn" type="button" data-action="help" title="How Services works">${icon('i-info')}</button>
      <button class="services-close" type="button" data-action="close-window" title="Close Services" aria-label="Close Services">×</button>
    </div>
  </header>
  <div class="services-preview-strip">
    ${icon('i-info')} <strong>Preview mode</strong> — sample sellers, listings and requests. The live board is not connected yet; nothing here is sent to the game, other players or a server.
  </div>`;
}

/* ---------- board ---------- */

function renderBoard() {
  const listings = filteredListings();
  const count = listings.length;
  const activeCategory = state.category !== 'all' && CATEGORY_TREE[state.category] ? CATEGORY_TREE[state.category].label : '';
  return `<div class="services-page-head">
    <div>
      <span class="services-eyebrow">${state.availableOnly ? 'Available now' : 'Services board'}${activeCategory ? ` · ${esc(activeCategory)}` : ''}</span>
      <h1 class="services-title">${esc(boardHeading())}</h1>
      <p class="services-sub">${esc(boardSubheading())}</p>
    </div>
    <div class="services-page-actions">
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="refresh">${icon('i-refresh')} Refresh</button>
      <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="tab" data-tab="post">${icon('i-plus')} Post a service</button>
    </div>
  </div>
  <div class="services-toolbar">
    <label class="services-search">${icon('i-search')}<input id="services-search" type="search" placeholder="Search service, seller or target…" value="${esc(state.search)}" autocomplete="off" /></label>
    <select class="services-select" id="services-game-filter" aria-label="Game and league">
      <option value="poe2" ${state.gameFilter === 'poe2' ? 'selected' : ''}>PoE 2 · Conquerors of Wraeclast</option>
      <option value="poe1" ${state.gameFilter === 'poe1' ? 'selected' : ''}>PoE 1 · Standard</option>
      <option value="all" ${state.gameFilter === 'all' ? 'selected' : ''}>All games</option>
    </select>
    <label class="services-toggle"><input id="services-available-only" type="checkbox" ${state.availableOnly ? 'checked' : ''} /> Available now only</label>
    <span class="services-count">${count} listing${count === 1 ? '' : 's'} · refreshed ${esc(state.refreshedLabel)}</span>
  </div>
  ${
    listings.length
      ? `<div class="services-grid">${listings.map((listing) => renderListingCard(listing)).join('')}</div>`
      : `<div class="services-empty">
          ${icon('i-search')}
          <strong>No available sellers match that menu</strong>
          <span>Try another category, turn off “Available now only”, or check a different game. You can also post your own service.</span>
          <div class="services-empty-actions">
            <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="clear-board-filters">Clear filters</button>
            <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="tab" data-tab="post">${icon('i-plus')} Post a service</button>
          </div>
        </div>`
  }`;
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
    return postField(
      draft.subtype === 'challenges' ? 'Challenge / target' : draft.subtype === 'leveling' ? 'Level range or content' : 'Map / waystone target',
      postInput('target', draft.subtype === 'leveling' ? 'Act 1–3 campaign (group play)' : draft.subtype === 'map' ? 'T15–T16 waystones' : 'e.g. 38/40 challenges — details in notes', draft.target, { extra: 'maxlength="80"' }),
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
      ${postInput('unit', 'e.g. Exalted Orbs', draft.unit, { extra: 'maxlength="40"' })}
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
  const leagueOptions = (LEAGUES_BY_GAME[draft.game] || ['Standard']).map((league) => [league, league]);
  const currencyOptions = currencyList(draft.game).map((entry) => [entry.code, entry.label]);
  const selectedCurrency = currencyEntry(draft.priceCurrency, draft.game);
  const currencyControl = `<div class="svc-currency-control">${postSelect('priceCurrency', currencyOptions, draft.priceCurrency)}${selectedCurrency?.icon ? `<img class="svc-coin svc-currency-preview" src="${esc(selectedCurrency.icon)}" alt="" draggable="false" />` : ''}</div>`;
  const regionOptions = REGIONS.map(([key, label]) => [key, `${key} — ${label}`]);
  return `<div class="services-page-head">
    <div>
      <span class="services-eyebrow">Post a service</span>
      <h1 class="services-title">Create a listing</h1>
      <p class="services-sub">Pick a service type, add the details a buyer needs, and publish. The preview shows exactly how your card will look on the board.</p>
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

      <section class="svc-form-card">
        <h2 class="svc-form-title">${icon('i-star')} Listing</h2>
        ${postField('Title', postInput('title', 'e.g. The Arbiter of Divinity — loot yours', draft.title, { extra: 'maxlength="80"' }), 'required · max 80', true)}
        ${postField('Description', postTextarea('description', 'What do you run, what should the buyer bring, and how does the party/trade work?', draft.description, 'maxlength="500"'), 'required · max 500', true)}
      </section>

      <section class="svc-form-card">
        <h2 class="svc-form-title">${icon(group.icon)} ${esc(group.label)} details</h2>
        ${draft.category === 'carries' ? `
          ${targetFieldMarkup(draft)}
          <div class="svc-form-grid">
            ${['boss', 'trial'].includes(draft.subtype) ? postField('Loot rule', postSelect('lootRule', [['your_loot', 'Your loot'], ['carry_keeps', 'Carry keeps loot'], ['split', 'Split loot']], draft.lootRule)) : ''}
            ${postField('Open spots', postInput('spots', '1–6', draft.spots, { type: 'number', extra: 'min="1" max="6"' }), 'required · auto on join/leave')}
            ${draft.subtype === 'challenges' ? postField('Challenge count', postInput('challengeCount', '1–99', draft.challengeCount, { type: 'number', extra: 'min="1" max="99"' }), 'optional') : ''}
          </div>` : ''}
        ${draft.category === 'crafting' ? `
          ${postField('Craft', postInput('craft', 'e.g. Essence + prefix craft for +2 skill amulet', draft.craft, { extra: 'maxlength="80"' }), 'required', true)}
          <div class="svc-form-grid">
            ${postField('Collateral', postSelect('collateral', Object.entries(COLLATERAL), draft.collateral))}
            ${postField('Materials', postSelect('materials', Object.entries(MATERIALS), draft.materials))}
            ${postField('Item', postInput('item', 'e.g. Crimson Amulet (ilvl 82)', draft.item, { extra: 'maxlength="80"' }), 'optional', true)}
          </div>` : ''}
        ${draft.category === 'bulk' ? `
          <div class="svc-form-grid three">
            ${postField('Bulk type', postSelect('bulkType', bulkTypeOptions(draft.game), draft.bulkType))}
            ${postField('Quantity', postInput('quantity', 'e.g. 1000', draft.quantity, { type: 'number', extra: 'min="1"' }), 'required')}
            ${postField('Minimum per trade', postInput('minQuantity', 'e.g. 100', draft.minQuantity, { type: 'number', extra: 'min="1"' }), 'optional')}
          </div>
          <div class="svc-field svc-field-wide">
            <span class="svc-field-label">Bulk item <em>required · icon picker · searchable</em></span>
            ${renderBulkItemPicker(draft)}
          </div>
          ${postField('Preview / notes', postTextarea('preview', 'Optional plain-text notes (no links, no full item dumps)', draft.preview, 'maxlength="1000"'), 'optional', true)}` : ''}
      </section>

      <section class="svc-form-card">
        <h2 class="svc-form-title">${icon('i-bulk')} Game, price &amp; contact</h2>
        <div class="svc-form-grid three">
          ${postField('Game', postSelect('game', gameOptions, draft.game))}
          ${postField('League', postSelect('league', leagueOptions, draft.league))}
          ${postField('Region', postSelect('region', regionOptions, draft.region))}
        </div>
        <div class="svc-form-grid three">
          ${postField('Price', postInput('priceAmount', '0 = free', draft.priceAmount, { type: 'number', extra: 'min="0" step="0.01"' }), 'optional')}
          ${postField('Currency', currencyControl)}
          ${postField('In-game name', postInput('contactIgn', 'Character / IGN', draft.contactIgn, { extra: 'maxlength="60"' }), 'IGN')}
        </div>
        <div class="svc-form-grid">
          ${postField('Discord (optional)', postInput('contactDiscord', 'name or handle, no invite links', draft.contactDiscord, { extra: 'maxlength="60"' }), 'no links', true)}
        </div>
        <div class="svc-form-note ${draft.category === 'crafting' || draft.subtype === 'leveling' ? 'is-warn' : ''}">${icon('i-shield')}<div>${safety}</div></div>
        ${state.postError ? `<div class="svc-form-error" role="alert">${esc(state.postError)}</div>` : ''}
        <div class="svc-form-actions">
          <button class="svc-btn svc-btn-primary" type="button" data-action="publish-listing">${icon('i-plus')} Publish listing (preview)</button>
          <button class="svc-btn svc-btn-ghost" type="button" data-action="reset-post">Reset</button>
        </div>
      </section>
    </form>
    <aside class="svc-preview-pane">
      <div class="svc-preview-label"><span>Live card preview</span><em>demo</em></div>
      ${renderListingCard(preview, { preview: true })}
      <div class="svc-form-note">${icon('i-info')}<div>This is how buyers will see the listing once the live board is connected. Publishing here only adds it to the local preview board.</div></div>
    </aside>
  </div>`;
}

/* ---------- requests ---------- */

function incomingPartyMarkup() {
  const incoming = state.incoming;
  const listing = currentListingForIncoming();
  if (!listing || !['accepted', 'invited'].includes(incoming.status)) return '';
  const joined = isBuyerInParty(listing, incoming.buyerCharacter);
  const open = Number(listing.details?.spots ?? 0);
  return `<div class="svc-party-sync ${joined ? 'is-joined' : ''}">
    <span class="svc-party-sync-icon">${icon('i-users')}</span>
    <span class="svc-party-sync-copy">
      <strong>Party sync — ${joined ? 'buyer joined' : 'waiting for buyer'}</strong>
      <span>${joined
        ? `${esc(incoming.buyerCharacter)} is in your area. 1 open spot is held automatically · ${open} open left.`
        : `${esc(incoming.buyerCharacter)} is ${incoming.status === 'pending' || incoming.status === 'seen' ? 'not accepted yet' : 'accepted / invited'}. When they join your area, the Client.txt join line lowers open spots automatically.`}</span>
    </span>
    <span class="svc-party-sync-actions">
      <button class="svc-btn svc-btn-sm" type="button" data-action="demo-party-join" ${joined ? 'disabled' : ''} title="Preview: simulate the Client.txt area-join line">Preview join</button>
      <button class="svc-btn svc-btn-sm" type="button" data-action="demo-party-leave" ${joined ? '' : 'disabled'} title="Preview: simulate the Client.txt area-leave line">Preview leave</button>
    </span>
  </div>`;
}

function renderIncomingCard({ popup = false } = {}) {
  const incoming = state.incoming;
  const listing = currentListingForIncoming();
  const active = activeIncoming();
  const status = incoming.status;
  const buyerSeller = {
    id: 'buyer',
    account: incoming.buyerAccount,
    character: incoming.buyerCharacter,
    className: incoming.buyerClass,
    level: incoming.buyerLevel,
    linked: true
  };
  const inviteDisabled = status !== 'accepted';
  const inviteLabel = status === 'invited' ? `${icon('i-check')} Invited` : `${icon('i-users')} Invite`;
  const acceptDisabled = status !== 'pending' && status !== 'seen';
  return `<article class="svc-req-card ${active ? 'is-live' : ''}">
    <div class="svc-req-head">
      <div>
        <span class="svc-req-kicker">${icon('i-inbox')} Incoming request</span>
        <h3 class="svc-req-title">${esc(listing?.title || 'Your listing')}</h3>
      </div>
      <span class="svc-code">${esc(incoming.code)}</span>
    </div>
    <div class="svc-req-party">
      ${avatarFor(buyerSeller)}
      <span class="svc-req-party-copy">
        <strong>${esc(incoming.buyerAccount)}</strong>
        <span>${esc(incoming.buyerCharacter)} · L${esc(incoming.buyerLevel)} ${esc(incoming.buyerClass)} · ${esc(incoming.createdAtLabel)}</span>
      </span>
      ${priceMarkup(incoming.priceAmount, incoming.priceCurrency, listing?.game || incoming.game)}
    </div>
    <p class="svc-req-summary">${esc(incoming.summary)}</p>
    <div class="svc-req-actions" style="justify-content:space-between">
      <span class="svc-status svc-status-${esc(status)}">${esc(INCOMING_STATUS_LABEL[status] || status)}</span>
      ${incoming.sellerDone ? '<span class="svc-status svc-status-accepted">Marked done — awaiting buyer</span>' : ''}
    </div>
    ${incomingPartyMarkup()}
    ${incoming.message ? `<div class="svc-whisper">${icon('i-copy')}<span><b>@From ${esc(incoming.buyerCharacter)}:</b> ${esc(incoming.message)}</span></div>` : ''}
    <div class="svc-req-actions">
      <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="accept" ${acceptDisabled ? 'disabled' : ''}>${icon('i-check')} ${acceptDisabled ? 'Accepted' : 'Accept'}</button>
      <button class="svc-btn svc-btn-sm" type="button" data-action="invite" ${inviteDisabled ? 'disabled' : ''} title="${inviteDisabled ? 'Accept the request first — one game action per click' : 'Send /invite'}">${inviteLabel}</button>
      <button class="svc-btn svc-btn-danger svc-btn-sm" type="button" data-action="decline" ${status === 'pending' || status === 'seen' ? '' : 'disabled'}>${icon('i-close')} Decline</button>
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="copy-reply">${icon('i-copy')} Copy reply</button>
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="copy-invite" ${status === 'accepted' || status === 'invited' ? '' : 'disabled'}>${icon('i-copy')} Copy /invite</button>
      ${status === 'accepted' || status === 'invited' ? `<button class="svc-btn svc-btn-sm" type="button" data-action="mark-done" ${incoming.sellerDone ? 'disabled' : ''}>${incoming.sellerDone ? 'Done — waiting' : 'Mark done'}</button>` : ''}
      ${popup ? '' : `<button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="open-incoming">Open popup</button>`}
    </div>
    <p class="svc-req-note"><strong>One action per click.</strong> Accept queues one reply whisper; Invite is a separate <code>/invite ${esc(incoming.buyerCharacter)}</code> click. When the buyer joins or leaves your area, Client.txt updates open spots automatically (Preview join/leave above simulates those lines). Copy is always available; nothing is sent automatically.</p>
  </article>`;
}

function renderIncomingDeclined() {
  return `<article class="svc-req-card">
    <div class="svc-req-head">
      <div>
        <span class="svc-req-kicker">${icon('i-inbox')} Incoming request</span>
        <h3 class="svc-req-title">No active incoming requests</h3>
      </div>
      <span class="svc-code">${esc(state.incoming.code)}</span>
    </div>
    <p class="svc-req-summary">The sample request was declined. Declining sends no game input.</p>
    <div class="svc-req-actions">
      <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="new-incoming">${icon('i-inbox')} Simulate new incoming request</button>
    </div>
  </article>`;
}

function renderOutgoingCard() {
  const outgoing = state.outgoing;
  const seller = sellerById(outgoing.sellerId);
  const currentIndex = REQUEST_STEPS.indexOf(outgoing.status);
  const stepDone = (index) => currentIndex >= index && currentIndex !== -1;
  const canConfirm = outgoing.status === 'accepted' || outgoing.status === 'invited';
  const canCancel = outgoing.status === 'pending' || outgoing.status === 'seen';
  return `<article class="svc-req-card ${outgoing.status === 'completed' ? 'is-live' : ''}">
    <div class="svc-req-head">
      <div>
        <span class="svc-req-kicker">${icon('i-arrow')} Your request</span>
        <h3 class="svc-req-title">${esc(seller.account)}</h3>
      </div>
      <span class="svc-code">${esc(outgoing.code)}</span>
    </div>
    <div class="svc-req-party">
      ${avatarFor(seller)}
      <span class="svc-req-party-copy">
        <strong>${esc(seller.account)}</strong>
        <span>${esc(seller.character)} · L${esc(seller.level)} ${esc(seller.className)} · ${esc(outgoing.createdAtLabel)}</span>
      </span>
      ${priceMarkup(outgoing.priceAmount, outgoing.priceCurrency, bulkGameForOutgoing())}
    </div>
    <p class="svc-req-summary">${esc(outgoing.summary)}</p>
    <div class="svc-req-actions" style="justify-content:space-between">
      <span class="svc-status svc-status-${esc(outgoing.status)}">${esc(OUTGOING_STATUS_LABEL[outgoing.status] || outgoing.status)}</span>
    </div>
    <div class="svc-status-track" aria-label="Request progress">
      ${REQUEST_STEPS.map((step, index) => `<span class="svc-status-step ${stepDone(index) ? 'is-done' : ''} ${outgoing.status === step ? 'is-current' : ''}">${step === 'pending' ? 'Request' : step === 'seen' ? 'Seen' : step === 'accepted' ? 'Accepted' : step === 'invited' ? 'Invited' : 'Completed'}</span>`).join('')}
    </div>
    ${outgoing.status === 'completed' ? `<div class="svc-whisper">${icon('i-check')}<span>Service confirmed by you. This is the only step that unlocks a review for ${esc(seller.account)}.</span></div>` : ''}
    <div class="svc-req-actions">
      ${canConfirm ? `<button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="buyer-complete">${icon('i-check')} I got the service</button>` : ''}
      ${canCancel ? `<button class="svc-btn svc-btn-danger svc-btn-sm" type="button" data-action="cancel-outgoing">${icon('i-close')} Cancel request</button>` : ''}
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="copy-request">${icon('i-copy')} Copy request</button>
      ${outgoing.status === 'completed' || outgoing.status === 'cancelled' ? `<button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="tab" data-tab="board">Find more services</button>` : ''}
    </div>
    <p class="svc-req-note"><strong>Buyer-confirmed completion.</strong> Click “I got the service” only after you actually received it. Unconfirmed requests expire automatically; reviews are tied to this completed request.</p>
  </article>`;
}

function renderReviewPrompt() {
  if (state.outgoing.status !== 'completed') return '';
  const review = state.review;
  const seller = sellerById(state.outgoing.sellerId);
  if (review.submitted) {
    return `<div class="svc-review">
      <span class="svc-req-kicker">${icon('i-star')} Review posted</span>
      <h3 class="svc-review-title">Thanks — your review is live on ${esc(seller.account)}'s profile.</h3>
      <div class="svc-review-done">${icon('i-thumb-up')} ${review.value > 0 ? 'Good' : 'Bad'}${review.body ? ` — “${esc(review.body)}”` : ' — no written review'}</div>
      <p>Reviews are tied to completed request ${esc(state.outgoing.code)}. You can edit or delete it within 24 hours once the live backend is connected.</p>
    </div>`;
  }
  if (review.skipped) {
    return `<div class="svc-review">
      <span class="svc-req-kicker">${icon('i-star')} Review skipped</span>
      <h3 class="svc-review-title">No problem — we won't ask again for this request.</h3>
      <p>You can still leave a review later from completed requests. Reports and reviews are self-reported signals, not proof of service.</p>
    </div>`;
  }
  return `<div class="svc-review">
    <span class="svc-req-kicker">${icon('i-star')} Review request</span>
    <h3 class="svc-review-title">How was your service with ${esc(seller.account)}?</h3>
    <p>Only buyers with a completed request can review. This prompt appears after you confirm the service; Skip is remembered and never nags.</p>
    <div class="svc-thumbs">
      <button class="svc-thumb ${review.value === 1 ? 'is-selected' : ''}" type="button" data-action="review-up">${icon('i-thumb-up')} Good</button>
      <button class="svc-thumb ${review.value === -1 ? 'is-selected' : ''}" type="button" data-action="review-down">${icon('i-thumb-down')} Bad</button>
    </div>
    <textarea class="svc-textarea" id="review-body" maxlength="200" data-review-field="body" placeholder="Optional short review (max 200 characters, no links)">${esc(review.body)}</textarea>
    <div class="svc-review-actions">
      <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="review-submit">${icon('i-check')} Post review</button>
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="review-skip">Skip</button>
      <span class="svc-foot-meta">One review per completed request</span>
    </div>
  </div>`;
}

function renderRequests() {
  return `<div class="services-page-head">
    <div>
      <span class="services-eyebrow">Requests</span>
      <h1 class="services-title">Request desk</h1>
      <p class="services-sub">Seller side: accept, invite and mark done as separate clicks; open spots follow the buyer joining/leaving your area. Buyer side: confirm you got the service, then leave a short review.</p>
    </div>
    <div class="services-page-actions">
      <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="new-incoming">${icon('i-inbox')} New sample request</button>
      <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="open-incoming">${icon('i-inbox')} Open incoming popup</button>
    </div>
  </div>
  <div class="services-req-grid">
    <section>
      <div class="svc-form-title" style="margin-bottom:7px">${icon('i-inbox')} Incoming — you as seller</div>
      ${activeIncoming() ? renderIncomingCard() : renderIncomingDeclined()}
    </section>
    <section>
      <div class="svc-form-title" style="margin-bottom:7px">${icon('i-arrow')} Outgoing — you as buyer</div>
      ${renderOutgoingCard()}
      ${renderReviewPrompt()}
    </section>
  </div>
  <div class="svc-form-note" style="margin-top:12px">
    ${icon('i-shield')}
    <div><strong>One click, one game action.</strong> Accept queues one reply whisper; Invite sends one <code>/invite</code>; Mark done, completion and reviews are server state changes with no game input. Open spots follow Client.txt area join/leave lines and the seller can edit them at any time. Nyxih never auto-accepts, auto-invites or retries. Copy is always available as a fallback.</div>
  </div>`;
}

/* ---------- my listings ---------- */

function renderMyListings() {
  const own = state.listings.filter(isOwnListing);
  const user = state.user;
  const totals = ratingTotals(user);
  return `<div class="services-page-head">
    <div>
      <span class="services-eyebrow">My listings</span>
      <h1 class="services-title">Your services</h1>
      <p class="services-sub">Manage the listings tied to your preview identity. Presence changes on the left affect whether your open listings show under “Available now”.</p>
    </div>
    <div class="services-page-actions">
      <button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="tab" data-tab="post">${icon('i-plus')} Post a service</button>
    </div>
  </div>
  <div class="services-my-grid">
    <section class="svc-my-list">
      ${
        own.length
          ? own.map((listing) => {
              const incomingForThis = activeIncoming() && state.incoming.listingId === listing.id;
              const members = partyMembersFor(listing);
              const spotsText = listing.category === 'carries'
                ? ` · ${Number(listing.details?.spots ?? 0)} open spot${Number(listing.details?.spots ?? 0) === 1 ? '' : 's'}${members.length ? ` · ${members.length} in party` : ''}`
                : '';
              return `<article class="svc-my-row">
                <span class="svc-tag svc-tag-${(CATEGORY_TREE[listing.category] || CATEGORY_TREE.carries).accent}">${icon((CATEGORY_TREE[listing.category] || CATEGORY_TREE.carries).icon)}${esc((CATEGORY_TREE[listing.category] || CATEGORY_TREE.carries).subtypes[listing.subtype] || listing.subtype)}</span>
                <span class="svc-my-row-main">
                  <strong>${esc(listing.title)}</strong>
                  <span>${esc(priceText(listing.priceAmount, listing.priceCurrency, listing.game))} · ${listing.status === 'open' ? 'Open' : 'Paused'}${spotsText} · ${esc(listing.expiresLabel || '48h left')} · bumped ${esc(listing.bumpedLabel || 'just now')}</span>
                </span>
                <span class="svc-my-row-side">
                  ${incomingForThis ? `<span class="svc-status svc-status-pending">1 request</span>` : ''}
                  ${listing.category === 'carries' ? `<button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="edit-spots" data-listing="${esc(listing.id)}">Edit spots</button>` : ''}
                  <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="bump-listing" data-listing="${esc(listing.id)}">Bump</button>
                  <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="pause-listing" data-listing="${esc(listing.id)}">${listing.status === 'open' ? 'Pause' : 'Resume'}</button>
                  ${incomingForThis ? `<button class="svc-btn svc-btn-sm" type="button" data-action="open-incoming">Incoming</button>` : ''}
                </span>
              </article>`;
            }).join('')
          : `<div class="services-empty">${icon('i-services')}<strong>No listings yet</strong><span>Post a carry, crafting service or bulk exchange to see how it looks on the board.</span><div class="services-empty-actions"><button class="svc-btn svc-btn-primary svc-btn-sm" type="button" data-action="tab" data-tab="post">${icon('i-plus')} Post a service</button></div></div>`
      }
      <div class="svc-form-note" style="margin-top:2px">${icon('i-info')}<div><strong>Listing limits (live backend):</strong> up to 5 active listings, 48 h expiry, one bump per hour. This preview keeps everything in memory and resets when the window restarts.</div></div>
    </section>
    <aside class="svc-me-panel">
      <div class="services-me-top">
        <span class="services-avatar" aria-hidden="true">${esc(initials(user.character))}</span>
        <span class="services-me-copy">
          <strong>${esc(user.account)}</strong>
          <span>${esc(user.character)} · L${esc(user.level)} ${esc(user.className)} · ${esc(user.region)}</span>
        </span>
      </div>
      <span class="services-linked-chip">${icon('i-shield')} Linked via Nyxih login</span>
      <div class="svc-me-stats">
        <div class="svc-me-stat"><b>${totals.up}</b><span>Good</span></div>
        <div class="svc-me-stat"><b>${totals.down}</b><span>Bad</span></div>
        <div class="svc-me-stat"><b>${totals.completed}</b><span>completed</span></div>
      </div>
      <div class="svc-me-panel-actions">
        <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="open-reviews" data-seller="${DEMO_USER_ID}">${icon('i-star')} Reviews</button>
        <button class="svc-btn svc-btn-ghost svc-btn-sm" type="button" data-action="help">${icon('i-info')} How it works</button>
      </div>
      <p class="services-side-note">Identity is linked locally through your trade session, not verified by GGG OAuth. The live backend will store only a hash of the service token.</p>
    </aside>
  </div>`;
}

/* ---------- modals ---------- */

function renderIncomingModal() {
  const incoming = state.incoming;
  const listing = currentListingForIncoming();
  const active = activeIncoming();
  const status = incoming.status;
  const buyer = {
    id: 'buyer',
    account: incoming.buyerAccount,
    character: incoming.buyerCharacter,
    className: incoming.buyerClass,
    level: incoming.buyerLevel
  };
  if (!active && status !== 'declined') return '';
  return `<div class="svc-modal-backdrop" data-modal-backdrop="1">
    <div class="svc-modal svc-modal-incoming" role="dialog" aria-modal="true" aria-label="Incoming request">
      <div class="svc-modal-head">
        <div>
          <span class="svc-modal-kicker">${icon('i-inbox')} Incoming request</span>
          <h2 class="svc-modal-title">${esc(buyer.account)} wants to book your service</h2>
          <p class="svc-modal-sub">${esc(listing?.title || 'Your listing')} · ${esc(incoming.createdAtLabel)}</p>
        </div>
        <button class="svc-modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="svc-modal-body">
        <div class="svc-req-party">
          ${avatarFor(buyer)}
          <span class="svc-req-party-copy"><strong>${esc(buyer.account)}</strong><span>${esc(buyer.character)} · L${esc(buyer.level)} ${esc(buyer.className)}</span></span>
          ${priceMarkup(incoming.priceAmount, incoming.priceCurrency, listing?.game || incoming.game)}
        </div>
        <div class="svc-req-actions" style="justify-content:space-between">
          <span class="svc-status svc-status-${esc(status)}">${esc(INCOMING_STATUS_LABEL[status] || status)}</span>
          <span class="svc-code">${esc(incoming.code)}</span>
        </div>
        ${incomingPartyMarkup()}
        ${incoming.message ? `<div class="svc-whisper">${icon('i-copy')}<span><b>@From ${esc(incoming.buyerCharacter)}:</b> ${esc(incoming.message)}</span></div>` : ''}
        <div class="svc-modal-info">${icon('i-shield')}<div><strong>One action per click.</strong> Accept sends one reply whisper; Invite sends one <code>/invite ${esc(incoming.buyerCharacter)}</code>; Decline sends no game input. When the buyer joins or leaves your area, Client.txt updates open spots automatically. Nothing is sent automatically; preview mode sends nothing at all.</div></div>
        <div class="svc-whisper">${icon('i-copy')}<span><b>Reply:</b> ${esc(incomingReplyText())}</span></div>
        <div class="svc-whisper">${icon('i-copy')}<span><b>Invite:</b> ${esc(incomingInviteText())}</span></div>
      </div>
      <div class="svc-modal-actions">
        <button class="svc-btn svc-btn-primary" type="button" data-action="accept" ${status === 'pending' || status === 'seen' ? '' : 'disabled'}>${icon('i-check')} ${status === 'pending' || status === 'seen' ? 'Accept' : 'Accepted'}</button>
        <button class="svc-btn" type="button" data-action="invite" ${status === 'accepted' ? '' : 'disabled'} title="${status === 'accepted' ? 'Send /invite (one game action)' : status === 'invited' ? 'Already invited' : 'Accept first — one game action per click'}">${icon('i-users')} ${status === 'invited' ? 'Invited' : 'Invite'}</button>
        <button class="svc-btn svc-btn-danger" type="button" data-action="decline" ${status === 'pending' || status === 'seen' ? '' : 'disabled'}>${icon('i-close')} Decline</button>
        <button class="svc-btn svc-btn-ghost" type="button" data-action="copy-reply">${icon('i-copy')} Copy reply</button>
        <button class="svc-btn svc-btn-ghost" type="button" data-action="copy-invite" ${status === 'accepted' || status === 'invited' ? '' : 'disabled'}>${icon('i-copy')} Copy /invite</button>
        ${status === 'accepted' || status === 'invited' ? `<button class="svc-btn" type="button" data-action="mark-done" ${incoming.sellerDone ? 'disabled' : ''}>${incoming.sellerDone ? 'Done — awaiting buyer' : 'Mark done'}</button>` : ''}
        <button class="svc-btn svc-btn-ghost" type="button" data-action="close-modal">Dismiss</button>
      </div>
    </div>
  </div>`;
}

function renderRequestModal() {
  if (!state.modal || state.modal.type !== 'request') return '';
  const listing = listingById(state.modal.listingId);
  if (!listing) return '';
  const seller = sellerFor(listing);
  const whisper = requestWhisper(listing);
  const requestable = isListingRequestable(listing);
  return `<div class="svc-modal-backdrop" data-modal-backdrop="1">
    <div class="svc-modal" role="dialog" aria-modal="true" aria-label="Send request">
      <div class="svc-modal-head">
        <div>
          <span class="svc-modal-kicker">${icon('i-arrow')} Send request</span>
          <h2 class="svc-modal-title">${esc(listing.title)}</h2>
          <p class="svc-modal-sub">${esc(seller.account)} · ${esc(seller.character)} · ${esc(priceText(listing.priceAmount, listing.priceCurrency, listing.game))}</p>
        </div>
        <button class="svc-modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="svc-modal-body">
        <div class="svc-req-party">
          ${avatarFor(seller)}
          <span class="svc-req-party-copy"><strong>${esc(seller.account)}</strong><span>${esc(seller.character)} · L${esc(seller.level)} ${esc(seller.className)} · ${esc(presenceLabel(seller))}</span></span>
          ${priceMarkup(listing.priceAmount, listing.priceCurrency, listing.game)}
        </div>
        <div class="svc-whisper">${icon('i-copy')}<span><b>Whisper:</b> ${esc(whisper)}</span></div>
        <div class="svc-modal-info">${icon('i-shield')}<div><strong>One click, one request.</strong> Sending prepares exactly one game whisper in the form <code>/w ${esc(seller.character)} requests: …</code>. No retries and no auto-invite. If direct send is unavailable, Copy is the fallback. Preview mode sends nothing.</div></div>
        ${!requestable ? `<div class="svc-form-note is-warn">${icon('i-alert')}<div>${isListingFull(listing) ? 'This listing has no open spots right now.' : `This seller is ${esc(presenceLabel(seller))}. The live board only accepts requests to available sellers.`}</div></div>` : ''}
      </div>
      <div class="svc-modal-actions">
        <button class="svc-btn svc-btn-primary" type="button" data-action="send-request" ${requestable ? '' : 'disabled'}>${icon('i-arrow')} Send request</button>
        <button class="svc-btn" type="button" data-action="copy-request-whisper">${icon('i-copy')} Copy whisper</button>
        <button class="svc-btn svc-btn-ghost" type="button" data-action="close-modal">Cancel</button>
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
          <li>${icon('i-inbox')}<span><strong>Requests:</strong> clicking Request sends one whisper — <code>/w Name requests: …</code>. The seller sees an incoming request and can Accept, Invite or Decline — each its own click, never combined and never automatic.</span></li>
          <li>${icon('i-users')}<span><strong>Open spots:</strong> the advertiser sets them and can edit them at any time. When an accepted buyer joins or leaves your area, Client.txt updates the open spots automatically.</span></li>
          <li>${icon('i-check')}<span><strong>Completion:</strong> the buyer confirms “I got the service”; only that unlocks a review. Unconfirmed requests auto-close after about a day.</span></li>
          <li>${icon('i-star')}<span><strong>Reviews:</strong> one Good or Bad vote plus optional short text per completed request; no open voting or star ratings. Self-reported signal, not proof.</span></li>
          <li>${icon('i-shield')}<span><strong>Safety:</strong> listing board only — no payments, escrow, account access or automation. Leveling is group play only; crafting is in-game trades with collateral.</span></li>
        </ul>
        <div class="svc-modal-info">${icon('i-info')}<div><strong>Preview mode:</strong> this window uses sample sellers and requests so the menu and flows can be reviewed. The Cloudflare backend is built locally and will be connected in the next step; no account, server or game data is touched here.</div></div>
      </div>
      <div class="svc-modal-actions">
        <button class="svc-btn svc-btn-primary" type="button" data-action="close-modal">Got it</button>
      </div>
    </div>
  </div>`;
}

function renderReportModal() {
  if (!state.modal || state.modal.type !== 'report') return '';
  const listing = listingById(state.report.listingId || state.modal.listingId);
  if (!listing) return '';
  return `<div class="svc-modal-backdrop" data-modal-backdrop="1">
    <div class="svc-modal" role="dialog" aria-modal="true" aria-label="Report listing">
      <div class="svc-modal-head">
        <div>
          <span class="svc-modal-kicker">${icon('i-alert')} Report listing</span>
          <h2 class="svc-modal-title">${esc(listing.title)}</h2>
          <p class="svc-modal-sub">${esc(sellerFor(listing).account)} · reports go to moderation; no game input is sent.</p>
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
          <textarea class="svc-textarea" data-report-field="note" maxlength="300" placeholder="What happened? Plain text only.">${esc(state.report.note)}</textarea>
        </label>
        <div class="svc-modal-info">${icon('i-shield')}<div>Repeated fake reports are rate-limited. Banned services include account sharing, piloting, RMT, botting and automation. Preview mode only shows the flow; nothing is stored.</div></div>
      </div>
      <div class="svc-modal-actions">
        <button class="svc-btn svc-btn-primary" type="button" data-action="submit-report">${icon('i-alert')} Submit report (demo)</button>
        <button class="svc-btn svc-btn-ghost" type="button" data-action="close-modal">Cancel</button>
      </div>
    </div>
  </div>`;
}

function renderReviewsModal() {
  if (!state.modal || state.modal.type !== 'reviews') return '';
  const seller = sellerById(state.modal.sellerId);
  const totals = ratingTotals(seller);
  const reviews = reviewsFor(seller.id);
  return `<div class="svc-modal-backdrop" data-modal-backdrop="1">
    <div class="svc-modal" role="dialog" aria-modal="true" aria-label="Seller reviews">
      <div class="svc-modal-head">
        <div>
          <span class="svc-modal-kicker">${icon('i-star')} Seller reviews</span>
          <h2 class="svc-modal-title">${esc(seller.account)}</h2>
          <p class="svc-modal-sub">${esc(seller.character)} · L${esc(seller.level)} ${esc(seller.className)} · ${totals.up} good · ${totals.down} bad · ${totals.completed} completed Nyxih requests</p>
        </div>
        <button class="svc-modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="svc-modal-body">
        ${
          reviews.length
            ? `<div class="svc-modal-list">${reviews.map((review) => `<div class="svc-review-row">
                <div class="svc-review-row-head">
                  ${icon(review.value > 0 ? 'i-thumb-up' : 'i-thumb-down', review.value > 0 ? 'up' : 'down')}
                  <b>${esc(review.buyer)}</b> · ${esc(review.ago)}
                </div>
                <p>${esc(review.body || 'No written review.')}</p>
              </div>`).join('')}</div>`
            : `<div class="svc-form-note">${icon('i-info')}<div>No reviews yet. Reviews unlock only after a buyer confirms a completed request.</div></div>`
        }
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
  const listing = listingById(state.modal.listingId);
  if (!listing || !isOwnListing(listing)) return '';
  const members = partyMembersFor(listing);
  const current = Number(listing.details?.spots ?? 0);
  const value = state.spotsDraft.listingId === listing.id ? state.spotsDraft.value : String(current);
  const capacity = current + members.length;
  return `<div class="svc-modal-backdrop" data-modal-backdrop="1">
    <div class="svc-modal" role="dialog" aria-modal="true" aria-label="Edit open spots">
      <div class="svc-modal-head">
        <div>
          <span class="svc-modal-kicker">${icon('i-users')} Edit open spots</span>
          <h2 class="svc-modal-title">${esc(listing.title)}</h2>
          <p class="svc-modal-sub">${esc(priceText(listing.priceAmount, listing.priceCurrency, listing.game))} · ${listing.status === 'open' ? 'Open' : 'Paused'}</p>
        </div>
        <button class="svc-modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="svc-modal-body">
        <label class="svc-field">
          <span class="svc-field-label">Open spots <em>0–6 · sellers can update anytime</em></span>
          <select class="svc-select" id="spots-value" data-spots-field="value">
            ${[0, 1, 2, 3, 4, 5, 6].map((count) => `<option value="${count}" ${String(value) === String(count) ? 'selected' : ''}>${count} open spot${count === 1 ? '' : 's'}${count === 0 ? ' — full' : ''}</option>`).join('')}
          </select>
        </label>
        <div class="svc-form-note">
          ${icon('i-info')}
          <div><strong>Auto-sync:</strong> when an accepted buyer joins your area, Client.txt lowers open spots by 1; when they leave, it goes back up (up to ${capacity} total). ${members.length ? `In party right now: <b>${esc(members.join(', '))}</b>.` : 'No party members are counted right now.'} Editing here sets the open spots a buyer can claim; joined members stay counted.</div>
        </div>
        <div class="svc-modal-info">${icon('i-users')}<div>Joining and leaving are read from the area join/leave lines in Client.txt. Preview buttons in the request desk simulate those lines while the game is closed. Nothing is sent to the game.</div></div>
      </div>
      <div class="svc-modal-actions">
        <button class="svc-btn svc-btn-primary" type="button" data-action="save-spots">${icon('i-check')} Save spots</button>
        <button class="svc-btn svc-btn-ghost" type="button" data-action="close-modal">Cancel</button>
      </div>
    </div>
  </div>`;
}

function renderModal() {
  if (!state.modal) return '';
  if (state.modal.type === 'incoming') return renderIncomingModal();
  if (state.modal.type === 'request') return renderRequestModal();
  if (state.modal.type === 'help') return renderHelpModal();
  if (state.modal.type === 'report') return renderReportModal();
  if (state.modal.type === 'reviews') return renderReviewsModal();
  if (state.modal.type === 'spots') return renderSpotsModal();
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

/* ---------- actions ---------- */

function showToast(message) {
  state.toast = message;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    state.toast = '';
    state.toastTimer = null;
    render({ keepScroll: true });
  }, 2800);
  render({ keepScroll: true });
}

async function copyWithToast(text, message) {
  try {
    if (window.nyxih?.servicesCopy) {
      await window.nyxih.servicesCopy(text);
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      throw new Error('clipboard unavailable');
    }
    showToast(message || 'Copied to clipboard (demo).');
  } catch {
    showToast('Could not copy — clipboard is unavailable.');
  }
}

function setTab(tab, { fresh = true } = {}) {
  if (!['board', 'post', 'requests', 'my'].includes(tab)) return;
  state.tab = tab;
  state.modal = state.modal?.type === 'incoming' && tab === 'requests' ? state.modal : null;
  state.postError = '';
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

function ensureAvailableListing(listingId) {
  const listing = listingById(listingId);
  if (!listing || isOwnListing(listing)) {
    showToast('That seller is not available right now.');
    return null;
  }
  if (isListingFull(listing)) {
    showToast('That listing has no open spots right now.');
    return null;
  }
  if (!isListingAvailable(listing)) {
    showToast('That seller is not available right now.');
    return null;
  }
  return listing;
}

function openIncomingModal() {
  if (!state.incoming || !activeIncoming()) {
    clearIncomingParty();
    state.incoming = defaultIncoming();
  }
  state.modal = { type: 'incoming' };
  render({ keepScroll: true });
}

function openRequestModal(listingId) {
  const listing = ensureAvailableListing(listingId);
  if (!listing) return;
  state.modal = { type: 'request', listingId: listing.id, code: makeCode() };
  render({ keepScroll: true });
}

function acceptIncoming() {
  if (!['pending', 'seen'].includes(state.incoming.status)) return;
  state.incoming.status = 'accepted';
  showToast('Accepted — reply whisper queued (demo, one game action).');
}

function inviteIncoming() {
  if (state.incoming.status !== 'accepted') return;
  state.incoming.status = 'invited';
  showToast(`Invite queued: /invite ${state.incoming.buyerCharacter} (demo, one game action).`);
}

function declineIncoming() {
  if (!['pending', 'seen'].includes(state.incoming.status)) return;
  state.incoming.status = 'declined';
  state.incoming.sellerDone = false;
  showToast('Declined — no game input sent.');
}

function markDone() {
  if (!['accepted', 'invited'].includes(state.incoming.status)) return;
  state.incoming.sellerDone = true;
  showToast('Marked done — waiting for the buyer to confirm.');
}

function resetIncoming() {
  clearIncomingParty();
  state.incoming = defaultIncoming();
  state.modal = { type: 'incoming' };
  state.tab = 'requests';
  renderFresh();
}

function completeOutgoing() {
  if (!['accepted', 'invited'].includes(state.outgoing.status)) return;
  state.outgoing.status = 'completed';
  state.review = { requestId: state.outgoing.id, value: 0, body: '', submitted: false, skipped: false };
  showToast('Service confirmed. Review prompt unlocked.');
}

function submitReview() {
  if (state.review.submitted) return;
  if (state.review.value !== 1 && state.review.value !== -1) {
    showToast('Choose Good or Bad first.');
    return;
  }
  const body = String(state.review.body || '').trim().slice(0, 200);
  state.review.submitted = true;
  state.review.body = body;
  const seller = sellerById(state.outgoing.sellerId);
  const target = state.sellers[seller.id];
  if (target) {
    if (!state.reviews[seller.id]) state.reviews[seller.id] = [];
    state.reviews[seller.id].unshift({
      buyer: state.user.account,
      character: state.user.character,
      value: state.review.value,
      body,
      ago: 'just now'
    });
    if (state.review.value > 0) target.rating.up += 1;
    else target.rating.down += 1;
    target.rating.completed += 1;
  }
  showToast('Review posted (demo).');
}

function skipReview() {
  state.review.skipped = true;
  showToast('Review skipped — no more prompts for this request.');
}

async function publishListing() {
  const error = validatePostDraft();
  if (error) {
    state.postError = error;
    render({ keepScroll: true });
    return;
  }
  const listing = postDraftListing();
  listing.id = `l-own-${state.nextListingId++}`;
  listing.expiresLabel = '48h left';
  listing.bumpedLabel = 'just now';
  listing.status = 'open';
  listing.partyMembers = [];
  listing.spotCapacity = Number(listing.details?.spots ?? 0);
  state.listings.unshift(listing);
  state.postDraft = defaultPostDraft();
  state.postError = '';
  state.bulkPickerOpen = false;
  state.bulkSearch = '';
  state.bulkCustom = false;
  state.tab = 'my';
  state.modal = null;
  showToast('Listing published to the preview board.');
  renderFresh();
}

function sendRequest() {
  const listing = listingById(state.modal?.listingId);
  if (!listing || !isListingRequestable(listing)) {
    showToast('That seller is not available right now.');
    return;
  }
  const seller = sellerFor(listing);
  const code = state.modal.code || makeCode();
  state.outgoing = {
    id: `req-out-${state.nextOutgoingId++}`,
    code,
    sellerId: seller.id,
    listingId: listing.id,
    summary: listingSummary(listing),
    priceAmount: listing.priceAmount,
    priceCurrency: listing.priceCurrency,
    game: listing.game,
    status: 'pending',
    buyerCharacter: state.user.character,
    createdAtLabel: 'just now'
  };
  state.review = { requestId: state.outgoing.id, value: 0, body: '', submitted: false, skipped: false };
  state.modal = null;
  state.tab = 'requests';
  showToast(`Request sent to ${seller.character} (demo, one game action).`);
  renderFresh();
}

function setPresence(presence) {
  if (!['available', 'afk', 'offline'].includes(presence)) return;
  state.user.autoPresence = null;
  state.user.presence = presence;
  const label = presence === 'available' ? 'Available' : presence === 'afk' ? 'AFK' : 'Offline';
  showToast(`Presence set to ${label} (preview).`);
}

function openReport(listingId) {
  state.report = { listingId, reason: 'scam', note: '' };
  state.modal = { type: 'report', listingId };
  render({ keepScroll: true });
}

function submitReport() {
  const reason = REPORT_REASONS.find(([key]) => key === state.report.reason)?.[1] || state.report.reason;
  state.modal = null;
  state.report = { listingId: null, reason: 'scam', note: '' };
  showToast(`Report submitted to moderation (demo): ${reason}.`);
  render({ keepScroll: true });
}

function openReviews(sellerId) {
  state.modal = { type: 'reviews', sellerId };
  render({ keepScroll: true });
}

function updatePostPreview() {
  const card = document.querySelector('.svc-preview-pane .svc-card');
  if (card) card.outerHTML = renderListingCard(postDraftListing(), { preview: true });
  const error = document.querySelector('.svc-form-error');
  if (error) error.remove();
  state.postError = '';
}

function clearIncomingParty() {
  const listing = listingById(state.incoming?.listingId);
  if (!listing || !isOwnListing(listing)) return;
  listing.partyMembers = [];
  const capacity = Number.isFinite(Number(listing.spotCapacity))
    ? Number(listing.spotCapacity)
    : Number(listing.details?.spots ?? 0);
  listing.details = { ...(listing.details || {}), spots: capacity };
  listing.spotCapacity = capacity;
}

function openSpotsModal(listingId) {
  const listing = listingById(listingId);
  if (!listing || !isOwnListing(listing) || listing.category !== 'carries') return;
  state.spotsDraft = { listingId: listing.id, value: String(Number(listing.details?.spots ?? 0)) };
  state.modal = { type: 'spots', listingId: listing.id };
  render({ keepScroll: true });
}

function saveSpots() {
  if (!state.modal || state.modal.type !== 'spots') return;
  const listing = listingById(state.modal.listingId);
  if (!listing || !isOwnListing(listing)) return;
  const value = Number(document.getElementById('spots-value')?.value ?? state.spotsDraft.value);
  if (!Number.isInteger(value) || value < 0 || value > 6) {
    showToast('Choose between 0 and 6 open spots.');
    return;
  }
  const members = partyMembersFor(listing);
  listing.details = { ...(listing.details || {}), spots: value };
  listing.spotCapacity = value + members.length;
  state.modal = null;
  showToast(`Open spots updated to ${value}${members.length ? ` (+${members.length} in party)` : ''}.`);
}

function applyAutoPresence(afk, { source = 'client-log', silent = false, initial = false } = {}) {
  const fromPreview = source === 'preview';
  if (afk) {
    if (state.user.autoPresence?.mode === 'afk') return;
    const previous = state.user.presence === 'afk' ? 'available' : state.user.presence;
    state.user.autoPresence = { mode: 'afk', previous };
    state.user.presence = 'afk';
    if (silent) {
      render({ keepScroll: true });
      return;
    }
    showToast(fromPreview
      ? 'Preview: AFK mode ON — presence set to AFK; your listings leave “Available now”.'
      : 'AFK detected from game chat — presence set to AFK; your listings leave “Available now”.');
    return;
  }
  if (state.user.autoPresence?.mode !== 'afk') {
    if (!silent) showToast(fromPreview ? 'Preview: AFK mode OFF — no auto AFK was active.' : 'Return detected — no auto AFK was active.');
    return;
  }
  const previous = state.user.autoPresence.previous === 'offline' ? 'offline' : 'available';
  state.user.autoPresence = null;
  state.user.presence = previous;
  if (silent) {
    render({ keepScroll: true });
    return;
  }
  const label = previous === 'offline' ? 'Offline' : 'Available';
  showToast(fromPreview ? `Preview: AFK mode OFF — presence restored to ${label}.` : `Welcome back — presence restored to ${label}.`);
}

function handlePartySignal(action, player, source = 'client-log') {
  const name = String(player || '').trim();
  if (!name || !['join', 'leave', 'offline'].includes(action)) return;
  const incoming = state.incoming;
  let listing = null;
  if (
    activeIncoming() &&
    ['accepted', 'invited'].includes(incoming.status) &&
    incoming.buyerCharacter.toLowerCase() === name.toLowerCase()
  ) {
    const candidate = currentListingForIncoming();
    if (candidate && isOwnListing(candidate)) listing = candidate;
  }
  if (!listing) {
    listing = state.listings.find((entry) => isOwnListing(entry) && isBuyerInParty(entry, name)) || null;
  }
  if (!listing || listing.category !== 'carries') return;
  const joined = isBuyerInParty(listing, name);
  const members = partyMembersFor(listing);
  const prefix = source === 'preview' ? 'Preview' : 'Client.txt';
  if (action === 'join') {
    if (joined) return;
    listing.partyMembers = [...members, name];
    const open = Math.max(0, Number(listing.details?.spots ?? 0) - 1);
    listing.details = { ...(listing.details || {}), spots: open };
    listing.spotCapacity = Math.max(Number(listing.spotCapacity ?? 0), open + listing.partyMembers.length);
    showToast(`${prefix}: ${name} joined your area — 1 open spot held (${open} left).`);
    return;
  }
  if (!joined) return;
  listing.partyMembers = members.filter((entry) => entry.toLowerCase() !== name.toLowerCase());
  const capacity = Number.isFinite(Number(listing.spotCapacity)) ? Number(listing.spotCapacity) : 6;
  const open = Math.min(capacity, Number(listing.details?.spots ?? 0) + 1);
  listing.details = { ...(listing.details || {}), spots: open };
  listing.spotCapacity = Math.max(capacity, open + listing.partyMembers.length);
  showToast(`${prefix}: ${name} left your area — open spots back to ${open}.`);
}

function handleLogEvent(event) {
  if (!event || typeof event !== 'object') return;
  if (event.type === 'afk') {
    applyAutoPresence(Boolean(event.afk), { source: event.source || 'client-log', initial: Boolean(event.initial) });
    return;
  }
  if (event.type === 'status') {
    state.logStatus = { ...state.logStatus, ...(event.status || {}) };
    render({ keepScroll: true });
    return;
  }
  if (event.type === 'area' || event.type === 'party') {
    handlePartySignal(event.action, event.player, event.source || 'client-log');
    return;
  }
  if (event.type === 'reset') {
    state.logStatus = { ...state.logStatus, afk: false };
    render({ keepScroll: true });
  }
}

function handleClick(event) {
  const backdrop = event.target.closest?.('[data-modal-backdrop]');
  if (backdrop && event.target === backdrop) {
    state.modal = null;
    render({ keepScroll: true });
    return;
  }
  const target = event.target.closest?.('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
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
  if (action === 'refresh') {
    state.refreshedLabel = 'just now';
    showToast('Board refreshed (demo).');
    return;
  }
  if (action === 'request') {
    openRequestModal(target.dataset.listing);
    return;
  }
  if (action === 'report') {
    openReport(target.dataset.listing);
    return;
  }
  if (action === 'seller-reviews' || action === 'open-reviews') {
    openReviews(target.dataset.seller);
    return;
  }
  if (action === 'open-incoming') {
    openIncomingModal();
    return;
  }
  if (action === 'close-modal') {
    state.modal = null;
    render({ keepScroll: true });
    return;
  }
  if (action === 'accept') {
    acceptIncoming();
    return;
  }
  if (action === 'invite') {
    inviteIncoming();
    return;
  }
  if (action === 'decline') {
    declineIncoming();
    return;
  }
  if (action === 'copy-reply') {
    void copyWithToast(incomingReplyText(), 'Reply whisper copied (demo).');
    return;
  }
  if (action === 'copy-invite') {
    void copyWithToast(incomingInviteText(), 'Invite command copied (demo).');
    return;
  }
  if (action === 'mark-done') {
    markDone();
    return;
  }
  if (action === 'new-incoming') {
    resetIncoming();
    return;
  }
  if (action === 'buyer-complete') {
    completeOutgoing();
    return;
  }
  if (action === 'cancel-outgoing') {
    state.outgoing.status = 'cancelled';
    showToast('Request cancelled (demo).');
    return;
  }
  if (action === 'copy-request') {
    void copyWithToast(outgoingWhisper(), 'Request whisper copied (demo).');
    return;
  }
  if (action === 'copy-request-whisper') {
    const listing = listingById(state.modal?.listingId);
    if (listing) void copyWithToast(requestWhisper(listing), 'Request whisper copied (demo).');
    return;
  }
  if (action === 'send-request') {
    sendRequest();
    return;
  }
  if (action === 'demo-afk') {
    handleLogEvent({ type: 'afk', afk: true, source: 'preview' });
    return;
  }
  if (action === 'demo-return') {
    handleLogEvent({ type: 'afk', afk: false, source: 'preview' });
    return;
  }
  if (action === 'demo-party-join' || action === 'demo-party-leave') {
    const incoming = state.incoming;
    if (!['accepted', 'invited'].includes(incoming.status)) {
      showToast('Accept the request first — then the buyer can join your area.');
      return;
    }
    handlePartySignal(action === 'demo-party-join' ? 'join' : 'leave', incoming.buyerCharacter, 'preview');
    return;
  }
  if (action === 'edit-spots') {
    openSpotsModal(target.dataset.listing);
    return;
  }
  if (action === 'save-spots') {
    saveSpots();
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
  if (action === 'review-up') {
    state.review.value = 1;
    render({ keepScroll: true });
    return;
  }
  if (action === 'review-down') {
    state.review.value = -1;
    render({ keepScroll: true });
    return;
  }
  if (action === 'review-submit') {
    submitReview();
    return;
  }
  if (action === 'review-skip') {
    skipReview();
    return;
  }
  if (action === 'set-presence') {
    setPresence(target.dataset.presence);
    return;
  }
  if (action === 'post-category') {
    const category = target.dataset.category;
    if (CATEGORY_TREE[category]) {
      state.postDraft.category = category;
      state.postDraft.subtype = Object.keys(CATEGORY_TREE[category].subtypes)[0];
      state.postDraft.target = '';
      state.postDraft.customTarget = '';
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
      state.postError = '';
      render({ keepScroll: true });
    }
    return;
  }
  if (action === 'publish-listing') {
    void publishListing();
    return;
  }
  if (action === 'reset-post') {
    state.postDraft = defaultPostDraft();
    state.postError = '';
    state.bulkPickerOpen = false;
    state.bulkSearch = '';
    state.bulkCustom = false;
    render({ keepScroll: true });
    return;
  }
  if (action === 'bump-listing') {
    const listing = listingById(target.dataset.listing);
    if (listing && isOwnListing(listing)) {
      listing.bumpedLabel = 'just now';
      showToast('Listing bumped (demo; live limit is one bump per hour).');
    }
    return;
  }
  if (action === 'pause-listing') {
    const listing = listingById(target.dataset.listing);
    if (listing && isOwnListing(listing)) {
      listing.status = listing.status === 'open' ? 'paused' : 'open';
      showToast(listing.status === 'open' ? 'Listing resumed (demo).' : 'Listing paused (demo).');
    }
    return;
  }
  if (action === 'submit-report') {
    submitReport();
    return;
  }
  if (action === 'help') {
    state.modal = { type: 'help' };
    render({ keepScroll: true });
    return;
  }
  if (action === 'close-window') {
    window.nyxih?.closeServices?.();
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
    state.review.body = target.value;
    return;
  }
  if (target.dataset.reportField === 'note') {
    state.report.note = target.value;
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
  if (target.dataset.postField) {
    const field = target.dataset.postField;
    state.postDraft[field] = target.value;
    if (field === 'game') {
      const nextGame = state.postDraft.game;
      const nextLeagues = LEAGUES_BY_GAME[nextGame] || ['Standard'];
      state.postDraft.league = nextLeagues[0];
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
  if (target.dataset.reportField === 'reason') {
    state.report.reason = target.value;
  }
}

function handleKeydown(event) {
  if (event.key === 'Escape' && state.modal) {
    state.modal = null;
    render({ keepScroll: true });
  }
}

function applyPayload(payload) {
  if (!payload || typeof payload !== 'object') return;
  if (payload.tab && ['board', 'post', 'requests', 'my'].includes(payload.tab)) state.tab = payload.tab;
  if (payload.category && CATEGORY_TREE[payload.category]) {
    state.category = payload.category;
    state.subtype = payload.subtype && CATEGORY_TREE[payload.category].subtypes[payload.subtype] ? payload.subtype : 'all';
    state.tab = 'board';
    if (payload.game) state.gameFilter = payload.game;
  }
  if (payload.incoming) {
    state.tab = 'requests';
    clearIncomingParty();
    state.incoming = defaultIncoming();
    state.modal = { type: 'incoming' };
  }
}

let listening = false;
let initialized = false;
let pendingPayload = null;

function normalizeOwnListings() {
  for (const listing of state.listings) {
    if (!isOwnListing(listing) || listing.category !== 'carries') continue;
    if (!Array.isArray(listing.partyMembers)) listing.partyMembers = [];
    if (!Number.isFinite(Number(listing.spotCapacity))) {
      listing.spotCapacity = Number(listing.details?.spots ?? 0) + listing.partyMembers.length;
    }
  }
}

async function init() {
  const root = document.getElementById('services-root');
  if (!root) return;
  normalizeOwnListings();
  if (!listening) {
    listening = true;
    root.addEventListener('click', handleClick);
    root.addEventListener('input', handleInput);
    root.addEventListener('change', handleChange);
    root.addEventListener('submit', (event) => event.preventDefault());
    document.addEventListener('keydown', handleKeydown);
  }
  if (!initialized) {
    initialized = true;
    window.nyxih?.onServicesOpen?.((payload) => {
      if (!state.metaLoaded) {
        pendingPayload = payload;
        return;
      }
      applyPayload(payload);
      renderFresh();
    });
    window.nyxih?.onServicesLog?.((event) => handleLogEvent(event));
    renderFresh();
    try {
      const meta = await window.nyxih?.servicesMeta?.();
      if (meta) {
        state.meta = meta;
        state.logStatus = { watching: false, path: null, error: null, afk: false, ...(meta.log || {}) };
      }
    } catch {
      /* fall back to text-only options and custom entry */
    }
    state.metaLoaded = true;
    if (pendingPayload) {
      applyPayload(pendingPayload);
      pendingPayload = null;
    }
    if (state.logStatus.afk && !state.user.autoPresence) {
      applyAutoPresence(true, { silent: true, initial: true });
    }
    renderFresh();
    return;
  }
  renderFresh();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
