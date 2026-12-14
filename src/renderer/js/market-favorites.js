'use strict';

const FAV_KEY = 'nyxih.market.favorites';
let initialized = false;
let data = null;

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function favorites() {
  try { const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); return Array.isArray(raw) ? raw : []; } catch { return []; }
}
function rate(value) {
  if (!Number.isFinite(Number(value))) return '—';
  const number = Number(value);
  return number >= 10 ? number.toFixed(1) : number >= 1 ? number.toFixed(2) : number.toFixed(4);
}
function render() {
  const ids = favorites();
  const list = document.getElementById('fav-list');
  if (!ids.length) {
    list.innerHTML = '<div class="fav-empty">No favourite pairs yet.</div>';
    return;
  }
  if (!data) { list.innerHTML = '<div class="fav-empty">Loading…</div>'; return; }
  const rows = data.rows.filter((row) => ids.includes(row.id));
  if (!rows.length) { list.innerHTML = '<div class="fav-empty">No favourite pairs in this league.</div>'; return; }
  list.innerHTML = rows.map((row) => {
    const change = Number(row.change) || 0;
    const cls = change > 0.05 ? 'is-up' : change < -0.05 ? 'is-down' : '';
    return `<div class="fav-row">
      <div class="fav-pair">${row.fromIcon ? `<img src="${esc(row.fromIcon)}" alt="" />` : ''}<div class="fav-copy"><strong>${esc(row.fromName)} → ${esc(row.toName)}</strong><span>1 = ${esc(rate(row.rate))}</span></div></div>
      <span class="fav-change ${cls}">${change > 0 ? '+' : ''}${change.toFixed(1)}%</span>
    </div>`;
  }).join('');
}
async function load() {
  const ids = favorites();
  if (!ids.length) { render(); return; }
  try {
    data = await window.nyxih.marketData({ hours: 12 });
  } catch {
    data = null;
  }
  render();
}
function init() {
  if (initialized) return;
  initialized = true;
  document.getElementById('fav-close').addEventListener('click', () => window.nyxih.closeMarketFavorites());
  window.addEventListener('nyxih:market-favorites', load);
  load();
}
if (window.nyxih.onMarketFavoritesOpen) window.nyxih.onMarketFavoritesOpen(() => init());
