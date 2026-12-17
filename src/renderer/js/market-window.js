'use strict';

const FAV_KEY = 'nyxih.market.favorites';
const PAIR_KEY = 'nyxih.market.pair';
const state = { data: null, loading: false, error: '', item: '', query: '', have: '', want: '', expandedId: '', range: '12h', sortMode: 'common' };

try {
  const savedPair = JSON.parse(localStorage.getItem(PAIR_KEY) || '{}');
  if (savedPair && typeof savedPair === 'object') {
    state.have = String(savedPair.have || '');
    state.want = String(savedPair.want || '');
  }
} catch {
  /* ignore */
}

function savePair() {
  try { localStorage.setItem(PAIR_KEY, JSON.stringify({ have: state.have, want: state.want })); } catch { /* ignore */ }
}

// The exchange API reports `rate` as "to per 1 from": 1 from = rate to.
// The palette shows the pair itself, so the integer ratio is from:to:
//   1 Divine = 250 Exalted      -> rate 250    -> "1:250"
//   1 Exalted = 0.0333 Divine   -> rate 0.0333 -> "30:1"
//   1 Chaos = 900 Verisium      -> rate 900    -> "1:900"
//   1 Verisium = 0.02 Exalted   -> rate 0.02   -> "50:1"
// The search caps the "from" side at 500 and keeps the cleanest fit within
// tolerance, so rounded rates land on the exact ratio (0.0333 -> 30:1) while
// rates with no clean fit fall back to the numeric rate instead of inventing
// a huge or zero-denominator ratio.
// Kept as a pure function: test/market-ratio.test.mjs evaluates this block.
// --- exchange ratio helpers ---
function pairRatio(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return '';
  let best = null;
  for (let fromAmount = 1; fromAmount <= 500; fromAmount += 1) {
    const toAmount = Math.round(number * fromAmount);
    if (toAmount < 1) continue;
    const error = Math.abs(toAmount / fromAmount - number);
    if (error > Math.max(0.0004, number * 0.00015)) continue;
    if (!best || error < best.error - 1e-12) {
      best = { fromAmount, toAmount, error };
    }
  }
  if (!best) return '';
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const divisor = gcd(best.fromAmount, best.toAmount);
  return `${best.fromAmount / divisor}:${best.toAmount / divisor}`;
}
// --- /exchange ratio helpers ---

let openSelect = null;
function closeOpenSelect() {
  if (!openSelect) return;
  openSelect.menu.hidden = true;
  openSelect = null;
}
function enhanceSelect(select) {
  if (!select || select.dataset.nyxihSelect === '1') return;
  select.dataset.nyxihSelect = '1';
  const wrap = document.createElement('div');
  wrap.className = 'market-select';
  select.parentNode.insertBefore(wrap, select);
  select.style.display = 'none';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'market-select-button';
  const menu = document.createElement('div');
  menu.className = 'market-select-menu';
  menu.hidden = true;
  wrap.append(select, button, menu);
  const sync = () => {
    const chosen = select.selectedOptions[0];
    button.textContent = chosen ? chosen.text : 'Any';
    menu.innerHTML = [...select.options].map((option) => `<button type="button" class="market-select-option ${option.value === select.value ? 'is-selected' : ''}" data-value="${esc(option.value)}">${esc(option.text)}</button>`).join('');
    menu.querySelectorAll('[data-value]').forEach((item) => item.addEventListener('click', () => {
      select.value = item.dataset.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      sync();
      closeOpenSelect();
    }));
  };
  select._nyxihSync = sync;
  button.addEventListener('click', () => {
    if (openSelect && openSelect.menu === menu) { closeOpenSelect(); return; }
    closeOpenSelect();
    const rect = button.getBoundingClientRect();
    menu.style.left = `${rect.left}px`;
    menu.style.top = `${Math.min(rect.bottom + 3, window.innerHeight - 4 - 260)}px`;
    menu.style.width = `${Math.max(rect.width, 160)}px`;
    menu.hidden = false;
    openSelect = { wrap, menu };
  });
  sync();
}
document.addEventListener('mousedown', (event) => {
  if (openSelect && !openSelect.wrap.contains(event.target)) closeOpenSelect();
}, true);

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function favorites() {
  try { const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); return Array.isArray(raw) ? raw : []; } catch { return []; }
}
function saveFavorites(list) {
  localStorage.setItem(FAV_KEY, JSON.stringify([...new Set(list)]));
  window.dispatchEvent(new CustomEvent('nyxih:market-favorites'));
}
function toggleFavorite(id) {
  const list = favorites();
  const next = list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
  saveFavorites(next);
  window.nyxih.closeMarketFavorites?.();
  renderFavorites();
  renderList();
}

function renderFavorites() {
  const box = document.getElementById('market-fav-list');
  if (!box) return;
  if (!state.data) {
    box.innerHTML = '<div class="market-fav-empty">—</div>';
    return;
  }
  const ids = favorites();
  const rows = ids.map((id) => state.data.rows.find((row) => row.id === id)).filter(Boolean);
  if (!rows.length) {
    box.innerHTML = '<div class="market-fav-empty">No favourite pairs yet.</div>';
    return;
  }
  box.innerHTML = rows.map((row) => `<div class="market-fav-row" data-fav-id="${esc(row.id)}">
    <button class="market-fav-pick" type="button" data-fav-have="${esc(row.fromName)}" data-fav-want="${esc(row.toName)}" title="${esc(row.fromName)} → ${esc(row.toName)} · 1 = ${esc(rate(row.rate))} ${esc(row.toName)}${pairRatio(row.rate) ? ` · ${esc(pairRatio(row.rate))}` : ''}">
      <span class="market-fav-icons">${icon(row.fromIcon, row.fromName)}<span>›</span>${icon(row.toIcon, row.toName)}</span>
      <span class="market-fav-rate">${esc(pairRatio(row.rate) || rate(row.rate))}</span>
    </button>
    <button class="market-fav-remove" type="button" data-fav-remove="${esc(row.id)}" title="Remove favourite">×</button>
  </div>`).join('');
  box.querySelectorAll('[data-fav-have]').forEach((button) => button.addEventListener('click', () => {
    state.item = '';
    state.have = button.dataset.favHave;
    state.want = button.dataset.favWant;
    savePair();
    syncPairInputs();
    renderItems();
    renderList();
  }));
  box.querySelectorAll('[data-fav-remove]').forEach((button) => button.addEventListener('click', () => toggleFavorite(button.dataset.favRemove)));
}
function sparkline(values, width = 82, height = 22) {
  const points = values.filter((value) => Number.isFinite(value));
  if (points.length < 2) return '<span class="market-faint">—</span>';
  const min = Math.min(...points); const max = Math.max(...points); const span = max - min || 1;
  const step = width / Math.max(1, points.length - 1);
  const path = points.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)} ${(height - ((v - min) / span) * (height - 3) - 1.5).toFixed(1)}`).join(' ');
  const up = points[points.length - 1] >= points[0];
  return `<svg class="market-spark ${up ? 'is-up' : 'is-down'}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><path d="${path}" /></svg>`;
}
function rate(value) {
  if (!Number.isFinite(value)) return '—';
  return value >= 10 ? value.toFixed(1) : value >= 1 ? value.toFixed(2) : value.toFixed(4);
}
function icon(url, name) {
  if (url) return `<img src="${esc(url)}" alt="" />`;
  return `<span class="market-icon-fallback" title="${esc(name || '')}">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 8l7 13 7-13-7-5Z" /><path d="m5 8 7 4 7-4M12 12v9" /></svg>
  </span>`;
}

function items() {
  const map = new Map();
  for (const row of state.data?.rows || []) {
    for (const [name, iconUrl, volume] of [[row.fromName, row.fromIcon, row.volume], [row.toName, row.toIcon, row.volume]]) {
      const entry = map.get(name) || { name, icon: iconUrl, volume: 0 };
      entry.volume += Number(volume) || 0;
      if (!entry.icon && iconUrl) entry.icon = iconUrl;
      map.set(name, entry);
    }
  }
  return [...map.values()].sort((a, b) => b.volume - a.volume || a.name.localeCompare(b.name));
}

function syncPairInputs() {
  document.getElementById('market-have-input').value = state.have;
  document.getElementById('market-want-input').value = state.want;
}

let comboOpen = null;
function closeCombo() {
  if (!comboOpen) return;
  comboOpen.menu.hidden = true;
  comboOpen = null;
}
function showCombo(side) {
  if (!state.data) return;
  const input = document.getElementById(side === 'have' ? 'market-have-input' : 'market-want-input');
  const menu = document.getElementById(side === 'have' ? 'market-have-menu' : 'market-want-menu');
  const query = input.value.trim().toLowerCase();
  const matches = items()
    .filter((entry) => !query || entry.name.toLowerCase().includes(query))
    .slice(0, 60);
  menu.innerHTML = `<button type="button" class="market-select-option ${state[side] ? '' : 'is-selected'}" data-value="">Any</button>` +
    matches.map((entry) => `<button type="button" class="market-select-option" data-value="${esc(entry.name)}">${esc(entry.name)}</button>`).join('');
  const rect = input.getBoundingClientRect();
  menu.style.left = `${Math.max(4, rect.left)}px`;
  menu.style.top = `${Math.min(rect.bottom + 3, window.innerHeight - 4 - 260)}px`;
  menu.style.width = `${Math.max(rect.width, 190)}px`;
  menu.hidden = false;
  comboOpen = { menu };
  menu.querySelectorAll('[data-value]').forEach((option) => option.addEventListener('click', () => {
    state.item = '';
    state[side] = option.dataset.value;
    input.value = state[side];
    savePair();
    renderItems();
    renderList();
    closeCombo();
  }));
}
function setupCombos() {
  for (const side of ['have', 'want']) {
    const input = document.getElementById(side === 'have' ? 'market-have-input' : 'market-want-input');
    input.addEventListener('focus', () => showCombo(side));
    input.addEventListener('input', () => {
      if (state[side] && input.value !== state[side]) {
        state[side] = '';
        savePair();
        renderList();
      }
      showCombo(side);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const options = [...document.querySelectorAll(`#market-${side}-menu [data-value]`)];
        const typed = input.value.trim().toLowerCase();
        const match = options.find((option) => option.dataset.value && option.dataset.value.toLowerCase() === typed)
          || options.find((option) => option.dataset.value && option.dataset.value.toLowerCase().includes(typed))
          || options[0];
        if (match) match.click();
      }
    });
  }
  document.addEventListener('mousedown', (event) => {
    if (comboOpen && !event.target.closest('.market-combo')) closeCombo();
  }, true);
}

function renderItems() {
  const box = document.getElementById('market-items');
  if (!state.data) { box.innerHTML = '<div class="market-empty">Loading…</div>'; return; }
  const query = state.query.toLowerCase();
  const list = items().filter((entry) => entry.name.toLowerCase().includes(query));
  box.innerHTML = `<button class="market-item ${state.item ? '' : 'is-active'}" data-item="" type="button"><span class="market-icon-fallback">∗</span>All items</button>` +
    list.map((entry) => `<button class="market-item ${state.item === entry.name ? 'is-active' : ''}" data-item="${esc(entry.name)}" type="button">${icon(entry.icon, entry.name)}<span>${esc(entry.name)}</span></button>`).join('');
  box.querySelectorAll('[data-item]').forEach((button) => button.addEventListener('click', () => {
    state.item = button.dataset.item;
    state.have = '';
    state.want = '';
    savePair();
    syncPairInputs();
    renderItems();
    renderList();
  }));
}

function historyGraph(row) {
  const width = 760;
  const height = 148;
  const pad = 18;
  const values = row.history.map((value, index) => ({ value, index })).filter((point) => Number.isFinite(point.value));
  if (values.length < 2) return '<div class="market-history-empty">Not enough hourly points for a history graph.</div>';
  const min = Math.min(...values.map((point) => point.value));
  const max = Math.max(...values.map((point) => point.value));
  const span = max - min || Math.max(max * 0.01, 1);
  const xFor = (index) => pad + (index / Math.max(1, row.history.length - 1)) * (width - pad * 2);
  const yFor = (value) => pad + (1 - (value - min) / span) * (height - pad * 2);
  const line = values.map((point, i) => `${i === 0 ? 'M' : 'L'}${xFor(point.index).toFixed(1)} ${yFor(point.value).toFixed(1)}`).join(' ');
  const area = `${line} L${xFor(values[values.length - 1].index).toFixed(1)} ${height - pad} L${xFor(values[0].index).toFixed(1)} ${height - pad} Z`;
  const up = values[values.length - 1].value >= values[0].value;
  const latest = values[values.length - 1];
  const change = Number(row.change) || 0;
  const changeClass = change > 0.05 ? 'is-up' : change < -0.05 ? 'is-down' : 'is-flat';
  return `<div class="market-history">
    <div class="market-history-head">
      <strong>${esc(row.fromName)} → ${esc(row.toName)}</strong>
      <span>${esc(state.data?.rangeLabel || '12h')}</span>
      <span class="${changeClass}">${change > 0 ? '+' : ''}${change.toFixed(1)}%</span>
      <span class="market-history-now">1 = ${esc(rate(row.rate))} ${esc(row.toName)}${pairRatio(row.rate) ? ` · ${esc(pairRatio(row.rate))}` : ''}</span>
    </div>
    <svg class="market-history-chart ${up ? 'is-up' : 'is-down'}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">
      <line x1="${pad}" y1="${yFor(max)}" x2="${width - pad}" y2="${yFor(max)}" class="market-history-grid" />
      <line x1="${pad}" y1="${yFor(min)}" x2="${width - pad}" y2="${yFor(min)}" class="market-history-grid" />
      <path d="${area}" class="market-history-area" />
      <path d="${line}" class="market-history-line" />
      <circle cx="${xFor(latest.index)}" cy="${yFor(latest.value)}" r="3" class="market-history-dot" />
    </svg>
    <div class="market-history-foot">
      <span>Low ${esc(rate(min))}</span>
      <span>High ${esc(rate(max))}</span>
      <span>Volume ${Number(row.volume || 0).toLocaleString()}</span>
      ${pairRatio(row.rate) ? `<span>${esc(pairRatio(row.rate))}</span>` : ''}
    </div>
  </div>`;
}

function renderList() {
  const list = document.getElementById('market-list');
  const count = document.getElementById('market-count');
  if (!state.data) { list.innerHTML = `<div class="market-empty">${esc(state.error || 'Loading hourly exchange data…')}</div>`; return; }
  const favs = favorites();
  const hasPairFilter = Boolean(state.have || state.want);
  let rows = state.data.rows;
  if (hasPairFilter) {
    if (state.have) rows = rows.filter((row) => row.fromName === state.have);
    if (state.want) rows = rows.filter((row) => row.toName === state.want);
  } else if (state.item) {
    rows = rows.filter((row) => row.fromName === state.item || row.toName === state.item);
  }
  rows = [...rows].sort((a, b) => {
    if (state.sortMode === 'active') {
      return (Number(b.latestVolume) || 0) - (Number(a.latestVolume) || 0) || b.volume - a.volume;
    }
    return b.volume - a.volume || b.rate - a.rate;
  });
  if (state.sortMode === 'active') rows = rows.slice(0, 20);
  count.textContent = state.sortMode === 'active' ? `top ${rows.length} active` : `${rows.length} pairs`;
  if (!rows.length) { list.innerHTML = '<div class="market-empty">No pairs for this item.</div>'; return; }
  list.innerHTML = rows.map((row) => {
    const change = Number(row.change) || 0;
    const cls = change > 0.05 ? 'is-up' : change < -0.05 ? 'is-down' : 'is-flat';
    const expanded = state.expandedId === row.id;
    return `<div class="market-row ${expanded ? 'is-expanded' : ''}" data-row="${esc(row.id)}" tabindex="0" role="button">
      <div class="market-pair"><span class="market-pair-icons">${icon(row.fromIcon, row.fromName)}<span class="market-pair-arrow">›</span>${icon(row.toIcon, row.toName)}</span><div class="market-pair-copy"><strong>${esc(row.fromName)}</strong><span>1 = ${esc(rate(row.rate))} ${esc(row.toName)}${pairRatio(row.rate) ? ` · <b class="market-ratio">${esc(pairRatio(row.rate))}</b>` : ''}</span></div></div>
      <div class="market-trend">${sparkline(row.history)}<span class="market-change ${cls}">${change > 0 ? '+' : ''}${change.toFixed(1)}%</span></div>
      <span class="market-volume">${Number(row.volume || 0).toLocaleString()}</span>
      <button class="market-star ${favs.includes(row.id) ? 'is-fav' : ''}" data-fav="${esc(row.id)}" type="button" title="Favourite pair">${favs.includes(row.id) ? '★' : '☆'}</button>
    </div>${expanded ? historyGraph(row) : ''}`;
  }).join('');
  list.querySelectorAll('[data-fav]').forEach((button) => button.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleFavorite(button.dataset.fav);
  }));
  list.querySelectorAll('[data-row]').forEach((row) => {
    const toggle = () => {
      state.expandedId = state.expandedId === row.dataset.row ? '' : row.dataset.row;
      renderList();
    };
    row.addEventListener('click', (event) => {
      if (event.target.closest('[data-fav]')) return;
      toggle();
    });
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggle();
      }
    });
  });
}

function syncModeButtons() {
  document.getElementById('market-clear-pair')?.classList.toggle('is-mode-active', state.sortMode === 'common');
  document.getElementById('market-active')?.classList.toggle('is-mode-active', state.sortMode === 'active');
}

function syncRangeButtons() {
  document.querySelectorAll('#market-ranges [data-range]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.range === state.range);
    button.disabled = state.loading;
  });
  const note = document.getElementById('market-range-note');
  if (note) {
    note.textContent = state.loading
      ? 'loading…'
      : state.range === '3d' ? 'sampled 4h' : state.range === '1w' ? 'sampled 6h' : 'hourly';
  }
  const list = document.getElementById('market-list');
  if (list) list.classList.toggle('is-loading', state.loading);
}

async function load(force = false, nextRange = state.range) {
  if (state.loading) return;
  if (state.data && !force && nextRange === state.range) return;
  state.range = nextRange;
  state.loading = true;
  state.error = '';
  syncRangeButtons();
  try {
    state.data = await window.nyxih.marketData({ range: state.range });
    state.range = state.data.range || state.range;
    state.item = '';
    document.getElementById('market-league').textContent = state.data.league || '—';
    document.getElementById('market-range-note').textContent = state.data.stepHours > 1
      ? `sampled ${state.data.stepHours}h`
      : 'hourly';
    syncPairInputs();
    renderItems();
    renderFavorites();
    renderList();
    window.nyxih.closeMarketFavorites?.();
  } catch (error) {
    state.error = error?.message || 'Could not load market data.';
    renderList();
  } finally {
    state.loading = false;
    syncRangeButtons();
  }
}

let initialized = false;
function init() {
  if (initialized) return;
  initialized = true;
  document.getElementById('market-close').addEventListener('click', () => window.nyxih.closeMarket());
  document.getElementById('market-trader').addEventListener('click', () => window.nyxih.openTrader());
  document.getElementById('market-refresh').addEventListener('click', () => load(true));
  setupCombos();
  document.getElementById('market-swap').addEventListener('click', () => {
    [state.have, state.want] = [state.want, state.have];
    savePair();
    syncPairInputs();
    renderList();
  });
  document.getElementById('market-clear-pair').addEventListener('click', () => {
    state.have = '';
    state.want = '';
    state.item = '';
    state.sortMode = 'common';
    savePair();
    syncPairInputs();
    renderItems();
    syncModeButtons();
    renderList();
  });
  document.getElementById('market-active').addEventListener('click', () => {
    state.have = '';
    state.want = '';
    state.item = '';
    state.sortMode = 'active';
    savePair();
    syncPairInputs();
    renderItems();
    syncModeButtons();
    renderList();
  });
  document.getElementById('market-filter').addEventListener('input', (event) => {
    state.query = event.target.value;
    renderItems();
  });
  document.querySelectorAll('#market-ranges [data-range]').forEach((button) => {
    button.addEventListener('click', () => load(true, button.dataset.range));
  });
  syncRangeButtons();
  syncModeButtons();
  load();
}

if (window.nyxih.onMarketOpen) window.nyxih.onMarketOpen(() => init());
window.addEventListener('nyxih:market-favorites', () => {
  renderFavorites();
  renderList();
});
