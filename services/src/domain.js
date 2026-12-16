/**
 * Pure validation and display helpers for Nyxih Services.
 * Shared by the Cloudflare Worker and local tests; no I/O here.
 */

export const PRESENCE_TTL = 180;
export const PENDING_REQUEST_TTL = 300;
export const ACTIVE_REQUEST_TTL = 24 * 60 * 60;
export const REVIEW_WINDOW = 24 * 60 * 60;
export const LISTING_TTL = 48 * 60 * 60;
export const BUMP_COOLDOWN = 60 * 60;

export const GAMES = ['poe1', 'poe2'];
export const REGIONS = ['EU', 'NA', 'ASIA', 'OCE', 'OTHER'];
export const CURRENCIES = [
  'free',
  'chaos',
  'divine',
  'exalted',
  'mirror',
  'alch',
  'vaal',
  'regal',
  'annul',
  'alt',
  'fusing',
  'jeweller',
  'chance',
  'scour',
  'blessed',
  'chrome',
  'gcp',
  'bauble',
  'transmute',
  'augment',
  'alchemy',
  'wisdom',
  'portal',
  'whetstone',
  'armourer',
  'blacksmith',
  'cartographer'
];

export const CATEGORY_TREE = {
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
  crafting: {
    label: 'Crafting services',
    subtypes: {
      crafting: 'Crafting service'
    }
  },
  bulk: {
    label: 'Bulk exchange',
    subtypes: {
      bulk: 'Bulk exchange'
    }
  }
};

export const LOOT_RULES = {
  your_loot: 'Your loot',
  carry_keeps: 'Carry keeps loot',
  split: 'Split loot',
  not_applicable: 'Not applicable'
};
export const COLLATERAL = {
  none: 'No collateral',
  seller: 'Seller provides collateral',
  buyer: 'Buyer provides collateral',
  negotiable: 'Negotiable'
};
export const MATERIALS = {
  buyer: 'Buyer provides materials',
  seller: 'Seller provides materials',
  split: 'Split materials'
};
export const BULK_TYPES = {
  currency: 'Currency',
  fragments: 'Fragments / sets',
  maps: 'Maps / waystones',
  items: 'Items',
  sets: 'Sets',
  beasts: 'Beasts',
  other: 'Other'
};

export const REQUEST_STATUSES = [
  'pending',
  'seen',
  'accepted',
  'invited',
  'declined',
  'cancelled',
  'completed',
  'expired'
];
export const ACTIVE_REQUEST_STATUSES = ['pending', 'seen', 'accepted', 'invited'];
export const REPORT_REASONS = {
  scam: 'Scam / not delivered',
  banned_service: 'Account sharing, piloting, RMT or botting',
  abusive: 'Abusive / harassment',
  abusive_review: 'Abusive review',
  spam: 'Spam',
  fake_listing: 'Fake listing',
  other: 'Other'
};
export const CARRY_SUBTYPES = Object.keys(CATEGORY_TREE.carries.subtypes);

/** Request codes are easy to read in a game whisper and hard to guess. */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 8;
// Matches both the legacy initial whisper (`Nyxih request #NX-…`) and seller
// replies (`Nyxih #NX-… accepted — invite coming` / `Nyxih #NX-… declined`).
export const REQUEST_CODE_RE = /Nyxih (?:request )?#(NX-[A-Z0-9]{8})/i;

export class ValidationError extends Error {
  constructor(message, field = '') {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
    this.code = 'invalid_request';
  }
}

function fail(message, field = '') {
  throw new ValidationError(message, field);
}

const LINK_RE =
  /(?:https?:\/\/|www\.|discord(?:app)?\.com\/invite|discord\.gg\/|[a-z0-9-]+\.(?:com|net|org|gg|io|xyz|ru)(?:\b|\/))/i;

export function cleanText(
  value,
  { field = 'value', max = 80, required = false, multiline = false } = {}
) {
  let text = value == null ? '' : String(value);
  text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!multiline) text = text.replace(/\s+/g, ' ');
  text = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .trim();
  if (!text) {
    if (required) fail(`${field} is required`, field);
    return '';
  }
  if (text.length > max) fail(`${field} is too long (max ${max})`, field);
  if (/[<>]/.test(text)) fail(`${field} cannot contain HTML`, field);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) {
    fail(`${field} contains control characters`, field);
  }
  if (LINK_RE.test(text)) fail(`${field} cannot contain links`, field);
  return text;
}

export function cleanCharacter(value, { field = 'character', required = false } = {}) {
  const text = cleanText(value, { field, max: 32, required });
  if (!text) return '';
  if (!/^[\p{L}\p{N}_' .-]{2,32}$/u.test(text)) {
    fail(`${field} has invalid characters`, field);
  }
  return text;
}

export function cleanAccount(value, { field = 'poeAccount' } = {}) {
  const text = cleanText(value, { field, max: 40 });
  if (!text) return '';
  if (!/^[\p{L}\p{N}_#.-]{2,40}$/u.test(text)) {
    fail(`${field} has invalid characters`, field);
  }
  return text;
}

export function cleanContact(value, { field = 'contact', max = 48 } = {}) {
  return cleanText(value, { field, max }) || null;
}

export function cleanRegion(value, { field = 'region', fallback = null } = {}) {
  if (value == null || value === '') return fallback;
  const region = String(value).trim().toUpperCase();
  if (!REGIONS.includes(region)) fail(`${field} is invalid`, field);
  return region;
}

export function cleanGame(value, { field = 'game', required = true } = {}) {
  const game = String(value || '').trim().toLowerCase();
  if (!game && !required) return null;
  if (!GAMES.includes(game)) fail(`${field} must be poe1 or poe2`, field);
  return game;
}

export function cleanLeague(value, { field = 'league', required = true } = {}) {
  return cleanText(value, { field, max: 60, required });
}

export function categoryMeta(category, subtype) {
  const group = CATEGORY_TREE[category];
  if (!group) fail('category is invalid', 'category');
  const subtypes = group.subtypes;
  if (subtype != null && subtype !== '') {
    if (!Object.prototype.hasOwnProperty.call(subtypes, subtype)) {
      fail('subtype is invalid for this category', 'subtype');
    }
    return { category, subtype, categoryLabel: group.label, subtypeLabel: subtypes[subtype] };
  }
  const first = Object.keys(subtypes)[0];
  return { category, subtype: first, categoryLabel: group.label, subtypeLabel: subtypes[first] };
}

function cleanEnum(value, allowed, field, { required = true, fallback = '' } = {}) {
  if (value == null || value === '') {
    if (required) fail(`${field} is required`, field);
    return fallback;
  }
  const text = String(value).trim();
  if (!allowed.includes(text)) fail(`${field} is invalid`, field);
  return text;
}

function optionalInt(value, field, min, max) {
  if (value == null || value === '') return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    fail(`${field} must be an integer from ${min} to ${max}`, field);
  }
  return number;
}

function rejectUnknownKeys(raw, allowed, field = 'details') {
  for (const key of Object.keys(raw)) {
    if (!allowed.includes(key)) fail(`${field}.${key} is not allowed`, `${field}.${key}`);
  }
}

export function validateDetails(category, subtype, raw) {
  if (raw == null) raw = {};
  if (typeof raw !== 'object' || Array.isArray(raw)) fail('details must be an object', 'details');
  if (JSON.stringify(raw).length > 2500) fail('details is too large', 'details');

  if (category === 'carries') {
    rejectUnknownKeys(raw, ['target', 'lootRule', 'spots', 'challengeCount']);
    const target = cleanText(raw.target, { field: 'details.target', max: 80, required: true });
    const lootRequired = subtype === 'boss' || subtype === 'trial';
    let lootRule;
    if (lootRequired) {
      lootRule = cleanEnum(raw.lootRule, ['your_loot', 'carry_keeps', 'split'], 'details.lootRule');
    } else {
      lootRule = 'not_applicable';
      if (raw.lootRule != null && raw.lootRule !== '' && raw.lootRule !== 'not_applicable') {
        fail('details.lootRule is not applicable to this carry type', 'details.lootRule');
      }
    }
    // Open spots may be 0 when a carry is full after party joins.
    const spots = optionalInt(raw.spots, 'details.spots', 0, 6);
    let challengeCount = null;
    if (subtype === 'challenges') {
      challengeCount = optionalInt(raw.challengeCount, 'details.challengeCount', 1, 99);
    } else if (raw.challengeCount != null && raw.challengeCount !== '') {
      fail('details.challengeCount is only for challenges', 'details.challengeCount');
    }
    return {
      target,
      lootRule,
      ...(spots != null ? { spots } : {}),
      ...(challengeCount != null ? { challengeCount } : {})
    };
  }

  if (category === 'crafting') {
    rejectUnknownKeys(raw, ['craft', 'collateral', 'materials', 'item']);
    return {
      craft: cleanText(raw.craft, { field: 'details.craft', max: 80, required: true }),
      collateral: cleanEnum(raw.collateral, Object.keys(COLLATERAL), 'details.collateral'),
      materials: cleanEnum(raw.materials, Object.keys(MATERIALS), 'details.materials'),
      ...(cleanText(raw.item, { field: 'details.item', max: 80 })
        ? { item: cleanText(raw.item, { field: 'details.item', max: 80 }) }
        : {})
    };
  }

  if (category === 'bulk') {
    rejectUnknownKeys(raw, [
      'bulkType',
      'quantity',
      'unit',
      'minQuantity',
      'preview',
      'regex'
    ]);
    const bulkType = cleanEnum(raw.bulkType, Object.keys(BULK_TYPES), 'details.bulkType');
    const quantity = Number(raw.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1e9) {
      fail('details.quantity must be a positive number', 'details.quantity');
    }
  const unit = cleanText(raw.unit, { field: 'details.unit', max: 80, required: true });
    let minQuantity = null;
    if (raw.minQuantity != null && raw.minQuantity !== '') {
      minQuantity = Number(raw.minQuantity);
      if (!Number.isFinite(minQuantity) || minQuantity <= 0 || minQuantity > quantity) {
        fail('details.minQuantity must be between 1 and quantity', 'details.minQuantity');
      }
    }
    const preview = cleanText(raw.preview, {
      field: 'details.preview',
      max: 1000,
      multiline: true
    });
    const regex = cleanText(raw.regex, { field: 'details.regex', max: 200 });
    return {
      bulkType,
      quantity,
      unit,
      ...(minQuantity != null ? { minQuantity } : {}),
      ...(preview ? { preview } : {}),
      ...(regex ? { regex } : {})
    };
  }

  fail('category is invalid', 'category');
}

export function validateListingInput(body, user = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Invalid body');
  const game = cleanGame(body.game);
  const league = cleanLeague(body.league);
  let category = String(body.category || '').trim();
  let subtype = String(body.subtype || '').trim();
  if (!CATEGORY_TREE[category]) fail('category is invalid', 'category');
  const meta = categoryMeta(category, subtype);
  category = meta.category;
  subtype = meta.subtype;
  const title = cleanText(body.title, { field: 'title', max: 80, required: true });
  const description = cleanText(body.description, {
    field: 'description',
    max: 500,
    required: true,
    multiline: true
  });
  const region = cleanRegion(body.region, { fallback: user.region || null });
  const details = validateDetails(category, subtype, body.details);

  const amount = Number(body.priceAmount == null ? 0 : body.priceAmount);
  if (!Number.isFinite(amount) || amount < 0 || amount > 1e9) {
    fail('priceAmount must be a non-negative number', 'priceAmount');
  }
  let currency = String(body.priceCurrency || '').trim().toLowerCase();
  if (!currency) currency = amount === 0 ? 'free' : '';
  if (!CURRENCIES.includes(currency)) fail('priceCurrency is invalid', 'priceCurrency');
  if (amount > 0 && currency === 'free') {
    fail('free price must have a zero amount', 'priceCurrency');
  }

  return {
    game,
    league,
    category,
    subtype,
    region,
    title,
    description,
    priceAmount: Math.round(amount * 100) / 100,
    priceCurrency: currency,
    details
  };
}

export function priceLabel(amount, currency) {
  const number = Number(amount);
  if (!Number.isFinite(number) || number <= 0) return 'free';
  const rounded = Number.isInteger(number) ? String(number) : number.toFixed(2);
  return `${rounded} ${String(currency || '').toLowerCase()}`;
}

export function listingSummary(listing, details) {
  const info = categoryMeta(listing.category, listing.subtype);
  let focus = '';
  if (listing.category === 'carries') focus = details?.target || listing.title;
  else if (listing.category === 'crafting') focus = details?.craft || listing.title;
  else if (listing.category === 'bulk') {
    focus = `${details?.bulkType || 'bulk'} x${details?.quantity ?? '?'} ${details?.unit || ''}`.trim();
  }
  const base = `${info.subtypeLabel} — ${focus || listing.title} — ${priceLabel(
    listing.price_amount ?? listing.priceAmount,
    listing.price_currency ?? listing.priceCurrency
  )}`;
  return base.length > 140 ? `${base.slice(0, 137)}…` : base;
}

/**
 * Initial player whisper body. Deliberately carries no request code: it is the
 * first thing the seller sees in game, so it stays readable and human
 * (`requests: Boss carry — … — 2 divine`). The code is returned separately on
 * the request and used in seller replies (`replyWhisperText`).
 */
export function whisperText(summary) {
  return `requests: ${summary}`.slice(0, 220);
}

export function replyWhisperText(code, action) {
  if (action === 'accepted') return `Nyxih #${code} accepted — invite coming`;
  if (action === 'declined') return `Nyxih #${code} declined`;
  return `Nyxih #${code}`;
}

export function inviteCommand(character) {
  const clean = cleanCharacter(character, { field: 'character', required: true });
  return `/invite ${clean}`;
}

export function parseRequestCode(message) {
  const match = REQUEST_CODE_RE.exec(String(message || ''));
  return match ? match[1].toUpperCase() : null;
}

export function codeFromBytes(bytes) {
  let code = 'NX-';
  for (let index = 0; index < CODE_LENGTH; index += 1) {
    code += CODE_ALPHABET[bytes[index] % CODE_ALPHABET.length];
  }
  return code;
}

export function reviewSummary(rows) {
  let positive = 0;
  let negative = 0;
  for (const row of rows || []) {
    if (row.removed_at != null) continue;
    if (Number(row.value) > 0) positive += 1;
    else if (Number(row.value) < 0) negative += 1;
  }
  const total = positive + negative;
  return {
    positive,
    negative,
    total,
    positivePct: total ? Math.round((positive / total) * 100) : null
  };
}

export function publicMeta() {
  return {
    categories: Object.entries(CATEGORY_TREE).map(([key, group]) => ({
      key,
      label: group.label,
      subtypes: Object.entries(group.subtypes).map(([subKey, label]) => ({
        key: subKey,
        label
      }))
    })),
    regions: REGIONS,
    currencies: CURRENCIES,
    lootRules: LOOT_RULES,
    collateral: COLLATERAL,
    materials: MATERIALS,
    bulkTypes: BULK_TYPES,
    reportReasons: REPORT_REASONS
  };
}
