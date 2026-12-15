'use strict';

/**
 * Pure data/layout helpers for the compact Live Search popup.
 *
 * Kept out of Electron so the row picking, price formatting, height and default
 * top-of-screen position can be unit-tested directly.
 */

const MAX_ROWS = 3;
const STORE_MAX = 200;
const EXPANDED_MAX_ROWS = 10;
const WIDTH = 420;
const ROW_HEIGHT = 36;
const CHROME_HEIGHT = 44;
const FOOTER_HEIGHT = 36;
const DEFAULT_X_FRACTION = 0.688;
const DEFAULT_Y_OFFSET = 8;

const SHORT_CURRENCY = {
  chaos: 'c',
  divine: 'div',
  exalted: 'ex',
  mirror: 'mirror',
  alchemy: 'alch',
  vaal: 'vaal',
  regal: 'regal',
  annul: 'annul',
  ancient: 'ancient',
  chance: 'chance',
  transmutation: 'trans',
  alteration: 'alt',
  augmentation: 'aug',
  chromatic: 'chrom',
  jeweller: 'jew',
  fusing: 'fus',
  scouring: 'scour',
  blessed: 'blessed',
  cartographer: 'carto',
  engineer: 'eng',
  infuser: 'inf',
  fracturing: 'frac',
  hinekoras: 'hine',
  kalandras: 'kal'
};

function shortCurrency(currency) {
  const key = String(currency || '').toLowerCase();
  return SHORT_CURRENCY[key] || String(currency || '');
}

function listingTitle(listing) {
  return String(listing?.name || listing?.typeLine || listing?.baseType || 'Unknown item').trim();
}

/**
 * Pick the newest unique listings, newest first, for the popup feed.
 * @param {object[]} existing
 * @param {object[]} incoming
 * @param {number} limit
 */
function pickLatestHits(existing, incoming, limit = MAX_ROWS) {
  const out = [];
  const seen = new Set();
  for (const entry of [...(Array.isArray(incoming) ? incoming : []), ...(Array.isArray(existing) ? existing : [])]) {
    const id = String(entry?.id || '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(entry);
    if (out.length >= limit) break;
  }
  return out;
}

/** Compact display row for the popup (the full listing stays in main for Open in trade). */
function popupRow(listing) {
  const price = listing?.price || {};
  const amount = Number(price.amount);
  const hasAmount = Number.isFinite(amount);
  const currency = String(price.currency || '');
  return {
    id: String(listing?.id || ''),
    title: listingTitle(listing),
    subtitle: listing?.name && listing?.typeLine && listing.name !== listing.typeLine
      ? String(listing.typeLine)
      : '',
    priceAmount: hasAmount ? amount : null,
    priceCurrency: currency,
    priceShort: shortCurrency(currency),
    priceIcon: price.icon || '',
    priceTitle: hasAmount ? `${amount} ${currency || 'currency'}` : ''
  };
}

/** Default top-of-screen offset RELATIVE to a work area (for placeOnDisplay). */
function defaultPopupOffset(area, width = WIDTH) {
  return {
    x: Math.round(area.width * DEFAULT_X_FRACTION - width / 2),
    y: DEFAULT_Y_OFFSET
  };
}

/** Default absolute top-of-screen position, matching the user's red marking (~69% across). */
function defaultPopupPosition(area, width = WIDTH) {
  const offset = defaultPopupOffset(area, width);
  return { x: area.x + offset.x, y: area.y + offset.y };
}

/**
 * Compact height: chrome + up to 3 rows. Expanded height: chrome + footer +
 * up to 10 visible rows; the rest of the stored hits scroll inside the list.
 */
function popupHeight(rowCount, expanded = false) {
  const rows = Math.max(1, Number(rowCount) || 0);
  if (expanded) {
    return CHROME_HEIGHT + FOOTER_HEIGHT + Math.min(EXPANDED_MAX_ROWS, rows) * ROW_HEIGHT;
  }
  return CHROME_HEIGHT + Math.min(MAX_ROWS, rows) * ROW_HEIGHT;
}

/** Only show the expand affordance when there are hits beyond the compact 3. */
function canExpand(rowCount) {
  return (Number(rowCount) || 0) > MAX_ROWS;
}

module.exports = {
  MAX_ROWS,
  STORE_MAX,
  EXPANDED_MAX_ROWS,
  WIDTH,
  ROW_HEIGHT,
  CHROME_HEIGHT,
  FOOTER_HEIGHT,
  DEFAULT_X_FRACTION,
  DEFAULT_Y_OFFSET,
  shortCurrency,
  listingTitle,
  pickLatestHits,
  popupRow,
  defaultPopupOffset,
  defaultPopupPosition,
  popupHeight,
  canExpand
};
