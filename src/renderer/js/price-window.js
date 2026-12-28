import {
  render,
  bind,
  currencyValueFor,
  formatCurrencyValue,
  itemDisplayTitle
} from './views/price.js';
import {
  manualHtml,
  bindManual,
  manualItemText,
  visibleVariants,
  rollText,
  manualResultsHtml,
  bindManualResults
} from './views/manual.js';
import { toast, esc } from './lib.js';
import { budgetDisplay, RATE_BUDGET_TOOLTIP } from './rate-budget.js';
import { relaxFilterValues } from './relax-stats.js';

function isSocketedRuneFilter(filter) {
  const kind = String(filter?.label || filter?.type || '').toLowerCase();
  return (
    Boolean(filter?.runeName) ||
    filter?.bonded === true ||
    /rune|bonded|soulcore|augment|perfect/.test(kind)
  );
}

const root = document.getElementById('price-root');
const topItemName = document.getElementById('price-item-name');
const leagueChip = document.getElementById('league-chip');
const manualButton = document.getElementById('btn-manual');
const budgetRow = document.getElementById('rate-budget-row');
const budgetNote = document.getElementById('rate-budget-note');
if (budgetRow) budgetRow.title = RATE_BUDGET_TOOLTIP;

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  console.error('[price] unhandled', reason && reason.stack ? reason.stack : String(reason));
});

const ctx = {
  state: null,
  trade: null,
  tradeStatus: 'idle',
  tradeError: '',
  tradeStep: '',
  fetchingPrices: false,
  disabledFilters: [],
  enabledIds: [],
  socketEnabled: false,
  gemLevelEnabled: true,
  gemQualityEnabled: true,
  gemSocketsEnabled: true,
  nonCorruptedOnly: false,
  gemLevelOverride: null,
  gemQualityOverride: null,
  rarities: undefined,
  uniqueName: undefined,
  mins: {},
  openListings: new Set(),
  busy: null,
  maxs: {},
  widenLevel: 0,
  statsRelaxPercent: 0,
  statRelaxClicks: 0,
  genericRef: null,
  genericBusy: false,
  genericError: null,
  listingLimit: 20,
  dirty: false,
  mode: 'stats',
  savedStats: null,
  savedSocketEnabled: false,
  compact: true,
  lastItemText: '',
  manualOpen: false,
  manualFallback: false,
  manualReturn: false,
  manual: null,
  toast,
  openExternal: (url) => window.nyxih.openExternal(url),
  priceCheck,
  searchNow,
  widen,
  relaxStats,
  loadGenericReference,
  toggleFilter,
  toggleRarityFilter,
  toggleMaxIlvlFilter,
  toggleSocketFilter,
  toggleGemLevelFilter,
  toggleGemQualityFilter,
  toggleGemSocketFilter,
  toggleIlvlFilter,
  toggleQualityFilter,
  toggleExactBase,
  toggleLinksFilter,
  toggleListing,
  setMin,
  setMinLive,
  setMax,
  setMaxLive,
  switchToBase,
  switchToStats,
  toggleCorrupted,
  toggleNonCorrupted,
  setGemOverride,
  pickUnique,
  openManual,
  editManual,
  closeManual,
  redrawManual,
  manualSearch,
  manualSetMode,
  manualPick,
  manualPickBase,
  manualPickGem,
  manualPickCurrency,
  manualSetVariant,
  manualCorruptionSearch,
  manualAddCorruption,
  manualModSearch,
  manualAddMod,
  manualBlankMod,
  manualOptionSelect,
  manualUse,
  manualPrice,
  returnToManual,
  manualBack,
  resetManualSearch
};

function selectNumericInput(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.type !== 'number') return;
  requestAnimationFrame(() => {
    if (document.activeElement === input) input.select();
  });
}
root.addEventListener('focusin', selectNumericInput);
root.addEventListener('click', selectNumericInput);

// First-paint readiness is event-driven: main shows the popup as soon as the
// parsed item/stats preview (or the first result/error/manual card) is painted
// and fitted. There is deliberately no short fallback timer: a 140 ms fallback
// revealed the full-height window with "reading clipboard..." before the item
// preview had finished fitting, so users saw a loading flash even though the
// local preview was milliseconds away. Main's 600 ms painted timeout remains
// the last-resort safety net.
let readySignaled = false;

function resetReadyCycle() {
  readySignaled = false;
}

function signalPriceReady() {
  if (readySignaled) return;
  readySignaled = true;
  let sent = false;
  const send = () => {
    if (sent) return;
    sent = true;
    try {
      window.nyxih.priceReady();
    } catch {
      /* older preload */
    }
  };
  // A hidden window can defer requestAnimationFrame for hundreds of ms after
  // idle (the old first-press stall). Wait at most one short frame for the
  // fitted layout, then tell main to show the already-painted DOM.
  requestAnimationFrame(() => {
    setTimeout(send, 0);
  });
  setTimeout(send, 40);
}

async function finishInitialPaint() {
  if (readySignaled) return;
  // Start the fit (measure + IPC invoke) immediately, but do not hold the window
  // for its round-trip: main applies the fit before showing, and the item/stats
  // are already in the DOM.
  const fit = requestFit({ immediate: true }).catch(() => {});
  await Promise.race([fit, new Promise((resolve) => setTimeout(resolve, 40))]);
  signalPriceReady();
}

/**
 * Quiet budget warning: the row stays hidden while there is plenty of room and
 * only appears when the search budget is full or searches are paused. It is one
 * small, centered alarm line under the Search button; no numeric values and no
 * progress bar are rendered.
 */
let budgetPoll = null;

function applyRateBudget(budget) {
  if (!budgetRow || !budgetNote) return;
  const view = budgetDisplay(budget);
  budgetRow.hidden = view.hidden;
  budgetRow.dataset.state = view.state;
  if (budgetNote.textContent !== view.note) budgetNote.textContent = view.note;
}

async function refreshRateBudget() {
  try {
    const budget = await window.nyxih.tradeBudget?.();
    if (budget) applyRateBudget(budget);
  } catch {
    /* the warning is advisory only */
  }
}

function startRateBudgetWatch() {
  void refreshRateBudget();
  if (budgetPoll) return;
  budgetPoll = setInterval(() => {
    if (!document.hidden) void refreshRateBudget();
  }, 1000);
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void refreshRateBudget();
});

function newManual() {
  return {
    open: true,
    mode: 'unique',
    query: '',
    results: [],
    searching: false,
    searchSeq: 0,
    unique: null,
    item: null,
    variantId: null,
    ilvl: 85,
    quality: 0,
    gemLevel: 1,
    gemMaxLevel: 20,
    props: {
      armour: '',
      evasion: '',
      energyShield: '',
      ward: '',
      block: '',
      damageMin: '',
      damageMax: '',
      aps: '',
      crit: ''
    },
    mods: [],
    corruptions: [],
    addingCorruption: false,
    corruptionQuery: '',
    corruptionResults: [],
    corruptionSearchSeq: 0,
    addingMod: false,
    modQuery: '',
    modResults: [],
    modSearchSeq: 0,
    optionsIndex: null,
    error: ''
  };
}

function updateTopItemName() {
  if (!topItemName) return;
  const item = ctx.trade?.item;
  const title = itemDisplayTitle(item);
  topItemName.textContent = title;
  topItemName.title = title;
  for (const className of [...topItemName.classList]) {
    if (className.startsWith('rarity-')) topItemName.classList.remove(className);
  }
  const rarity = String(item?.rarity || '').trim().toLowerCase();
  if (/^[a-z-]+$/.test(rarity)) topItemName.classList.add(`rarity-${rarity}`);
}

function draw() {
  const scroller = root.querySelector('.price-scroll');
  const scroll = scroller ? scroller.scrollTop : 0;
  // The listings area is its own 10-row scroller inside the page scroller.
  // Opening/closing a listing re-renders the whole pane; without preserving
  // this too the list snaps back to the top on every detail toggle.
  const listingsScroller = root.querySelector('.listings-card .listing-list');
  const listingsScroll = listingsScroller ? listingsScroller.scrollTop : 0;
  leagueChip.textContent = currentLeague() || '—';
  updateTopItemName();
  if (manualButton) {
    manualButton.disabled = false;
    manualButton.title = 'Build an item manually';
  }
  manualButton.classList.toggle('is-active', ctx.manualOpen);
  // The top Manual switch is only useful when there is no item to price.
  manualButton.hidden = Boolean(
    ctx.manualOpen || ctx.tradeStatus === 'loading' || (ctx.trade && ctx.trade.item)
  );
  if (ctx.manualOpen) {
    root.innerHTML = manualHtml(ctx);
    bindManual(root, ctx);
  } else {
    root.innerHTML = render(ctx);
    bind(root, ctx);
  }
  const nextScroller = root.querySelector('.price-scroll');
  if (nextScroller) nextScroller.scrollTop = scroll;
  const nextListingsScroller = root.querySelector('.listings-card .listing-list');
  if (nextListingsScroller) nextListingsScroller.scrollTop = listingsScroll;
  updateFooter();
  requestFit();
  void prefetchBulkItemInfo();
}

/* ---------------- auto height ---------------- */

let fitTimer = null;

// Grow/shrink the window to the rendered content. Skipped while loading (the
// loading card is not the final size) and debounced so a burst of renders only
// asks the main process once. `immediate` is for first paint and result swaps,
// where waiting 80 ms only delays the content.
function requestFit({ immediate = false } = {}) {
  if (!ctx.manualOpen && (ctx.tradeStatus === 'loading' || !ctx.trade)) return Promise.resolve(false);
  if (fitTimer) {
    clearTimeout(fitTimer);
    fitTimer = null;
  }
  if (immediate) return fitPriceNow();
  return new Promise((resolve) => {
    fitTimer = setTimeout(() => {
      fitTimer = null;
      resolve(fitPriceNow());
    }, 80);
  });
}

function fitPriceNow() {
  try {
    const header = document.querySelector('.popup-head');

    // The manual fallback is a compact card that grows only when its own
    // content needs more room. Measuring .manual-scroll (not the flex-filled
    // .manual) keeps the window at content height up to the normal maximum.
    if (ctx.manualOpen) {
      const manual = root.querySelector('.manual');
      const manualHeader = manual ? manual.querySelector('.manual-header') : null;
      const manualScroll = manual ? manual.querySelector('.manual-scroll') : null;
      const scrollStyle = manualScroll ? getComputedStyle(manualScroll) : null;
      const scrollPadding = scrollStyle
        ? (parseFloat(scrollStyle.paddingTop) || 0) + (parseFloat(scrollStyle.paddingBottom) || 0)
        : 0;
      const children = manualScroll ? [...manualScroll.children] : [];
      const content =
        (manualHeader ? manualHeader.offsetHeight : 0) +
        scrollPadding +
        children.reduce((sum, child) => {
          if (child.hidden || child.offsetParent === null) return sum;
          const style = getComputedStyle(child);
          return (
            sum +
            child.offsetHeight +
            (parseFloat(style.marginTop) || 0) +
            (parseFloat(style.marginBottom) || 0)
          );
        }, 0);
      if (!content) return Promise.resolve(false);
      const height = Math.ceil((header ? header.offsetHeight : 0) + content + 18);
      return Promise.resolve(window.nyxih.fitPrice(height, ctx.manualFallback === true)).catch(() => false);
    }

    const footer = document.querySelector('.popup-foot');
    const fixed = root.querySelector('.price-fixed');
    const scroller = root.querySelector('.price-scroll');
    const inner = scroller ? scroller.firstElementChild : null;
    let scrollHeight = inner ? inner.offsetHeight : scroller ? scroller.scrollHeight : root.scrollHeight;

    // The LISTINGS card itself reserves ten collapsed rows (CSS), so its
    // natural height is already the default at any result count; rows 11-20
    // scroll inside the list.

    const content = (fixed ? fixed.offsetHeight + 8 : 0) + scrollHeight;
    if (!content) return Promise.resolve(false);
    // popup-body padding: 2px top + 12px bottom, plus 2px slack against rounding.
    const height = Math.ceil(
      (header ? header.offsetHeight : 0) + content + (footer ? footer.offsetHeight : 0) + 16
    );
    return Promise.resolve(window.nyxih.fitPrice(height, false)).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

/* ---------------- bulk item details (community wiki, on demand) ---------------- */

const itemInfoCache = new Map();
const itemInfoPending = new Set();
const itemInfoFailed = new Map();

function infoKey(game, name) {
  return `${game === 'poe2' ? 'poe2' : 'poe1'}|${String(name || '')}`;
}

function infoError(game, name) {
  const host = game === 'poe2' ? 'www.poe2wiki.net' : 'www.poewiki.net';
  return {
    found: false,
    error: 'wiki-unavailable',
    title: name,
    game,
    wikiLabel: game === 'poe2' ? 'PoE 2 Wiki' : 'PoE Wiki',
    url: `https://${host}/wiki/Special:Search?search=${encodeURIComponent(name || '')}`,
    search: true
  };
}

function infoTooltip(info) {
  if (!info) return '';
  if (!info.found) {
    return info.error ? 'Item details unavailable right now' : 'No wiki entry found for this item';
  }
  return [info.summary || '', info.description || info.effect || '']
    .filter(Boolean)
    .join(' — ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420);
}

function infoSourceHtml(info) {
  const label = info.wikiLabel || 'PoE Wiki';
  const prefix = info.search ? 'Search on' : 'Details from';
  return `<div class="info-source">${prefix} <button type="button" class="info-wiki-link" data-wiki-url="${esc(info.url || '')}" title="${esc(label)} (CC BY-NC-SA 3.0)">${esc(label)}</button></div>`;
}

function renderInfoPanel(panel, host, info) {
  const name = host.dataset.infoName || '';
  const game = host.dataset.infoGame === 'poe2' ? 'poe2' : 'poe1';
  const key = `${infoKey(game, name)}|${info.found ? '1' : '0'}|${info.error || ''}`;
  if (panel.dataset.rendered === key) return;
  panel.dataset.rendered = key;
  if (!info || info.error) {
    panel.innerHTML = `<div class="info-block"><div class="info-text muted">Item details could not be loaded right now. Try again in a moment.</div></div>${info?.url ? infoSourceHtml(info) : ''}`;
    return;
  }
  if (!info.found) {
    panel.innerHTML = `<div class="info-block"><div class="info-text muted">No wiki entry found for “${esc(name)}”.</div></div>${infoSourceHtml(info)}`;
    return;
  }
  const blocks = [];
  const add = (label, text) => {
    if (!text) return;
    blocks.push(
      `<div class="info-block"><div class="info-label">${esc(label)}</div><div class="info-text">${esc(text)}</div></div>`
    );
  };
  add('What it is', info.summary || '');
  add('Effect', info.description || info.effect || '');
  blocks.push(infoSourceHtml(info));
  panel.innerHTML = blocks.join('');
}

function applyInfoToDom() {
  let openPanels = 0;
  for (const host of root.querySelectorAll('[data-info-item]')) {
    const game = host.dataset.infoGame === 'poe2' ? 'poe2' : 'poe1';
    const name = host.dataset.infoName || '';
    const key = infoKey(game, name);
    const info =
      itemInfoCache.get(key) || (itemInfoFailed.has(key) ? infoError(game, name) : null);
    if (!info) continue;
    const toggle = host.querySelector('[data-info-toggle]');
    if (toggle) {
      const tip = infoTooltip(info);
      if (tip) toggle.title = tip;
    }
    const panel = host.querySelector('[data-info-panel]');
    if (panel && !panel.hidden) {
      renderInfoPanel(panel, host, info);
      openPanels += 1;
    }
  }
  if (openPanels) requestFit();
}

async function loadItemInfo(requests) {
  const byGame = new Map();
  for (const request of requests || []) {
    const game = request.game === 'poe2' ? 'poe2' : 'poe1';
    const name = String(request.name || '');
    if (!name) continue;
    const key = infoKey(game, name);
    if (itemInfoCache.has(key) || itemInfoPending.has(key)) continue;
    const failedAt = itemInfoFailed.get(key);
    if (failedAt && Date.now() - failedAt < 15000) continue;
    if (!byGame.has(game)) byGame.set(game, []);
    if (!byGame.get(game).includes(name)) byGame.get(game).push(name);
  }
  for (const [game, names] of byGame) {
    for (const name of names) itemInfoPending.add(infoKey(game, name));
    try {
      const response = await window.nyxih.itemInfo?.({ game, names });
      if (response && response.items && typeof response.items === 'object') {
        for (const name of names) {
          const key = infoKey(game, name);
          if (response.items[name]) itemInfoCache.set(key, response.items[name]);
          else itemInfoFailed.set(key, Date.now());
        }
      } else {
        for (const name of names) itemInfoFailed.set(infoKey(game, name), Date.now());
      }
    } catch {
      for (const name of names) itemInfoFailed.set(infoKey(game, name), Date.now());
    } finally {
      for (const name of names) itemInfoPending.delete(infoKey(game, name));
    }
  }
  applyInfoToDom();
}

function prefetchBulkItemInfo() {
  if (!ctx.trade || !ctx.trade.currency) return;
  const requests = [...root.querySelectorAll('[data-info-item]')].map((host) => ({
    game: host.dataset.infoGame === 'poe2' ? 'poe2' : 'poe1',
    name: host.dataset.infoName || ''
  }));
  if (requests.length) void loadItemInfo(requests);
}

root.addEventListener('click', (event) => {
  const target = event.target;
  if (!target || typeof target.closest !== 'function') return;
  const wiki = target.closest('[data-wiki-url]');
  if (wiki) {
    event.preventDefault();
    const url = wiki.getAttribute('data-wiki-url') || '';
    if (/^https:\/\/(?:www\.)?(?:poewiki\.net|poe2wiki\.net)\//i.test(url)) {
      window.nyxih.openExternal(url);
    }
    return;
  }
  const toggle = target.closest('[data-info-toggle]');
  if (!toggle) return;
  const host = toggle.closest('[data-info-item]');
  const panel = host?.querySelector('[data-info-panel]');
  if (!host || !panel) return;
  event.preventDefault();
  const open = toggle.getAttribute('aria-expanded') === 'true';
  toggle.setAttribute('aria-expanded', String(!open));
  if (open) {
    panel.hidden = true;
  } else {
    panel.hidden = false;
    const game = host.dataset.infoGame === 'poe2' ? 'poe2' : 'poe1';
    const name = host.dataset.infoName || '';
    const key = infoKey(game, name);
    const info = itemInfoCache.get(key);
    const failedAt = itemInfoFailed.get(key);
    if (info) {
      renderInfoPanel(panel, host, info);
    } else if (failedAt && Date.now() - failedAt < 15000) {
      renderInfoPanel(panel, host, infoError(game, name));
    } else {
      panel.innerHTML =
        '<div class="info-block"><div class="info-text muted">Looking up item details…</div></div>';
      panel.dataset.rendered = '';
      void loadItemInfo([{ game, name }]);
    }
  }
  requestFit();
});

function updateFooter() {
  const trade = ctx.trade;
  const appButton = document.getElementById('btn-open-trade-app');
  const openButton = document.getElementById('btn-open-trade');
  const widenButton = document.getElementById('btn-widen');
  const foot = document.querySelector('.popup-foot');
  if (foot) foot.hidden = ctx.manualOpen;
  if (ctx.manualOpen) {
    if (appButton) appButton.hidden = true;
    if (openButton) openButton.hidden = true;
    if (widenButton) widenButton.hidden = true;
    return;
  }
  if (appButton) appButton.hidden = false;
  if (openButton) openButton.hidden = false;
  const rarityUnion = trade?.rarityUnion === true;
  if (appButton) appButton.disabled = rarityUnion || !(trade && trade.ok && (trade.queryBody || trade.item));
  if (openButton) openButton.disabled = rarityUnion || !(trade && trade.ok && trade.url);
  if (widenButton) {
    widenButton.hidden = !(trade && trade.ok && trade.total === 0 && trade.canWiden);
  }
}

/* ---------------- manual builder ---------------- */

function openManual() {
  ctx.manual = newManual();
  ctx.manualOpen = true;
  ctx.manualFallback = false;
  ctx.manualReturn = false;
  draw();
  setTimeout(() => {
    const input = root.querySelector('[data-manual-query]');
    if (input) input.focus();
  }, 30);
}

async function editManual() {
  const item = ctx.trade && ctx.trade.item;
  if (!item) {
    openManual();
    return;
  }
  const manual = newManual();
  manual.item = {
    name: item.name || '',
    base: item.baseType || item.tradeBase || '',
    class: item.itemClass || '',
    rarity: item.rarity || 'rare',
    corrupted: Boolean(item.corrupted),
    unidentified: Boolean(item.unidentified)
  };
  if (manual.item.base && (!manual.item.class || /^misc$/i.test(manual.item.class))) {
    try {
      const response = await window.nyxih.manualBases({ query: manual.item.base });
      const match =
        response &&
        response.ok &&
        (response.items || []).find(
          (base) => String(base.name).toLowerCase() === String(manual.item.base).toLowerCase()
        );
      if (match && match.class) manual.item.class = match.class;
    } catch {
      /* keep the parsed class */
    }
  }
  manual.ilvl = Number.isFinite(item.itemLevel) ? item.itemLevel : 85;
  manual.quality = Number.isFinite(item.quality) ? item.quality : 0;
  const defences = item.defences || {};
  const weapon = item.weapon || {};
  const physical = Array.isArray(weapon.physical) ? weapon.physical[0] : null;
  manual.props = {
    armour: Number.isFinite(defences.armour) ? defences.armour : '',
    evasion: Number.isFinite(defences.evasion) ? defences.evasion : '',
    energyShield: Number.isFinite(defences.energyShield) ? defences.energyShield : '',
    ward: Number.isFinite(defences.ward) ? defences.ward : '',
    block: Number.isFinite(defences.block) ? defences.block : '',
    damageMin: Array.isArray(physical) ? physical[0] : '',
    damageMax: Array.isArray(physical) ? physical[1] : '',
    aps: Number.isFinite(weapon.aps) ? weapon.aps : '',
    crit: Number.isFinite(weapon.crit) ? weapon.crit : ''
  };
  manual.mods = (item.mods || [])
    .filter((mod) => mod && (mod.text || mod.display))
    .map((mod) => ({
      text: mod.text || mod.display,
      original: mod.text || mod.display,
      implicit: mod.type === 'implicit'
    }));
  ctx.manual = manual;
  ctx.manualOpen = true;
  draw();
}

function closeManual() {
  ctx.manualOpen = false;
  draw();
}

function redrawManual() {
  if (ctx.manualOpen) draw();
}

function applyVariant(variantId) {
  const variants = visibleVariants(ctx);
  const variant =
    variants.find((entry) => entry.id === variantId) ||
    variants.find((entry) => entry.current) ||
    variants[0];
  if (!variant) return;
  ctx.manual.variantId = variant.id;
  ctx.manual.mods = (variant.mods || []).map((mod, index) => ({
    key: `${variant.id}-${index}`,
    text: rollText(mod.text),
    original: mod.text,
    implicit: Boolean(mod.implicit),
    alternatives: mod.alternatives || []
  }));
}

function setManualSearchBusy(busy) {
  const card = root.querySelector('.manual-search-card');
  if (!card) return;
  card.classList.toggle('is-searching', busy);
  const button = card.querySelector('[data-manual-search]');
  if (button) button.disabled = busy;
  const message = card.querySelector('.manual-search-message');
  if (message) {
    if (busy) message.textContent = 'Searching…';
    message.hidden = !busy;
  }
}

function paintManualResults() {
  if (!ctx.manual) return;
  const card = root.querySelector('.manual-search-card');
  if (!card) return;
  const results = card.querySelector('.manual-results');
  const html = manualResultsHtml(ctx.manual);
  if (results) {
    results.innerHTML = html;
    results.hidden = !html.trim();
  }
  const error = card.querySelector('.manual-search-error');
  if (error) {
    error.textContent = ctx.manual.error || '';
    error.hidden = !ctx.manual.error;
  }
  const message = card.querySelector('.manual-search-message');
  if (message) {
    const query = String(ctx.manual.query || '').trim();
    if (ctx.manual.searching) {
      message.textContent = 'Searching…';
      message.hidden = false;
    } else {
      message.textContent = 'No matching items.';
      message.hidden = Boolean(html.trim()) || query.length < 2;
    }
  }
  bindManualResults(root, ctx);
  requestFit();
}

async function manualSearch() {
  if (!ctx.manual) return;
  const input = root.querySelector('[data-manual-query]');
  if (input) ctx.manual.query = input.value;
  const query = String(ctx.manual.query || '').trim();
  const seq = ++ctx.manual.searchSeq;
  ctx.manual.searching = true;
  ctx.manual.error = '';
  setManualSearchBusy(true);
  try {
    const [uniqueResponse, baseResponse, gemResponse] = await Promise.all([
      window.nyxih.manualSearch({ query }).catch((error) => ({ ok: false, message: error.message })),
      window.nyxih.manualBases({ query }).catch((error) => ({ ok: false, message: error.message })),
      window.nyxih.manualGems({ query }).catch((error) => ({ ok: false, message: error.message }))
    ]);
    if (seq !== ctx.manual.searchSeq) return;
    const uniques = uniqueResponse && uniqueResponse.ok
      ? (uniqueResponse.items || []).map((item) => ({ ...item, kind: 'unique' }))
      : [];
    const gems = gemResponse && gemResponse.ok ? gemResponse.items || [] : [];
    const gemNames = new Set(gems.map((item) => String(item.name).toLowerCase()));
    const bases = baseResponse && baseResponse.ok
      ? (baseResponse.items || [])
          .filter((item) => !(/gem/i.test(item.class || '') && gemNames.has(String(item.name).toLowerCase())))
          .map((item) => ({ ...item, kind: 'base' }))
      : [];
    ctx.manual.results = [...uniques, ...gems, ...bases];
    if (!uniques.length && !gems.length && !bases.length) {
      ctx.manual.error =
        (uniqueResponse && uniqueResponse.message) ||
        (baseResponse && baseResponse.message) ||
        (gemResponse && gemResponse.message) ||
        '';
    }
  } catch (error) {
    if (seq !== ctx.manual.searchSeq) return;
    ctx.manual.error = error.message;
  } finally {
    if (seq !== ctx.manual.searchSeq) return;
    ctx.manual.searching = false;
    setManualSearchBusy(false);
    paintManualResults();
  }
}

async function manualPick(id) {
  if (!ctx.manual) return;
  if (ctx.manual.searchTimer) {
    clearTimeout(ctx.manual.searchTimer);
    ctx.manual.searchTimer = null;
  }
  ctx.manual.error = '';
  try {
    const response = await window.nyxih.manualUnique({ id });
    if (!response || !response.ok) {
      ctx.manual.error = (response && response.message) || 'Could not load that unique.';
      draw();
      return;
    }
    ctx.manual.unique = response.unique;
    ctx.manual.item = null;
    ctx.manual.variantId = null;
    ctx.manual.corruptions = [];
    ctx.manual.addingCorruption = false;
    ctx.manual.corruptionResults = [];
    const variants = visibleVariants(ctx);
    applyVariant((variants.find((entry) => entry.current) || variants[0] || {}).id);
    draw();
  } catch (error) {
    ctx.manual.error = error.message;
    draw();
  }
}

function manualSetMode(mode) {
  if (!ctx.manual) return;
  ctx.manual.mode = mode === 'rare' ? 'rare' : 'unique';
  ctx.manual.query = '';
  ctx.manual.results = [];
  ctx.manual.searchSeq += 1;
  ctx.manual.searching = false;
  draw();
}

function manualPickBase(id) {
  if (!ctx.manual) return;
  const base = (ctx.manual.results || []).find((entry) => entry.id === id);
  if (!base) return;
  ctx.manual.unique = null;
  ctx.manual.item = {
    name: '',
    base: base.name,
    class: base.class || '',
    rarity: 'rare',
    corrupted: false,
    unidentified: false
  };
  ctx.manual.variantId = null;
  ctx.manual.props = {
    armour: '',
    evasion: '',
    energyShield: '',
    ward: '',
    block: '',
    damageMin: '',
    damageMax: '',
    aps: '',
    crit: ''
  };
  ctx.manual.mods = [];
  ctx.manual.corruptions = [];
  ctx.manual.addingCorruption = false;
  ctx.manual.addingMod = false;
  ctx.manual.modResults = [];
  ctx.manual.optionsIndex = null;
  ctx.manual.error = '';
  draw();
}

function startSimpleManualItem(item, extra = {}) {
  ctx.manual.unique = null;
  ctx.manual.item = {
    name: '',
    base: item.name,
    class: item.class || '',
    rarity: extra.rarity || 'rare',
    corrupted: false,
    unidentified: false
  };
  ctx.manual.variantId = null;
  ctx.manual.ilvl = 85;
  ctx.manual.quality = 0;
  ctx.manual.gemLevel = extra.gemLevel || 1;
  ctx.manual.gemMaxLevel = extra.gemMaxLevel || 20;
  ctx.manual.gemTransfigured = Boolean(extra.gemTransfigured);
  ctx.manual.props = {};
  ctx.manual.mods = [];
  ctx.manual.corruptions = [];
  ctx.manual.addingCorruption = false;
  ctx.manual.addingMod = false;
  ctx.manual.modResults = [];
  ctx.manual.optionsIndex = null;
  ctx.manual.error = '';
  draw();
}

function manualPickGem(name, className = 'Skill Gems', maxLevel = 20) {
  if (!ctx.manual || !name) return;
  startSimpleManualItem(
    { name, class: className },
    { rarity: 'gem', gemLevel: 1, gemMaxLevel: maxLevel, gemTransfigured: /\bof\b/i.test(name) }
  );
}

function manualPickCurrency(name, className = 'Stackable Currency') {
  if (!ctx.manual || !name) return;
  startSimpleManualItem({ name, class: className }, { rarity: 'currency' });
}

async function manualModSearch() {
  if (!ctx.manual || !ctx.manual.addingMod) return;
  const input = root.querySelector('[data-manual-mod-query]');
  if (input) ctx.manual.modQuery = input.value;
  const seq = ++ctx.manual.modSearchSeq;
  try {
    const response = await window.nyxih.manualMods({ query: ctx.manual.modQuery || '' });
    if (seq !== ctx.manual.modSearchSeq) return;
    ctx.manual.modResults = response && response.ok ? response.items || [] : [];
    if (response && !response.ok) ctx.manual.error = response.message || 'Could not load modifiers.';
  } catch (error) {
    if (seq !== ctx.manual.modSearchSeq) return;
    ctx.manual.error = error.message;
  }
  draw();
  const next = root.querySelector('[data-manual-mod-query]');
  if (next) {
    next.focus();
    next.setSelectionRange(next.value.length, next.value.length);
  }
}

function manualAddMod(payload) {
  if (!ctx.manual) return;
  ctx.manual.mods.push({
    text: payload && payload.text ? rollText(payload.text) : '',
    original: payload && payload.text ? payload.text : '',
    implicit: Boolean(payload && payload.implicit),
    alternatives: payload && payload.alternatives ? payload.alternatives : []
  });
  ctx.manual.addingMod = false;
  ctx.manual.modQuery = '';
  ctx.manual.modResults = [];
  ctx.manual.modSearchSeq += 1;
  draw();
}

function manualBlankMod() {
  manualAddMod({ text: '', implicit: false });
}

function manualOptionSelect(index, altIndex) {
  if (!ctx.manual) return;
  const mod = ctx.manual.mods[index];
  const alternative = mod && mod.alternatives && mod.alternatives[altIndex];
  if (!alternative) return;
  mod.text = rollText(alternative.text);
  mod.original = alternative.text;
  ctx.manual.optionsIndex = null;
  draw();
}

function manualSetVariant(id) {
  if (!ctx.manual || !ctx.manual.unique) return;
  applyVariant(id);
  draw();
}

async function manualCorruptionSearch() {
  if (!ctx.manual || !ctx.manual.addingCorruption) return;
  const input = root.querySelector('[data-manual-corrupt-query]');
  if (input) ctx.manual.corruptionQuery = input.value;
  const seq = ++ctx.manual.corruptionSearchSeq;
  try {
    const response = await window.nyxih.manualCorruptions({ query: ctx.manual.corruptionQuery || '' });
    if (seq !== ctx.manual.corruptionSearchSeq) return;
    ctx.manual.corruptionResults = response && response.ok ? response.items || [] : [];
    if (response && !response.ok) ctx.manual.error = response.message || 'Could not load corrupted implicits.';
  } catch (error) {
    if (seq !== ctx.manual.corruptionSearchSeq) return;
    ctx.manual.error = error.message;
  }
  draw();
  const next = root.querySelector('[data-manual-corrupt-query]');
  if (next) {
    next.focus();
    next.setSelectionRange(next.value.length, next.value.length);
  }
}

function manualAddCorruption(id) {
  if (!ctx.manual || ctx.manual.corruptions.length >= 2) return;
  const picked = (ctx.manual.corruptionResults || []).find((entry) => entry.id === id);
  if (!picked) return;
  ctx.manual.corruptions.push({
    text: rollText(picked.text),
    original: picked.text
  });
  ctx.manual.addingCorruption = false;
  ctx.manual.corruptionQuery = '';
  ctx.manual.corruptionResults = [];
  ctx.manual.corruptionSearchSeq += 1;
  draw();
}

function manualPrice() {
  if (!ctx.manual) return;
  const text = manualItemText(ctx);
  if (!text) {
    ctx.manual.error = 'Pick a unique and edit at least one line.';
    draw();
    return;
  }
  ctx.manualOpen = false;
  ctx.manualReturn = true;
  ctx.manual.error = '';
  ctx.mode = 'stats';
  ctx.savedStats = null;
  ctx.savedSocketEnabled = false;
  ctx.enabledIds = undefined;
  ctx.socketEnabled = false;
  ctx.nonCorruptedOnly = false;
  ctx.corruptedOnly = undefined;
  ctx.uniqueName = undefined;
  ctx.mins = {};
  ctx.maxs = {};
  ctx.parts = {};
  ctx.exactBase = undefined;
  ctx.fracturedOnly = false;
  ctx.fromOcr = false;
  ctx.rarities = undefined;
  ctx.lastItemText = text;
  ctx.trade = null;
  ctx.tradeStatus = 'loading';
  ctx.openListings.clear();
  draw();
  void runCheck();
}

function returnToManual() {
  if (!ctx.manual) return;
  ctx.manualOpen = true;
  ctx.manualFallback = true;
  ctx.manualReturn = false;
  draw();
}

/**
 * Quick Search keeps the picker's query/results alive behind the item page.
 * Back returns to those results from an item; on the initial search page it
 * simply leaves the manual view. Regular Manual mode keeps its existing
 * "Back to price" behavior.
 */
function manualBack() {
  const manual = ctx.manual;
  if (ctx.manualFallback && manual && (manual.unique || manual.item)) {
    manual.unique = null;
    manual.item = null;
    manual.variantId = null;
    manual.mods = [];
    manual.corruptions = [];
    manual.addingMod = false;
    manual.addingCorruption = false;
    manual.modQuery = '';
    manual.modResults = [];
    manual.corruptionQuery = '';
    manual.corruptionResults = [];
    manual.optionsIndex = null;
    manual.error = '';
    draw();
    const input = root.querySelector('[data-manual-query]');
    if (input) input.focus();
    return;
  }
  closeManual();
}

/**
 * Return to the original small Quick Search card. This is deliberately a full
 * state reset: it clears a pending price check, the selected item, filters and
 * the price result so the next item starts clean and the window shrinks back
 * to the manual search card.
 */
function resetManualSearch() {
  if (ctx.manual && ctx.manual.searchTimer) clearTimeout(ctx.manual.searchTimer);
  checkGeneration += 1;
  checkInFlight = false;
  ctx.manual = newManual();
  ctx.manualOpen = true;
  ctx.manualFallback = true;
  ctx.manualReturn = false;
  ctx.trade = null;
  ctx.tradeStatus = 'idle';
  ctx.tradeError = '';
  ctx.tradeStep = '';
  ctx.fetchingPrices = false;
  ctx.lastItemText = '';
  ctx.enabledIds = undefined;
  ctx.mins = {};
  ctx.maxs = {};
  ctx.parts = {};
  ctx.socketEnabled = false;
  ctx.nonCorruptedOnly = false;
  ctx.corruptedOnly = undefined;
  ctx.uniqueName = undefined;
  ctx.exactBase = undefined;
  ctx.mode = 'stats';
  ctx.savedStats = undefined;
  ctx.savedSocketEnabled = false;
  ctx.fromOcr = false;
  ctx.fracturedOnly = false;
  ctx.rarities = undefined;
  ctx.widenLevel = 0;
  ctx.dirty = false;
  ctx.busy = null;
  ctx.openListings.clear();
  draw();
  setTimeout(() => {
    const input = root.querySelector('[data-manual-query]');
    if (input) input.focus();
  }, 30);
  void refreshRateBudget();
}

async function manualUse() {
  if (!ctx.manual) return;
  const text = manualItemText(ctx);
  if (!text) {
    ctx.manual.error = 'Pick a unique and edit at least one line.';
    draw();
    return;
  }
  ctx.rarities = undefined;
  try {
    const result = await Promise.race([
      window.nyxih.priceCheck({
      requestId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      previewOnly: true,
      itemText: text,
      league: ctx.league || undefined,
      mins: {},
      maxs: {},
      listingLimit: ctx.listingLimit || 20
      }),
      new Promise((_resolve, reject) => {
        setTimeout(() => reject(new Error('The trade API did not answer in time. Try again.')), 25_000);
      })
    ]);
    if (!result || !result.ok) {
      ctx.manual.error = (result && result.message) || 'Could not build the item preview.';
      draw();
      return;
    }
    ctx.manualOpen = false;
    ctx.manualReturn = true;
    ctx.manual.error = '';
    ctx.mode = 'stats';
    ctx.savedStats = null;
    ctx.savedSocketEnabled = false;
    ctx.enabledIds = result.filters.filter((filter) => filter.enabled).map((filter) => filter.key || filter.id);
    ctx.mins = {};
    ctx.maxs = {};
    ctx.parts = {};
    ctx.exactBase = undefined;
    ctx.fracturedOnly = false;
    ctx.fromOcr = false;
    ctx.lastItemText = text;
    ctx.trade = result;
    ensureRaritySelection(result);
    ctx.tradeStatus = 'idle';
    ctx.openListings.clear();
    draw();
  } catch (error) {
    ctx.manual.error = error.message;
    draw();
  }
}

manualButton.addEventListener('click', () => {
  if (ctx.manualOpen) closeManual();
  else openManual();
});

/* ---------------- league switcher ---------------- */

const leagueMenu = document.getElementById('league-menu');
let leagueListPromise = null;

function currentLeague() {
  return (
    ctx.league ||
    (ctx.trade && ctx.trade.league) ||
    (ctx.state && ctx.state.settings.trade && ctx.state.settings.trade.league) ||
    ''
  );
}

async function openLeagueMenu() {
  if (!leagueListPromise) {
    leagueListPromise = window.nyxih.getLeagues().catch(() => []);
  }
  const response = await leagueListPromise;
  const leagues = Array.isArray(response)
    ? response
    : response && Array.isArray(response.leagues)
      ? response.leagues
      : [];
  const active = currentLeague();

  leagueMenu.replaceChildren(
    ...(leagues.length
      ? leagues.map((league) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = `league-item${league.id === active ? ' is-current' : ''}`;
          button.dataset.league = league.id;
          button.textContent = league.id;
          return button;
        })
      : [Object.assign(document.createElement('div'), { className: 'league-empty', textContent: 'No leagues' })])
  );

  leagueMenu.hidden = false;
  requestAnimationFrame(() => leagueMenu.classList.add('is-open'));
  leagueChip.setAttribute('aria-expanded', 'true');
}

function closeLeagueMenu() {
  leagueMenu.classList.remove('is-open');
  leagueChip.setAttribute('aria-expanded', 'false');
  setTimeout(() => {
    if (!leagueMenu.classList.contains('is-open')) leagueMenu.hidden = true;
  }, 150);
}

leagueChip.addEventListener('click', (event) => {
  event.stopPropagation();
  if (leagueMenu.hidden) openLeagueMenu();
  else closeLeagueMenu();
});

leagueMenu.addEventListener('click', (event) => {
  const item = event.target.closest('[data-league]');
  if (!item) return;
  ctx.league = item.dataset.league;
  closeLeagueMenu();
  draw();
  void runCheck({ exactSelection: true });
});

document.addEventListener('click', (event) => {
  if (leagueMenu.hidden) return;
  if (!event.target || !event.target.closest) return;
  if (event.target.closest('.popup-header')) return;
  if (leagueMenu.contains(event.target) || leagueChip.contains(event.target)) return;
  closeLeagueMenu();
});

/* ---------------- explicit search ---------------- */

// Filter changes do not spend a request. The popup opens with a general search
// (default stats), the user fine-tunes freely, and one press of Search sends the
// final selection. That is the difference between one request and a dozen.

let checkInFlight = false;
let checkGeneration = 0;

function applyOptions(opts) {
  if ('enabledIds' in opts) {
    ctx.enabledIds =
      opts.enabledIds === undefined ? undefined : Array.isArray(opts.enabledIds) ? opts.enabledIds : [];
  }
  if (opts.mins && typeof opts.mins === 'object') ctx.mins = opts.mins;
  if (opts.maxs && typeof opts.maxs === 'object') ctx.maxs = opts.maxs;
  if ('exactBase' in opts) {
    ctx.exactBase =
      opts.exactBase === undefined || opts.exactBase === null ? undefined : Boolean(opts.exactBase);
  }
  if ('fracturedOnly' in opts) ctx.fracturedOnly = Boolean(opts.fracturedOnly);
  if ('corruptedOnly' in opts) ctx.corruptedOnly = Boolean(opts.corruptedOnly);
  if ('socketEnabled' in opts) ctx.socketEnabled = Boolean(opts.socketEnabled);
  if ('widenLevel' in opts) ctx.widenLevel = Number(opts.widenLevel) || 0;
  if ('listingLimit' in opts) ctx.listingLimit = Number(opts.listingLimit) || 20;
  if (typeof opts.itemText === 'string') ctx.lastItemText = opts.itemText;
}

function defaultRarityFor(result) {
  const rarity = String(result?.item?.rarity || '').trim().toLowerCase();
  if (!result?.rarityFilterable || !['normal', 'magic', 'rare'].includes(rarity)) return null;
  return [rarity];
}

function ensureRaritySelection(result) {
  if (ctx.rarities !== undefined) return;
  const initial = defaultRarityFor(result);
  if (initial) ctx.rarities = initial;
}

function toggleRarityFilter() {
  const item = ctx.trade?.item;
  const rarity = String(item?.rarity || '').trim().toLowerCase();
  if (!ctx.trade?.rarityFilterable || !['normal', 'magic', 'rare'].includes(rarity)) return;
  const isAny = Array.isArray(ctx.rarities) && ctx.rarities.length === 0;
  ctx.rarities = isAny ? [rarity] : [];
  // The rarity tick is a one-click filter: run the search right away.
  searchNow();
}

function toggleMaxIlvlFilter() {
  const maxs = { ...ctx.maxs };
  if (Number.isFinite(maxs['misc.ilvl'])) delete maxs['misc.ilvl'];
  else maxs['misc.ilvl'] = Number.isFinite(ctx.trade?.item?.itemLevel) ? ctx.trade.item.itemLevel : 100;
  ctx.maxs = maxs;
  markDirty();
}

function markDirty() {
  ctx.dirty = true;
  ctx.busy = null;
  draw();
}

/**
 * Lightweight dirty state for edits inside the filter form (min/max fields and
 * sliders). A full draw here replaces the DOM while the just-clicked button is
 * still under the mouse: the browser then delivers mouseup to the new button and
 * the click never reaches the old one, so Search needed a second click. Update
 * the Search button in place and let the next explicit action redraw.
 */
function markDirtyLight() {
  ctx.dirty = true;
  ctx.busy = null;
  const button = root.querySelector('[data-action="search"]');
  if (!button) return;
  button.disabled = false;
  button.classList.add('is-dirty');
  button.textContent = 'Search •';
  button.title = 'Filters changed — run the search';
}

async function runCheck({ force = false, exactSelection = false } = {}) {
  // An explicit Search must supersede a still-running automatic check; dropping
  // it left the previous (widened) result and its stale applied flags on screen.
  if (checkInFlight && !force && !exactSelection) return;
  const generation = ++checkGeneration;
  checkInFlight = true;

  const background = Boolean(ctx.trade && ctx.trade.ok);
  ctx.busy = { all: true };
  if (!background) {
    ctx.tradeStatus = 'loading';
  ctx.tradeStep = ctx.lastItemText ? 'reading the item' : 'reading clipboard';
  }
  draw();

  try {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    ctx.requestId = requestId;
    const timeoutMs = Array.isArray(ctx.rarities) && ctx.rarities.length === 2 ? 65_000 : 25_000;
    const result = await Promise.race([
      window.nyxih.priceCheck({
        requestId,
        enabledIds: ctx.enabledIds,
        widenLevel: ctx.widenLevel || 0,
        itemText: ctx.lastItemText || undefined,
        league: ctx.league || undefined,
        fromOcr: ctx.fromOcr === true,
        mins: ctx.mins,
        maxs: ctx.maxs,
        listingLimit: ctx.listingLimit || 20,
        exactBase: ctx.exactBase,
        baseMode: ctx.mode === 'base',
        fracturedOnly: ctx.fracturedOnly,
        corruptedOnly: ctx.corruptedOnly,
        uniqueName: ctx.uniqueName || undefined,
        exactSelection: exactSelection === true,
        nonCorruptedOnly: ctx.nonCorruptedOnly === true,
        gemLevelOverride: Number.isFinite(ctx.gemLevelOverride) ? ctx.gemLevelOverride : undefined,
        gemQualityOverride: Number.isFinite(ctx.gemQualityOverride) ? ctx.gemQualityOverride : undefined,
        socketEnabled: ctx.socketEnabled,
        gemLevelEnabled: ctx.gemLevelEnabled !== false,
        gemQualityEnabled: ctx.gemQualityEnabled !== false,
        gemSocketsEnabled: ctx.gemSocketsEnabled !== false,
        rarities: ctx.rarities
      }),
      new Promise((_resolve, reject) => {
        setTimeout(() => reject(new Error('The trade API did not answer in time. Try again.')), timeoutMs);
      })
    ]);

    if (generation !== checkGeneration) return;
    const preview = ctx.trade && ctx.trade.item ? ctx.trade : null;
    if (!result.ok && !result.item && preview) {
      // The local preview already rendered the item and filters. A fast network
      // error must not replace it with a blank error card.
      ctx.trade = preview;
      ctx.tradeError = result.message || 'Trade search failed.';
      ctx.tradeStatus = 'idle';
    } else {
      ctx.trade = result;
      ctx.tradeStatus = 'idle';
      ctx.tradeError = result.ok ? null : result.message || 'Trade search failed.';
    }
    ensureRaritySelection(ctx.trade);
    ctx.openListings.clear();
    ctx.dirty = false;
    if (result.ok) {
      ctx.listingLimit = result.listingLimit || ctx.listingLimit || 20;
    }
    if (result.ok && !result.needsUnique && Array.isArray(result.filters)) {
      ctx.enabledIds = result.filters.filter((filter) => filter.enabled).map((filter) => filter.key || filter.id);
      if (ctx.mode !== 'base') {
        // The socket control lives in the item header. Keep its checkbox synced
        // with the backend socket.count row that controls the actual search.
        ctx.socketEnabled = Boolean(
          result.filters.find((filter) => filter.id === 'socket.count')?.enabled
        );
      }
      const qualityItem = result.item;
      const qualityValue = Number(qualityItem?.quality);
      const qualityCategory = String(result.category || '');
      const qualityClass = String(qualityItem?.itemClass || '');
      const qualityFlask =
        /flasks?$/i.test(qualityClass) || qualityCategory === 'flask';
      const qualityCharm =
        qualityCategory === 'flask.charm' || /^charms?$/i.test(qualityClass);
      const qualityUseful =
        qualityFlask ||
        qualityCharm ||
        /^(?:weapon\.|armour\.|flask\.|tincture$)/.test(qualityCategory);
      const qualityDefaultOn =
        Number.isFinite(qualityValue) &&
        ((qualityCharm && qualityValue >= 10) ||
          (qualityValue > 20 &&
            qualityUseful &&
            (qualityFlask || qualityItem?.rarity !== 'rare')));
      if (
        qualityItem &&
        qualityDefaultOn &&
        !Number.isFinite(ctx.mins['misc.quality'])
      ) {
        ctx.mins = { ...ctx.mins, 'misc.quality': qualityValue };
      }
      if (ctx.mode === 'base') {
        const fractured = result.filters
          .filter((filter) => filter.fractured || /fractured/i.test(`${filter.label || ''} ${filter.display || ''}`))
          .map((filter) => filter.key || filter.id);
        ctx.enabledIds = [...new Set([...ctx.enabledIds, ...fractured])];
      }
      if (result.item && result.item.rarity === 'unique') {
        // Carry the band floors into the next explicit search, so the visible
        // sliders and the query agree.
        const nextMins = { ...ctx.mins };
        const nextParts = { ...ctx.parts };
        for (const filter of result.filters) {
          if (filter.parts && filter.parts.length > 1) {
            const values = filter.parts.map((part) =>
              Number.isFinite(part.value) ? part.value : part.min
            );
            nextParts[filter.key || filter.id] = values;
            nextMins[filter.key || filter.id] = Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100;
            continue;
          }
          if (filter.bounds && Number.isFinite(filter.min) && !Number.isFinite(ctx.mins[filter.key || filter.id])) {
            nextMins[filter.key || filter.id] = filter.min;
          }
        }
        ctx.mins = nextMins;
        ctx.parts = nextParts;
      }
    }

    if (result.ok && !result.needsUnique && result.currency) {
      // Bulk values are aggregate prices, not search results; "0 buyable now"
      // would describe a listing search that does not exist.
      const c = result.currency;
      const view = currencyValueFor(c);
      if (Number.isFinite(view.value)) {
        toast(
          `${c.name || 'Bulk item'} · ${formatCurrencyValue(view.value, view.unit)} ${view.unit}`,
          'good'
        );
      }
    } else if (result.ok && !result.needsUnique) toast(`${result.total} buyable now`, 'good');
    else if (result.reason === 'not-an-item') toast('Clipboard is not an item.', 'error');
    else if (result.reason === 'rate-limited') toast('GGG rate limit — waiting.', 'error');
  } catch (error) {
    if (generation !== checkGeneration) return;
    ctx.tradeError = error.message;
    // Recognition is local and usually finished long before the trade request
    // times out. Keep the parsed item + filters on screen; the error belongs
    // under the preview, not instead of it.
    ctx.tradeStatus = ctx.trade && ctx.trade.item ? 'idle' : 'error';
  } finally {
    if (generation === checkGeneration) {
      checkInFlight = false;
      ctx.busy = null;
      ctx.fetchingPrices = false;
      draw();
      if (!readySignaled) {
        // Parsed preview did not arrive first (e.g. a fast mock/cached result or
        // a parse error): this first card is the one the popup opens with.
        void finishInitialPaint();
      } else if (!editingField()) {
        // The popup is already visible with the preview. Resize immediately for
        // the result instead of leaving a clipped/empty card for 80 ms.
        void requestFit({ immediate: true }).catch(() => {});
      }
      void refreshRateBudget();
    }
  }
}

function priceCheck(overrides = {}) {
  // A newly requested item starts from its own printed gem level/quality;
  // edits only apply to the item currently being priced.
  ctx.gemLevelOverride = null;
  ctx.gemQualityOverride = null;
  ctx.gemLevelEnabled = true;
  ctx.gemQualityEnabled = true;
  ctx.gemSocketsEnabled = true;
  ctx.statsRelaxPercent = 0;
  ctx.statRelaxClicks = 0;
  ctx.genericRef = null;
  ctx.genericBusy = false;
  ctx.genericError = null;
  applyOptions(overrides);
  if (overrides.immediate) {
    // A new item supersedes whatever check is still running. The old result is
    // ignored via checkGeneration, so a stuck/old request can never leave the
    // popup permanently on "reading the new item".
    void runCheck({ force: true });
    return;
  }
  markDirty();
}

function searchNow() {
  void runCheck({ exactSelection: true, force: true });
}

function widen() {
  const current = (ctx.trade && ctx.trade.widenLevel) || 0;
  ctx.widenLevel = Math.min(4, current + 1);
  void runCheck({ exactSelection: true, force: true });
}

function relaxStats() {
  const filters = ctx.trade?.filters || [];
  if (!filters.length) return;
  const enabled = enabledFilterIds();
  const { mins: nextMins, maxs: nextMaxs, changed } = relaxFilterValues(
    filters,
    enabled,
    ctx.mins,
    ctx.maxs
  );
  if (!changed) {
    toast('No numeric stat minimums to relax.', 'error');
    return;
  }
  ctx.mins = nextMins;
  ctx.maxs = nextMaxs;
  ctx.enabledIds = [...enabled];
  ctx.statRelaxClicks = (ctx.statRelaxClicks || 0) + 1;
  ctx.statsRelaxPercent = Math.round((1 - Math.pow(0.9, ctx.statRelaxClicks)) * 100);
  void runCheck({ exactSelection: true, force: true });
}

async function loadGenericReference() {
  if (ctx.genericBusy || !ctx.trade?.item || !ctx.lastItemText) return;
  ctx.genericBusy = true;
  ctx.genericError = null;
  draw();
  try {
    const result = await window.nyxih.priceCheck({
      requestId: `${Date.now()}-${Math.random().toString(36).slice(2)}-generic-reference`,
      itemText: ctx.lastItemText,
      league: ctx.league || undefined,
      enabledIds: [],
      ignoreStats: true,
      mins: {},
      maxs: {},
      exactSelection: true,
      listingLimit: 20,
      exactBase: false,
      corruptedOnly: ctx.corruptedOnly,
      nonCorruptedOnly: ctx.nonCorruptedOnly === true
    });
    if (!result?.ok) throw new Error(result?.message || 'Generic reference search failed.');
    ctx.genericRef = {
      total: Number(result.total) || 0,
      listings: Array.isArray(result.listings) ? result.listings.slice(0, 3) : [],
      searchUrl: result.url || null
    };
  } catch (error) {
    ctx.genericError = error.message || 'Generic reference search failed.';
  } finally {
    ctx.genericBusy = false;
    draw();
  }
}

function toggleFilter(id) {
  // A rate-limited preview leaves ctx.enabledIds undefined; start from the
  // rows the preview actually rendered as enabled instead of an empty set.
  const enabled = enabledFilterIds();
  if (enabled.has(id)) enabled.delete(id);
  else enabled.add(id);
  ctx.enabledIds = [...enabled];
  const filter = (ctx.trade?.filters || []).find(
    (item) => (item.key || item.id) === id
  );
  if (isSocketedRuneFilter(filter)) {
    // A socketed rune/soul-core feeds the printed weapon/defence properties.
    // Re-run immediately so unchecking it refreshes those numbers as if that
    // socket were empty, and the following search uses the recalculated rows.
    searchNow();
    return;
  }
  markDirty();
}

function toggleSocketFilter() {
  const enabled = enabledFilterIds();
  const next = !(ctx.socketEnabled || enabled.has('socket.count'));
  ctx.socketEnabled = next;
  if (next) enabled.add('socket.count');
  else enabled.delete('socket.count');
  ctx.enabledIds = [...enabled];
  markDirty();
}

function toggleGemLevelFilter() {
  ctx.gemLevelEnabled = ctx.gemLevelEnabled === false;
  markDirty();
}

function toggleGemQualityFilter() {
  ctx.gemQualityEnabled = ctx.gemQualityEnabled === false;
  markDirty();
}

function toggleGemSocketFilter() {
  ctx.gemSocketsEnabled = ctx.gemSocketsEnabled === false;
  markDirty();
}

function enabledFilterIds() {
  if (Array.isArray(ctx.enabledIds)) return new Set(ctx.enabledIds);
  return new Set(
    (ctx.trade?.filters || []).filter((filter) => filter.enabled).map((filter) => filter.key || filter.id)
  );
}

  function toggleIlvlFilter() {
    const mins = { ...ctx.mins };
    if (Number.isFinite(mins['misc.ilvl'])) delete mins['misc.ilvl'];
    else mins['misc.ilvl'] = Number.isFinite(ctx.trade?.item?.itemLevel) ? ctx.trade.item.itemLevel : 85;
    ctx.mins = mins;
    markDirty();
  }

  function toggleQualityFilter() {
    const mins = { ...ctx.mins };
    if (Number.isFinite(mins['misc.quality'])) delete mins['misc.quality'];
    else mins['misc.quality'] = Number.isFinite(ctx.trade?.item?.quality) ? ctx.trade.item.quality : 0;
    ctx.mins = mins;
    markDirty();
  }

function toggleExactBase() {
  const current =
    ctx.exactBase === true || (ctx.exactBase === undefined && ctx.trade?.exactBase === true);
  if (!current) {
    ctx.exactBase = true;
  } else if (ctx.mode === 'base') {
    // Leaving exact-base inside base mode returns to normal stat pricing.
    const maxIlvl = ctx.maxs?.['misc.ilvl'];
    ctx.mode = 'stats';
    ctx.enabledIds = Array.isArray(ctx.savedStats) ? ctx.savedStats : undefined;
    ctx.socketEnabled = Boolean(ctx.savedSocketEnabled);
    ctx.savedSocketEnabled = false;
    ctx.mins = {};
    ctx.maxs = Number.isFinite(maxIlvl) ? { 'misc.ilvl': maxIlvl } : {};
    ctx.parts = {};
    ctx.exactBase = false;
  } else {
    ctx.exactBase = false;
  }
  markDirty();
}

function toggleLinksFilter() {
  const ids = enabledFilterIds();
  if (ids.has('socket.links')) {
    ids.delete('socket.links');
  } else {
    ids.add('socket.links');
    if (!Number.isFinite(ctx.mins['socket.links']) && Number.isFinite(ctx.trade?.item?.links)) {
      ctx.mins = { ...ctx.mins, 'socket.links': ctx.trade.item.links };
    }
  }
  ctx.enabledIds = [...ids];
  markDirty();
}

function setMin(id, value) {
  if (!Number.isFinite(value)) return;
  ctx.mins = { ...ctx.mins, [id]: Math.round(value * 100) / 100 };
  markDirtyLight();
}

function setMinLive(id, value) {
  if (!Number.isFinite(value)) return;
  ctx.mins = { ...ctx.mins, [id]: Math.round(value * 100) / 100 };
  markDirtyLight();
}

function setMax(id, value) {
  const next = { ...ctx.maxs };
  if (Number.isFinite(value)) next[id] = Math.round(value * 100) / 100;
  else next[id] = null;
  ctx.maxs = next;
  markDirtyLight();
}

function setMaxLive(id, value) {
  const next = { ...ctx.maxs };
  if (Number.isFinite(value)) next[id] = Math.round(value * 100) / 100;
  else next[id] = null;
  ctx.maxs = next;
  markDirtyLight();
}

/**
 * Search the base type with no rolled stats (Simplex Amulet and friends). Fractured
 * stats are part of the base's identity — they cannot be rerolled — so they are kept
 * unless the user turns that off.
 */
/**
 * Switch between "stats" (the item's rolled affixes) and "base" (the base type itself).
 * Base mode keeps only fractured stats: they cannot be rerolled, so they are part of
 * what the base is.
 */
function switchToBase() {
  if (ctx.mode === 'base') return;
  const filters = ctx.trade && Array.isArray(ctx.trade.filters) ? ctx.trade.filters : [];
  if (ctx.mode !== 'base') {
    ctx.savedStats = Array.isArray(ctx.enabledIds) ? [...ctx.enabledIds] : null;
    ctx.savedSocketEnabled = Boolean(ctx.socketEnabled);
  }
  ctx.mode = 'base';
  const isFractured = (filter) =>
    filter.fractured === true || /fractured/i.test(`${filter.label || ''} ${filter.display || ''}`);
  ctx.enabledIds = filters.filter(isFractured).map((filter) => filter.key || filter.id);
  const existingIlvl = ctx.mins && ctx.mins['misc.ilvl'];
  const existingMaxIlvl = ctx.maxs && ctx.maxs['misc.ilvl'];
  const itemLevel = ctx.trade && ctx.trade.item && ctx.trade.item.itemLevel;
  const ilvl = Number.isFinite(existingIlvl)
    ? existingIlvl
    : Number.isFinite(itemLevel)
      ? itemLevel
      : null;
  ctx.mins = Number.isFinite(ilvl) ? { 'misc.ilvl': ilvl } : {};
  ctx.maxs = Number.isFinite(existingMaxIlvl) ? { 'misc.ilvl': existingMaxIlvl } : {};
  ctx.parts = {};
  ctx.socketEnabled = false;
  ctx.exactBase = true;
  const item = ctx.trade && ctx.trade.item;
  if (item && item.exceptional === true && item.rarity === 'normal') {
    if (Number.isFinite(item.exceptionalQualityMin)) {
      ctx.mins = { ...ctx.mins, 'misc.quality': item.exceptionalQualityMin };
    }
    if (Number.isFinite(item.exceptionalSocketMin)) {
      ctx.socketEnabled = true;
      ctx.mins = { ...ctx.mins, 'socket.count': item.exceptionalSocketMin };
    }
  }
  // Switching mode is itself the user's search action; do not require a
  // second click on Search. Force it so it supersedes any in-flight check.
  void runCheck({ exactSelection: true, force: true });
}

function switchToStats() {
  if (ctx.mode === 'stats') return;
  const maxIlvl = ctx.maxs && ctx.maxs['misc.ilvl'];
  ctx.mode = 'stats';
  ctx.enabledIds = Array.isArray(ctx.savedStats) ? ctx.savedStats : undefined;
  ctx.socketEnabled = Boolean(ctx.savedSocketEnabled);
  ctx.savedSocketEnabled = false;
  ctx.exactBase = undefined;
  ctx.mins = {};
  ctx.maxs = Number.isFinite(maxIlvl) ? { 'misc.ilvl': maxIlvl } : {};
  ctx.parts = {};
  void runCheck({ exactSelection: true, force: true });
}

function toggleCorrupted() {
  ctx.corruptedOnly = !ctx.corruptedOnly;
  ctx.nonCorruptedOnly = false;
  markDirty();
}

function toggleNonCorrupted() {
  ctx.nonCorruptedOnly = !ctx.nonCorruptedOnly;
  if (ctx.nonCorruptedOnly) ctx.corruptedOnly = false;
  else ctx.corruptedOnly = undefined;
  markDirty();
}

function setGemOverride(kind, value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return;
  if (kind === 'level') ctx.gemLevelOverride = Math.max(1, Math.min(40, Math.round(number)));
  else if (kind === 'quality') ctx.gemQualityOverride = Math.max(0, Math.min(100, Math.round(number)));
  else return;
  markDirtyLight();
}

function pickUnique(name) {
  const value = String(name || '').trim();
  if (!value) return;
  ctx.uniqueName = value;
  markDirty();
  void runCheck({ exactSelection: true });
}

function toggleListing(id) {
  if (ctx.openListings.has(id)) ctx.openListings.delete(id);
  else ctx.openListings.add(id);
  draw();
}

function close() {
  window.nyxih.closePrice();
}

document.getElementById('btn-close').addEventListener('click', close);

document.getElementById('btn-open-trade').addEventListener('click', () => {
  if (ctx.trade && ctx.trade.url) window.nyxih.openExternal(ctx.trade.url);
});
document.getElementById('btn-open-trade-app').addEventListener('click', async () => {
  if (!ctx.trade || !ctx.trade.ok) return;
  const item = ctx.trade.item || {};
  const label = [item.name, item.baseType || item.typeLine].filter(Boolean).join(' ') || 'Price check';
  // Keep the popup's stat labels so imported Trade Search rows read exactly like
  // the rows the user ticked here (meta names are the fallback).
  const statLabels = Object.fromEntries(
    (ctx.trade.filters || [])
      .filter((filter) => filter && typeof filter.id === 'string' && filter.id)
      .map((filter) => [filter.id, filter.display || filter.text || filter.id])
  );
  try {
    const result = await window.nyxih.openInTrade({
      kind: 'item',
      queryBody: ctx.trade.queryBody || null,
      league: ctx.trade.league || ctx.league,
      label,
      statLabels
    });
    if (!result?.ok) toast(result?.message || 'Could not open in Trade Search.', 'error');
  } catch (error) {
    toast(error.message || 'Could not open in Trade Search.', 'error');
  }
});

document.getElementById('btn-widen').addEventListener('click', () => widen());

// In overlay mode every surface shares the host window. Bind on the scoped
// document instead, so Enter/Escape only act while the price surface owns focus.
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') close();
  if (event.key === 'Enter' && !event.repeat) {
    event.preventDefault();
    searchNow();
  }
});

window.addEventListener('error', (event) => {
  window.nyxih.reportError({ type: 'price-window', message: event.message, stack: event.error && event.error.stack });
});

window.nyxih.onPriceParsed((preview) => {
  if (!preview || !preview.ok || preview.requestId !== ctx.requestId) return;
  // Keep the full rerun view; don't flash the item-only re-parse.
  if (preview.itemOnly && ctx.trade?.ok && !ctx.trade.itemOnly) return;
  ctx.trade = preview;
  ctx.tradeStatus = 'idle';
  ctx.tradeError = null;
  ctx.fetchingPrices = preview.fetching === true;
  draw();
  if (!readySignaled) {
    // The item itself (or its full filter preview) is painted: open the window
    // now. Prices are still loading and will fill in when the fetch returns.
    void finishInitialPaint();
  } else if (!editingField()) {
    // The item-only first paint is already visible; grow immediately as the
    // filter rows arrive instead of waiting for the fit debounce.
    void requestFit({ immediate: true }).catch(() => {});
  }
  ensureRaritySelection(preview);
  void refreshRateBudget();
});

window.nyxih.onPriceBegin((payload) => {
  resetReadyCycle();
  ctx.rarities = undefined;
  if (payload && payload.pending) {
    ctx.fetchingPrices = true;
    ctx.trade = null;
    ctx.tradeStatus = 'loading';
    ctx.tradeStep = 'copying the hovered item';
    ctx.tradeError = '';
    root.scrollTop = 0;
    draw();
    void refreshRateBudget();
    return;
  }

  const text = payload && typeof payload.itemText === 'string' ? payload.itemText : '';
  ctx.fromOcr = Boolean(payload && payload.fromScreen);

  if (payload && payload.copyFailed) {
    // Nothing usable was copied: open the Manual builder instead of a dead error
    // card. This is the one path that starts compact and grows to content.
    ctx.trade = null;
    ctx.tradeStatus = 'idle';
    ctx.tradeError = '';
    ctx.lastItemText = '';
    ctx.manual = newManual();
    // Surface why the hotkey fell back to the manual search (e.g. Alt+S found
    // no readable tooltip in the selection) instead of opening a silent empty
    // search card.
    ctx.manual.error = (payload && payload.errorText) || '';
    ctx.manualOpen = true;
    ctx.manualFallback = true;
    ctx.fetchingPrices = false;
    draw();
    void finishInitialPaint();
    return;
  }

  // A failed auto-copy must not leave the previous item's text in place.
  ctx.manualFallback = false;
  ctx.manualReturn = false;
  ctx.lastItemText = text;
  ctx.mins = {};
  ctx.maxs = {};
  ctx.enabledIds = undefined;
  ctx.socketEnabled = false;
  ctx.nonCorruptedOnly = false;
  ctx.corruptedOnly = undefined;
  ctx.uniqueName = undefined;
  ctx.exactBase = undefined;
  ctx.mode = 'stats';
  ctx.savedStats = undefined;
  ctx.savedSocketEnabled = false;
  ctx.parts = {};
  ctx.manualOpen = false;
  ctx.manual = null;
  ctx.manualReturn = false;
  // New item: never treat this as a background refresh. Without clearing the old
  // trade the popup keeps the previous item's cards visible while the new search
  // runs, which reads as opening the wrong item.
  ctx.trade = null;
  ctx.openListings.clear();
  ctx.tradeStatus = 'loading';
  ctx.tradeStep = 'reading the new item';
  ctx.tradeError = '';
  ctx.fetchingPrices = true;
  // priceCheck(immediate) draws the loading card synchronously below, so do
  // not rebuild the DOM twice before the first frame.
  // A new item is not a filter tweak: run immediately and show the full loading
  // state instead of the debounced background refresh.
  priceCheck({ itemText: text, enabledIds: undefined, mins: {}, maxs: {}, widenLevel: 0, listingLimit: 20, immediate: true });
  // Readiness is signalled once the parsed preview (or first result) is painted
  // and fitted; see finishInitialPaint(). No loading card is shown first.
  void refreshRateBudget();
});

function editingField() {
  const active = document.activeElement;
  return Boolean(active && root.contains(active) && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName));
}

window.nyxih.onState((state) => {
  const previousGame = ctx.state && ctx.state.settings && ctx.state.settings.gameProfile;
  const nextGame = state && state.settings && state.settings.gameProfile;
  const gameChanged = Boolean(previousGame && nextGame && previousGame !== nextGame);
  const previousLeague =
    (ctx.state && ctx.state.settings && ctx.state.settings.trade && ctx.state.settings.trade.league) || '';
  const nextLeague =
    (state && state.settings && state.settings.trade && state.settings.trade.league) || '';
  if (previousGame && nextGame && previousGame !== nextGame) {
    leagueListPromise = null;
    ctx.league = '';
    ctx.manualOpen = false;
    ctx.manualFallback = false;
    ctx.manual = null;
    ctx.trade = null;
    ctx.tradeStatus = 'idle';
    ctx.lastItemText = '';
    ctx.rarities = undefined;
  }
  ctx.state = state;
  // A state broadcast arrives on every game-focus/presence/campaign update. The
  // compact price card only renders game profile, league and its own result;
  // theme changes are applied directly to CSS variables by the preload. Redraw
  // only when a rendered value changed, and never while a field is focused
  // (that dropped caret/focus in the manual builder).
  if (!gameChanged && previousLeague === nextLeague) return;
  if (editingField()) return;
  draw();
});

window.nyxih.onPriceReset?.(() => {
  // The popup is closing; release the parsed item and listing objects. The next
  // price check rebuilds everything from its begin event.
  resetReadyCycle();
  ctx.fetchingPrices = false;
  ctx.trade = null;
  ctx.lastItemText = '';
  ctx.rarities = undefined;
  ctx.openListings.clear();
  updateTopItemName();
});

window.nyxih
  .getState()
  .then((state) => {
    ctx.state = state;
    draw();
    startRateBudgetWatch();
  })
  .catch((error) => {
    window.nyxih.reportError({ type: 'price-window-boot', message: error.message });
    startRateBudgetWatch();
  });
