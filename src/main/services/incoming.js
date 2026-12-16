'use strict';

/**
 * Pure helpers for the Services request loop:
 *   - whisper parsing / matching (the initial whisper has no request code),
 *   - the popup/desk payload shapes shared by main and the renderers,
 *   - decline/reply game lines.
 *
 * Kept free of Electron/Node dependencies so it is cheap to unit test.
 */

const ACTIVE_STATUSES = new Set(['pending', 'seen', 'accepted', 'invited']);
const POPUP_STATUSES = new Set(['pending', 'seen']);
const MAX_CHAT_LINE = 244;

function compact(value) {
  return String(value == null ? '' : value)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Strip a guild tag and trailing punctuation from a character name. */
function cleanCharacterName(raw) {
  let name = compact(raw);
  const guild = /^<[^>]+>\s*(.+)$/.exec(name);
  if (guild) name = guild[1].trim();
  return name.replace(/[.\s]+$/g, '').trim();
}

function characterKey(raw) {
  return cleanCharacterName(raw).toLowerCase();
}

/**
 * Server summaries use an em dash and normal spaces; a whisper typed through
 * the game may differ in whitespace/dash glyphs. Compare a normalised form.
 */
function normalizeSummary(raw) {
  return String(raw == null ? '' : raw)
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** A single chat line safe for sendChatCommand (one line, capped). */
function sanitizeChatLine(raw) {
  const line = compact(raw);
  if (!line) return '';
  return line.length > MAX_CHAT_LINE ? line.slice(0, MAX_CHAT_LINE) : line;
}

/** `requests: <summary>` from an incoming buyer whisper, or null. */
function parseIncomingWhisper(message) {
  const match = /^\s*requests:\s*(.+?)\s*$/i.exec(String(message == null ? '' : message));
  return match ? compact(match[1]) : null;
}

/** Seller reply whisper: `Nyxih #NX-XXXXXXXX accepted — invite coming` / declined. */
function parseReplyWhisper(message) {
  const match = /\bNyxih\s+(?:request\s+)?#?\s*(NX-[A-Z0-9]{8})\s+(accepted|declined)\b/i.exec(
    String(message == null ? '' : message)
  );
  if (!match) return null;
  return { code: match[1].toUpperCase(), reply: match[2].toLowerCase() };
}

/** The request code inside any Nyxih whisper (diagnostics only). */
function anyRequestCode(message) {
  const match = /\b(NX-[A-Z0-9]{8})\b/i.exec(String(message == null ? '' : message));
  return match ? match[1].toUpperCase() : null;
}

function requestBuyerCharacter(request) {
  return request && (request.buyerCharacter || (request.buyer && request.buyer.character) || '');
}

function requestSellerCharacter(request) {
  return request && (request.sellerCharacter || (request.seller && request.seller.character) || '');
}

function isActiveStatus(status) {
  return ACTIVE_STATUSES.has(String(status || ''));
}

function isPopupStatus(status) {
  return POPUP_STATUSES.has(String(status || ''));
}

function activeIncoming(requests) {
  if (!Array.isArray(requests)) return [];
  return requests.filter((request) => request && isActiveStatus(request.status));
}

/**
 * Find the seller's incoming request matching a buyer whisper: buyer character
 * + normalised listing summary. First pass is exact; a unique prefix match
 * covers a whisper truncated by the game.
 */
function matchIncomingRequest(requests, { buyerCharacter, summary } = {}) {
  const list = activeIncoming(requests);
  const buyerKey = characterKey(buyerCharacter);
  const summaryKey = normalizeSummary(summary);
  if (!buyerKey || !summaryKey) return null;
  const sameBuyer = list.filter((request) => characterKey(requestBuyerCharacter(request)) === buyerKey);
  if (!sameBuyer.length) return null;
  const exact = sameBuyer.find((request) => normalizeSummary(request.summary) === summaryKey);
  if (exact) return exact;
  const loose = sameBuyer.filter((request) => {
    const candidate = normalizeSummary(request.summary);
    if (!candidate) return false;
    const shorter = candidate.length <= summaryKey.length ? candidate : summaryKey;
    const longer = candidate.length <= summaryKey.length ? summaryKey : candidate;
    return shorter.length >= 24 && longer.startsWith(shorter);
  });
  return loose.length === 1 ? loose[0] : null;
}

/** Find an accepted/invited request whose buyer is `player` (party sync). */
function matchAcceptedBuyer(requests, player) {
  const key = characterKey(player);
  if (!key) return null;
  const list = activeIncoming(requests);
  return (
    list.find(
      (request) =>
        ['accepted', 'invited'].includes(request.status) &&
        characterKey(requestBuyerCharacter(request)) === key
    ) || null
  );
}

/**
 * Build the buyer's initial game line. The server whisper text is
 * `requests: <summary>`; older backends returned `Nyxih request #CODE: summary`,
 * which is normalised here so the seller-side matching and the spec still hold.
 * The full line is `/w <sellerCharacter> <text>`.
 */
function buildInitialWhisper({ whisperText, summary, sellerCharacter } = {}) {
  const seller = cleanCharacterName(sellerCharacter);
  const cleanSummary = compact(summary);
  let text = compact(whisperText);
  const legacy = /^(?:\/w\s+\S+\s+)?Nyxih request #NX-[A-Z0-9]{8}:\s*(.+)$/i.exec(text);
  if (legacy) {
    text = `requests: ${cleanSummary || compact(legacy[1])}`;
  }
  if (!text) text = `requests: ${cleanSummary}`;
  if (!/^\/w\s+\S+\s+/.test(text)) {
    text = seller ? `/w ${seller} ${text}` : text;
  }
  return sanitizeChatLine(text);
}

/** Full game line for a `/w` reply. */
function whisperLine(character, text) {
  const name = cleanCharacterName(character);
  const body = compact(text);
  if (!body) return '';
  return sanitizeChatLine(/^\/w\s+\S+\s+/.test(body) ? body : name ? `/w ${name} ${body}` : body);
}

/** `Your request for "<title>" was declined.` line. */
function declineWhisper(buyerCharacter, listingTitle) {
  const buyer = cleanCharacterName(buyerCharacter);
  const title = compact(listingTitle) || 'your listing';
  return whisperLine(buyer, `Your request for "${title}" was declined.`);
}

/** Full `/invite` line. */
function inviteLine(buyerCharacter) {
  const buyer = cleanCharacterName(buyerCharacter);
  return buyer ? `/invite ${buyer}` : '';
}

function formatCoarseAge(createdAtSec, nowMs = Date.now()) {
  const seconds = Number(createdAtSec);
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const age = Math.max(0, Math.floor(nowMs / 1000 - seconds));
  if (age < 45) return 'just now';
  if (age < 3600) return `${Math.max(1, Math.round(age / 60))}m ago`;
  if (age < 86400) return `${Math.max(1, Math.round(age / 3600))}h ago`;
  return `${Math.max(1, Math.round(age / 86400))}d ago`;
}

function summaryFallbacks(summary) {
  const parts = String(summary == null ? '' : summary)
    .split(/\s+[—–-]\s+/)
    .map((part) => compact(part))
    .filter(Boolean);
  if (parts.length >= 2) {
    return { title: parts.slice(0, -1).join(' — '), price: parts[parts.length - 1] };
  }
  const single = compact(summary);
  return { title: single, price: '' };
}

function ownListingFor(request, ownListings) {
  if (!request || !Array.isArray(ownListings)) return null;
  return ownListings.find((listing) => listing && listing.id === request.listingId) || null;
}

function listingTitleFor(request, ownListings) {
  const listing = ownListingFor(request, ownListings);
  if (listing && listing.title) return compact(listing.title);
  return summaryFallbacks(request && request.summary).title || 'your listing';
}

function displayPriceFor(request, ownListings) {
  const listing = ownListingFor(request, ownListings);
  if (listing && listing.priceLabel) return compact(listing.priceLabel);
  return summaryFallbacks(request && request.summary).price || 'Free';
}

/**
 * Desk/popup state for a seller-side request.
 * `incomingStateForServices` (IPC `nyxih:services:incoming-state`) carries this
 * shape; popup data is a small subset built by `buildPopupData`.
 */
function buildDeskState(request, { ownListings = [], notice = '', declineMessage = '', now = Date.now() } = {}) {
  if (!request || typeof request !== 'object') return null;
  const listing = ownListingFor(request, ownListings);
  const buyerCharacter = cleanCharacterName(requestBuyerCharacter(request));
  const listingTitle = listingTitleFor(request, ownListings);
  const displayPrice = displayPriceFor(request, ownListings);
  const status = String(request.status || '');
  const declinedLine =
    status === 'declined'
      ? declineMessage || declineWhisper(buyerCharacter, listingTitle)
      : '';
  const state = {
    id: request.id || '',
    code: request.code || '',
    buyerAccount: compact(
      (request.buyer && (request.buyer.displayName || (request.buyer.contact && request.buyer.contact.ign))) ||
        ''
    ),
    buyerCharacter,
    buyerClass: (request.buyer && request.buyer.characterClass) || null,
    buyerLevel: request.buyer && request.buyer.level != null ? Number(request.buyer.level) : null,
    listingId: request.listingId || '',
    listingTitle,
    displayPrice,
    summary: request.summary || '',
    priceAmount: listing && listing.price ? Number(listing.price.amount) : null,
    priceCurrency: listing && listing.price ? listing.price.currency || null : null,
    game: request.game || '',
    league: request.league || '',
    message: '',
    status,
    sellerDone: Boolean(request.sellerDone),
    declineMessage: declinedLine,
    createdAtLabel: formatCoarseAge(request.createdAt, now),
    actions: request.actions && typeof request.actions === 'object' ? { ...request.actions } : {},
    createdAt: request.createdAt || null,
    expiresAt: request.expiresAt || null,
    sellerCharacter: cleanCharacterName(requestSellerCharacter(request))
  };
  if (notice) state.notice = notice;
  return state;
}

function buildPopupData(state) {
  if (!state || typeof state !== 'object') return null;
  const buyerCharacter = cleanCharacterName(state.buyerCharacter);
  const listingTitle = compact(state.listingTitle) || 'your listing';
  const popup = {
    buyerCharacter,
    listingTitle,
    displayPrice: compact(state.displayPrice) || 'Free',
    declineMessage: state.declineMessage || declineWhisper(buyerCharacter, listingTitle),
    code: state.code || ''
  };
  if (state.notice) popup.notice = state.notice;
  return popup;
}

/** Coarse state signature used to avoid re-emitting identical incoming states. */
function deskSignature(state) {
  if (!state) return 'null';
  return JSON.stringify([
    state.id,
    state.status,
    state.sellerDone,
    state.notice || '',
    state.declineMessage || '',
    state.listingTitle,
    state.displayPrice,
    state.buyerCharacter,
    state.actions || {}
  ]);
}

/** Pick which active request the desk shows (keeps the current one if still active). */
function chooseCurrentIncoming(requests, currentId) {
  const active = activeIncoming(requests);
  if (!active.length) return null;
  if (currentId) {
    const current = active.find((request) => request.id === currentId);
    if (current) return current;
  }
  return [...active].sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))[0] || null;
}

/** Newest pending/seen request that has not popped yet. */
function chooseNewPopupRequest(requests, shownIds) {
  const shown = shownIds instanceof Set ? shownIds : new Set(shownIds || []);
  const candidates = activeIncoming(requests).filter(
    (request) => isPopupStatus(request.status) && !shown.has(request.id)
  );
  if (!candidates.length) return null;
  return [...candidates].sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))[0] || null;
}

module.exports = {
  ACTIVE_STATUSES,
  POPUP_STATUSES,
  cleanCharacterName,
  characterKey,
  compact,
  normalizeSummary,
  sanitizeChatLine,
  parseIncomingWhisper,
  parseReplyWhisper,
  anyRequestCode,
  requestBuyerCharacter,
  requestSellerCharacter,
  isActiveStatus,
  isPopupStatus,
  activeIncoming,
  matchIncomingRequest,
  matchAcceptedBuyer,
  buildInitialWhisper,
  whisperLine,
  declineWhisper,
  inviteLine,
  formatCoarseAge,
  listingTitleFor,
  displayPriceFor,
  buildDeskState,
  buildPopupData,
  deskSignature,
  chooseCurrentIncoming,
  chooseNewPopupRequest
};
