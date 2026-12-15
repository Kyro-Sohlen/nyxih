'use strict';

const popup = document.getElementById('live-popup');
const dragHandle = document.getElementById('lp-drag');
const labelEl = document.getElementById('lp-label');
const rowsEl = document.getElementById('lp-rows');
const soundBtn = document.getElementById('lp-sound');
const tradeBtn = document.getElementById('lp-trade');
const stopBtn = document.getElementById('lp-stop');
const hideBtn = document.getElementById('lp-hide');

let state = {
  watch: null,
  recent: [],
  settings: { sound: true, popup: true }
};
let previousIds = new Set();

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

function priceMarkup(row) {
  if (!Number.isFinite(row.priceAmount)) return '<span class="lp-price">—</span>';
  const title = esc(row.priceTitle || `${row.priceAmount} ${row.priceCurrency}`);
  if (row.priceIcon) {
    return `<span class="lp-price" title="${title}">${esc(row.priceAmount)}<img class="lp-coin" src="${esc(row.priceIcon)}" alt="" loading="lazy" /></span>`;
  }
  return `<span class="lp-price" title="${title}">${esc(row.priceAmount)} ${esc(row.priceShort || row.priceCurrency)}</span>`;
}

function render() {
  const watch = state.watch || null;
  const recent = Array.isArray(state.recent) ? state.recent.slice(0, 3) : [];
  const sound = state.settings?.sound !== false;
  const status = statusClass(watch?.status || 'idle');
  popup.dataset.status = status;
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
  const currentIds = new Set();
  if (!recent.length) {
    rowsEl.innerHTML = `<div class="lp-row lp-empty" role="listitem">${esc(emptyText(watch))}</div>`;
    previousIds = currentIds;
    return;
  }
  rowsEl.innerHTML = recent.map((row) => {
    const id = String(row.id || '');
    if (id) currentIds.add(id);
    const isNew = id && !previousIds.has(id);
    return `<div class="lp-row${isNew ? ' is-new' : ''}" role="listitem">
      <span class="lp-name" title="${esc(`${row.title}${row.subtitle ? ` — ${row.subtitle}` : ''}`)}">${esc(row.title)}</span>
      ${priceMarkup(row)}
      <button class="lp-open" type="button" data-open-id="${esc(id)}">Open in trade</button>
    </div>`;
  }).join('');
  previousIds = currentIds;
}

function applyState(next) {
  if (!next || typeof next !== 'object') return;
  state = {
    watch: next.watch || null,
    recent: Array.isArray(next.recent) ? next.recent.slice(0, 3) : [],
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
rowsEl.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-open-id]');
  if (!button) return;
  const listingId = button.dataset.openId || '';
  if (!listingId) return;
  void window.nyxih.livePopupOpenListing({ listingId });
});

// Custom drag: the popup is a non-activating game-owned window, so pointer
// coordinates are relayed to main (same pattern as the lens).
let drag = null;
dragHandle.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  drag = { id: event.pointerId };
  dragHandle.setPointerCapture?.(event.pointerId);
  window.nyxih.livePopupDrag({ phase: 'start', x: event.screenX, y: event.screenY });
});
dragHandle.addEventListener('pointermove', (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  window.nyxih.livePopupDrag({ phase: 'move', x: event.screenX, y: event.screenY });
});
const endDrag = (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  drag = null;
  try { dragHandle.releasePointerCapture?.(event.pointerId); } catch { /* ignore */ }
  window.nyxih.livePopupDrag({ phase: 'end', x: event.screenX, y: event.screenY });
};
dragHandle.addEventListener('pointerup', endDrag);
dragHandle.addEventListener('pointercancel', endDrag);

void refresh();
