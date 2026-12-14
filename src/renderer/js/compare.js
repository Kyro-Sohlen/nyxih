'use strict';

const slotEls = {
  left: document.getElementById('slot-left'),
  right: document.getElementById('slot-right')
};
const diffEl = document.getElementById('compare-diff');
const state = { left: null, right: null };
const DEFAULT_HINT = 'Alt+E captures into A, then B. Clear a slot to reuse it.';

function setHint(text) {
  const hint = document.querySelector('.compare-hint');
  if (hint) hint.textContent = text || DEFAULT_HINT;
}

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[character];
  });
}

function num(value, digits = 2) {
  if (!Number.isFinite(Number(value))) return '—';
  const text = Number(value).toFixed(digits);
  return digits > 0 ? text.replace(/\.?0+$/, '') : text;
}

function metricRows(item) {
  const rows = [];
  const push = (label, value, digits = 0) => {
    if (Number.isFinite(Number(value))) rows.push({ label, value: Number(value), digits });
  };
  push('Item level', item.itemLevel);
  push('Quality', item.quality);
  push('Sockets', item.sockets?.length);
  const weapon = item.weapon || {};
  push('DPS', weapon.dps, 2);
  push('Physical DPS', weapon.pdps, 2);
  push('Elemental DPS', weapon.edps, 2);
  push('Attack speed', weapon.aps, 2);
  push('Crit chance', weapon.crit, 2);
  const d = item.defences || {};
  push('Armour', d.armour);
  push('Evasion', d.evasion);
  push('Energy shield', d.energyShield);
  push('Ward', d.ward);
  push('Block', d.block, 1);
  return rows;
}

function slotHtml(item) {
  if (!item) return '<div class="empty">No item captured.</div>';
  const name = item.name || item.baseType || 'Unknown item';
  const base = item.name ? item.baseType : item.itemClass;
  const stats = metricRows(item)
    .map((row) => `<span>${esc(row.label)}</span><span>${row.digits ? num(row.value, row.digits) : Number(row.value).toLocaleString('en-US')}</span>`)
    .join('');
  const mods = (item.mods || [])
    .map((mod) => `<li class="${/implicit/i.test(mod.type || mod.label || '') ? 'is-implicit' : ''}">${esc(mod.text || mod.display || '')}</li>`)
    .join('');
  return `
    <div class="item-name rarity-${esc(item.rarity || 'normal')}">${esc(name)}</div>
    <div class="item-base">${esc(base || '')}</div>
    <div class="item-meta">
      <span class="chip">${esc(item.rarity || 'item')}</span>
      ${item.itemLevel ? `<span class="chip">ilvl ${esc(item.itemLevel)}</span>` : ''}
      ${item.quality ? `<span class="chip">q${esc(item.quality)}%</span>` : ''}
      ${item.sockets?.length ? `<span class="chip">${esc(item.sockets.length)} sockets</span>` : ''}
    </div>
    ${stats ? `<div class="stat-grid">${stats}</div>` : ''}
    ${mods ? `<ul class="mod-list">${mods}</ul>` : ''}
  `;
}

function renderSlots() {
  for (const side of ['left', 'right']) {
    const body = slotEls[side].querySelector('.slot-body');
    body.classList.toggle('empty', !state[side]);
    body.innerHTML = slotHtml(state[side]);
  }
}

function diffValue(value, digits = 0) {
  if (!Number.isFinite(value)) return '—';
  return digits ? num(value, digits) : Number(value).toLocaleString('en-US');
}

function renderDiff() {
  const left = state.left;
  const right = state.right;
  if (!left || !right) {
    diffEl.innerHTML = `<p class="empty">${left || right ? 'Capture the other item to compare.' : 'Capture both items to see the differences.'}</p>`;
    return;
  }
  const leftMetrics = new Map(metricRows(left).map((row) => [row.label, row]));
  const rightMetrics = new Map(metricRows(right).map((row) => [row.label, row]));
  const labels = [...new Set([...leftMetrics.keys(), ...rightMetrics.keys()])];
  const grid = [];
  for (const label of labels) {
    const a = leftMetrics.get(label);
    const b = rightMetrics.get(label);
    const av = a ? a.value : null;
    const bv = b ? b.value : null;
    const digits = Math.max(a?.digits || 0, b?.digits || 0);
    let delta = null;
    let cls = 'same';
    let deltaText = '—';
    if (Number.isFinite(av) && Number.isFinite(bv)) {
      delta = bv - av;
      if (Math.abs(delta) > 1e-9) {
        cls = delta > 0 ? 'good' : 'bad';
        deltaText = `${delta > 0 ? '+' : ''}${digits ? num(delta, digits) : Number(delta).toLocaleString('en-US')}`;
      }
    } else if (Number.isFinite(bv)) {
      cls = 'good';
      deltaText = 'new';
    } else if (Number.isFinite(av)) {
      cls = 'bad';
      deltaText = 'lost';
    }
    grid.push(`
      <span class="diff-label">${esc(label)}</span>
      <span class="diff-value">${diffValue(av, digits)}</span>
      <span class="diff-value">${diffValue(bv, digits)}</span>
      <span class="diff-delta ${cls}">${esc(deltaText)}</span>`);
  }

  const norm = (mod) =>
    String(mod.text || mod.display || '')
      .replace(/\(?\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?\)?%/g, '#%')
      .replace(/\(?\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?\)?/g, '#')
      .toLowerCase()
      .trim();
  const index = (item) => {
    const map = new Map();
    for (const mod of item.mods || []) {
      const key = norm(mod);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(mod);
    }
    return map;
  };
  const lm = index(left);
  const rm = index(right);
  const keys = [...new Set([...lm.keys(), ...rm.keys()])];
  const modDiffs = [];
  for (const key of keys) {
    const a = lm.get(key)?.[0];
    const b = rm.get(key)?.[0];
    const av = Number(a?.values?.[0]);
    const bv = Number(b?.values?.[0]);
    const text = (b || a).text || (b || a).display || key;
    if (a && b) {
      if (Number.isFinite(av) && Number.isFinite(bv) && Math.abs(av - bv) > 1e-9) {
        const delta = bv - av;
        modDiffs.push(`<span class="mod-diff ${delta > 0 ? 'good' : 'bad'}"><span class="mod-tag">${delta > 0 ? '+' : '−'}</span>${esc(text)} (${num(av)} → ${num(bv)})</span>`);
      }
    } else if (b) {
      modDiffs.push(`<span class="mod-diff good"><span class="mod-tag">+</span>${esc(text)}</span>`);
    } else if (a) {
      modDiffs.push(`<span class="mod-diff bad"><span class="mod-tag">−</span>${esc(text)}</span>`);
    }
  }

  diffEl.innerHTML = `
    <div class="diff-columns">
      <section class="diff-stats">
        <p class="diff-title">B−A stats</p>
        <div class="diff-grid">
          <span class="diff-head">Stat</span><span class="diff-head">A</span><span class="diff-head">B</span><span class="diff-head">Delta</span>
          ${grid.join('')}
        </div>
      </section>
      <section class="diff-mods">
        <p class="diff-title">Modifier differences</p>
        ${modDiffs.length
          ? `<div class="mod-diffs">${modDiffs.join('')}</div>`
          : '<span class="faint small">No modifier differences.</span>'}
      </section>
    </div>
  `;
}

function render() {
  renderSlots();
  renderDiff();
}

for (const side of ['left', 'right']) {
  slotEls[side].querySelector(`[data-clear="${side}"]`).addEventListener('click', () => {
    state[side] = null;
    render();
  });
}

document.getElementById('compare-swap').addEventListener('click', () => {
  [state.left, state.right] = [state.right, state.left];
  render();
});
document.getElementById('compare-close').addEventListener('click', () => window.nyxih.compareClose());
document.getElementById('compare-clear').addEventListener('click', () => {
  state.left = null;
  state.right = null;
  render();
});
window.nyxih.onCompareReset?.(() => {
  state.left = null;
  state.right = null;
  setHint(DEFAULT_HINT);
  render();
});
window.nyxih.onCompareItem?.((payload) => {
  if (!payload?.item) return;
  setHint(DEFAULT_HINT);
  if (state.left && state.right) {
    // A third Alt+E starts a fresh comparison instead of silently doing nothing.
    state.left = payload.item;
    state.right = null;
  } else if (!state.left) state.left = payload.item;
  else if (!state.right) state.right = payload.item;
  render();
});
window.nyxih.onCompareError?.((payload) => {
  if (payload?.message) setHint(payload.message);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') window.nyxih.compareClose();
});
window.addEventListener('resize', render);

render();
