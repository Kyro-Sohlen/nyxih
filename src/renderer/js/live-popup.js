'use strict';

const COMPACT_ROWS = 3;
const popup = document.getElementById('live-popup');
const dragSurface = document.querySelector('.lp-head');
const labelEl = document.getElementById('lp-label');
const rowsEl = document.getElementById('lp-rows');
const footEl = document.getElementById('lp-foot');
const countEl = document.getElementById('lp-count');
const expandBtn = document.getElementById('lp-expand');
const backTopBtn = document.getElementById('lp-backtop');
const collapseBtn = document.getElementById('lp-collapse');
const soundBtn = document.getElementById('lp-sound');
const tradeBtn = document.getElementById('lp-trade');
const stopBtn = document.getElementById('lp-stop');
const hideBtn = document.getElementById('lp-hide');

let state = {
  watch: null,
  recent: [],
  expanded: false,
  settings: { sound: true, popup: true }
};
let previousIds = new Set();
let renderedIds = [];
let renderedExpanded = false;

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function statusClass(status) {
  if (['connecting', 'searching', 'waiting', 'error', 'login-required', 'idle'].includes(status)) {
    return status;
  }
  if (status === 'rate-limited') return 'error';
  return 'idle';
}

function emptyText(watch) {
  const status = watch?.status;
  if (status === 'connecting') return 'Connecting to live search…';
  if (status === 'waiting') return 'Reconnecting…';
  if (status === 'login-required') return 'Login required — open Trade';
  if (status === 'rate-limited') return 'Rate limited — open Trade';
  if (status === 'error') return watch?.message || 'Live disconnected — open Trade';
  if (status === 'searching') return 'Waiting for new listings…';
  return 'No live search.';
}

function canExpand() {
  return state.recent.length > COMPACT_ROWS;
}

function isExpanded() {
  return Boolean(state.expanded) && canExpand();
}

function visibleRows() {
  return isExpanded() ? state.recent : state.recent.slice(0, COMPACT_ROWS);
}

function priceMarkup(row) {
  if (!Number.isFinite(row.priceAmount)) return '<span class="lp-price">—</span>';
  const title = esc(row.priceTitle || `${row.priceAmount} ${row.priceCurrency}`);
  if (row.priceIcon) {
    return `<span class="lp-price" title="${title}">${esc(row.priceAmount)}<img class="lp-coin" src="${esc(row.priceIcon)}" alt="" loading="lazy" /></span>`;
  }
  return `<span class="lp-price" title="${title}">${esc(row.priceAmount)} ${esc(row.priceShort || row.priceCurrency)}</span>`;
}

function rowMarkup(row, isNew) {
  const id = String(row.id || '');
  return `<div class="lp-row${isNew ? ' is-new' : ''}" role="listitem" data-row-id="${esc(id)}">
    <span class="lp-name" title="${esc(`${row.title}${row.subtitle ? ` — ${row.subtitle}` : ''}`)}">${esc(row.title)}</span>
    ${priceMarkup(row)}
    <button class="lp-open" type="button" data-open-id="${esc(id)}">Open in trade</button>
  </div>`;
}

function captureScrollAnchor() {
  if (rowsEl.scrollTop <= 4) return null;
  const top = rowsEl.getBoundingClientRect().top;
  const rows = [...rowsEl.querySelectorAll('[data-row-id]')];
  const first = rows.find((row) => row.getBoundingClientRect().bottom > top + 1);
  if (!first) return null;
  return {
    id: first.dataset.rowId,
    offset: first.getBoundingClientRect().top - top
  };
}

function restoreScrollAnchor(anchor, wasAtTop, expanded) {
  if (!expanded || wasAtTop || !anchor) {
    rowsEl.scrollTop = 0;
    return;
  }
  const row = [...rowsEl.querySelectorAll('[data-row-id]')].find(
    (entry) => entry.dataset.rowId === anchor.id
  );
  if (!row) {
    rowsEl.scrollTop = 0;
    return;
  }
  const newOffset = row.getBoundingClientRect().top - rowsEl.getBoundingClientRect().top;
  rowsEl.scrollTop = Math.max(0, rowsEl.scrollTop + (newOffset - anchor.offset));
}

function updateChrome() {
  const watch = state.watch || null;
  const expanded = isExpanded();
  const expandable = canExpand();
  const sound = state.settings?.sound !== false;
  popup.dataset.status = statusClass(watch?.status || 'idle');
  popup.dataset.expanded = expanded ? 'true' : 'false';
  popup.classList.toggle('is-expanded', expanded);
  popup.classList.toggle('is-expandable', expandable);
  const label = watch?.label ? `Live · ${watch.label}` : 'Live';
  labelEl.textContent = label;
  labelEl.title = watch
    ? `${label}${watch.league ? ` · ${watch.league}` : ''}${watch.message ? ` — ${watch.message}` : ''}`
    : 'Live Search';
  soundBtn.classList.toggle('is-off', !sound);
  soundBtn.setAttribute('aria-pressed', sound ? 'true' : 'false');
  soundBtn.title = sound ? 'Sound on' : 'Sound off';
  stopBtn.disabled = !watch;
  stopBtn.style.opacity = watch ? '' : '0.45';
  expandBtn.hidden = !expandable;
  expandBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  expandBtn.title = expanded ? 'Show fewer hits' : `Show all ${state.recent.length} hits`;
  expandBtn.setAttribute('aria-label', expanded ? 'Show fewer hits' : `Show all ${state.recent.length} hits`);
  footEl.hidden = !expanded;
  if (expanded) {
    countEl.textContent = `${state.recent.length} hit${state.recent.length === 1 ? '' : 's'} · newest first`;
  }
  rowsEl.title = !expanded && expandable ? 'Click to show all hits' : '';
}

function render() {
  const watch = state.watch || null;
  const expanded = isExpanded();
  const rows = visibleRows();
  const nextIds = rows.map((row) => String(row.id || ''));
  const allIds = state.recent.map((row) => String(row.id || ''));
  const nextKey = nextIds.join('\u0001');
  const currentKey = renderedIds.join('\u0001');
  const atTop = rowsEl.scrollTop <= 4;
  const previouslyExpanded = renderedExpanded;

  updateChrome();

  if (!rows.length) {
    renderedIds = [];
    renderedExpanded = expanded;
    previousIds = new Set();
    rowsEl.innerHTML = `<div class="lp-row lp-empty" role="listitem">${esc(emptyText(watch))}</div>`;
    rowsEl.scrollTop = 0;
    return;
  }

  if (expanded === renderedExpanded && nextKey === currentKey && renderedIds.length) {
    // Status/sound updates do not need to rebuild rows (and must not disturb a
    // scroll gesture in progress).
    previousIds = new Set(allIds);
    return;
  }

  // A new hit arriving while the user is scrolled down is inserted above the
  // viewport. Keep the row they are reading exactly where it was: no jump to
  // the top, and no full rebuild that would interrupt wheel/scroll momentum.
  if (
    expanded &&
    previouslyExpanded &&
    renderedIds.length &&
    nextIds.length > renderedIds.length &&
    nextIds.slice(nextIds.length - renderedIds.length).every((id, index) => id === renderedIds[index])
  ) {
    const extra = nextIds.length - renderedIds.length;
    const prefix = rows.slice(0, extra);
    const anchor = atTop ? null : captureScrollAnchor();
    rowsEl.querySelectorAll('.lp-row.is-new').forEach((entry) => entry.classList.remove('is-new'));
    const newHtml = prefix.map((row) => rowMarkup(row, !previousIds.has(String(row.id || '')))).join('');
    rowsEl.insertAdjacentHTML('afterbegin', newHtml);
    renderedIds = nextIds;
    renderedExpanded = expanded;
    previousIds = new Set(allIds);
    restoreScrollAnchor(anchor, atTop, expanded);
    return;
  }

  const anchor = expanded && previouslyExpanded && !atTop ? captureScrollAnchor() : null;
  rowsEl.innerHTML = rows.map((row) => rowMarkup(row, !previousIds.has(String(row.id || '')))).join('');
  renderedIds = nextIds;
  renderedExpanded = expanded;
  previousIds = new Set(allIds);
  if (!expanded) {
    rowsEl.scrollTop = 0;
  } else if (!previouslyExpanded) {
    rowsEl.scrollTop = 0;
  } else {
    restoreScrollAnchor(anchor, atTop, expanded);
  }
}

function applyState(next) {
  if (!next || typeof next !== 'object') return;
  state = {
    watch: next.watch || null,
    recent: Array.isArray(next.recent) ? next.recent : [],
    expanded: Boolean(next.expanded),
    settings: {
      sound: next.settings?.sound !== false,
      popup: next.settings?.popup !== false
    }
  };
  render();
}

async function refresh() {
  try {
    applyState(await window.nyxih.livePopupState());
  } catch {
    /* state arrives via event too */
  }
}

async function setExpanded(next) {
  if (next === isExpanded()) return;
  try {
    const result = await window.nyxih.livePopupSetExpanded?.(next);
    if (result && typeof result.expanded === 'boolean' && result.expanded !== state.expanded) {
      state = { ...state, expanded: result.expanded };
      render();
    }
  } catch {
    /* keep current view if the IPC bridge is unavailable */
  }
}

if (window.nyxih.onLivePopupState) {
  window.nyxih.onLivePopupState((next) => applyState(next));
}

soundBtn.addEventListener('click', async () => {
  const next = !(state.settings?.sound !== false);
  try {
    const settings = await window.nyxih.livePopupSetSound(next);
    applyState({ ...state, settings: { ...state.settings, ...(settings || { sound: next }) } });
  } catch {
    /* keep current */
  }
});
tradeBtn.addEventListener('click', () => { void window.nyxih.livePopupOpenTrade(); });
stopBtn.addEventListener('click', () => { void window.nyxih.livePopupStop(); });
hideBtn.addEventListener('click', () => {
  state = { ...state, settings: { ...state.settings, popup: false } };
  void window.nyxih.livePopupHide();
});
expandBtn.addEventListener('click', () => { void setExpanded(!isExpanded()); });
collapseBtn.addEventListener('click', () => { void setExpanded(false); });
backTopBtn.addEventListener('click', () => { rowsEl.scrollTop = 0; });

rowsEl.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-open-id]');
  if (!button) return;
  const listingId = button.dataset.openId || '';
  if (!listingId) return;
  void window.nyxih.livePopupOpenListing({ listingId });
});

// Clicking the compact panel (including the rows, not just the chevron) opens
// the full scrollable hit list. Expanded clicks stay put so reading/scrolling
// is not interrupted; use the chevron or Show less to collapse.
popup.addEventListener('click', (event) => {
  if (event.target.closest?.('button, .lp-head, a, input')) return;
  if (!isExpanded() && canExpand()) void setExpanded(true);
});

// Custom drag: pointer coordinates are relayed to main so the live window stays
// game-owned and the whole header (except its buttons) moves it.
let drag = null;
dragSurface.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  if (event.target.closest?.('button, a, input')) return;
  event.preventDefault();
  drag = { id: event.pointerId };
  try { dragSurface.setPointerCapture?.(event.pointerId); } catch { /* ignore */ }
  window.nyxih.livePopupDrag({ phase: 'start', x: event.screenX, y: event.screenY });
});
dragSurface.addEventListener('pointermove', (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  window.nyxih.livePopupDrag({ phase: 'move', x: event.screenX, y: event.screenY });
});
const endDrag = (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  drag = null;
  try { dragSurface.releasePointerCapture?.(event.pointerId); } catch { /* ignore */ }
  window.nyxih.livePopupDrag({ phase: 'end', x: event.screenX, y: event.screenY });
};
dragSurface.addEventListener('pointerup', endDrag);
dragSurface.addEventListener('pointercancel', endDrag);

void refresh();
