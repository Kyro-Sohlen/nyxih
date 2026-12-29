'use strict';

(function () {
  const listEl = document.querySelector('#rb-list');
  const countEl = document.querySelector('#rb-count');
  const subEl = document.querySelector('#rb-sub');
  const refreshBtn = document.querySelector('#rb-refresh');
  const homeBtn = document.querySelector('#rb-home');
  let shown = false;
  let homePending = false;

  const state = {
    listings: [],
    stats: [],
    filters: {},
    total: 0,
    ignoredAccounts: new Set(),
    visited: new Set(),
    sold: new Set(),
    pending: new Set(),
    rendered: [],
    statusMessage: '',
    statusTone: ''
  };

  const ICON = {
    highlight:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l11-11a2.1 2.1 0 0 0-3-3L5 17v3z" /><path d="m13 7 4 4" /></svg>',
    travel:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" /><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /></svg>'
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function listingTitle(listing) {
    return String(listing?.name || listing?.typeLine || listing?.baseType || 'Listing');
  }

  function listingPrice(listing) {
    const price = listing?.price;
    if (!price || price.amount === undefined || price.amount === null || price.amount === '') {
      return { amount: '', currency: '', text: '' };
    }
    const amount = Number(price.amount);
    const shown = Number.isFinite(amount)
      ? amount.toLocaleString('en-US', { maximumFractionDigits: 1 })
      : String(price.amount);
    const currency = String(price.currency || '').replace(/_/g, ' ').trim();
    return { amount: shown, currency, text: currency ? `${shown} ${currency}` : shown };
  }

  function rowKey(listing) {
    return String(listing?.hideoutToken || listing?.id || listingTitle(listing));
  }

  function visibleListings() {
    return state.listings
      .filter((listing) => !state.ignoredAccounts.has(listing?.account))
      .slice(0, 20);
  }

  function highlightFor(listing) {
    try {
      return window.NyxihRapidBuyRegex.buildHighlightRegex({
        stats: state.stats,
        filters: state.filters,
        listing
      }).regex;
    } catch {
      return '';
    }
  }

  // The strip below the header always shows the latest update. Messages stay
  // visible until the next action replaces them (no timer-driven layout jump).
  function setStatus(message, tone = 'info') {
    state.statusMessage = String(message ?? '').trim().slice(0, 240);
    state.statusTone = state.statusMessage
      ? String(tone || 'info').replace(/[^a-z-]/gi, '') || 'info'
      : '';
    updateSub();
  }

  function updateSub() {
    if (!subEl) return;
    subEl.textContent = state.statusMessage || 'Ready';
    subEl.title = state.statusMessage;
    subEl.className = `rb-sub${state.statusTone ? ` is-${state.statusTone}` : ''}`;
    subEl.setAttribute('aria-busy', state.statusTone === 'loading' ? 'true' : 'false');
  }

  function render() {
    const listings = visibleListings();
    state.rendered = listings.map((listing) => ({
      listing,
      regex: highlightFor(listing)
    }));
    if (countEl) {
      countEl.textContent = state.total
        ? `${listings.length} of ${Number(state.total).toLocaleString()}`
        : `${listings.length}`;
    }
    updateSub();
    if (!listEl) return;
    if (!listings.length) {
      listEl.innerHTML = '<div class="rb-empty">No listings. Use refresh or open Trade Search.</div>';
      return;
    }
    const rows = state.rendered.map(({ listing, regex }, index) => {
        const title = listingTitle(listing);
        const price = listingPrice(listing);
        const rarity = ['normal', 'magic', 'rare', 'unique'].includes(listing?.rarity)
          ? listing.rarity
          : 'normal';
        const token = String(listing?.hideoutToken || '');
        const key = rowKey(listing);
        const sold = state.sold.has(key);
        const visited = state.visited.has(key) && !sold;
        const busy = state.pending.has(key);
        const travelDisabled = !token || sold;
        return `<article class="rb-row rarity-${esc(rarity)}${sold ? ' is-sold' : ''}" data-rb-row="${index}">
          <span class="rb-name" title="${esc(title)}">${esc(title)}</span>
          <span class="rb-price" title="${esc(price.text)}"><span class="rb-price-amount">${esc(price.amount)}</span>${price.currency ? ` <span class="rb-price-currency">${esc(price.currency)}</span>` : ''}</span>
          <span class="rb-actions">
            <button class="rb-action rb-highlight" type="button" data-rb-highlight="${index}" data-rb-regex="${esc(regex)}"
              title="${regex ? 'Paste highlight regex for this listing' : 'No highlight regex available'}"
              aria-label="Highlight ${esc(title)} in the stash search"${regex ? '' : ' disabled'}>${ICON.highlight}</button>
            <button class="rb-action rb-travel${visited ? ' is-visited' : ''}${busy ? ' is-busy' : ''}" type="button" data-rb-travel="${index}"
              title="${sold ? 'Item is already sold — travel disabled' : token ? (visited ? 'Travel to Hideout again' : 'Travel to Hideout') : 'No hideout portal available'}"
              aria-label="${sold ? 'Sold — travel disabled for ' : token ? (visited ? 'Travel to Hideout again for ' : 'Travel to Hideout for ') : 'No hideout portal for '}${esc(title)}"
              ${travelDisabled ? 'disabled aria-disabled="true"' : ''}>${ICON.travel}</button>
          </span>
        </article>`;
      });
    // Consecutive listings from the same seller get one subtle shared frame.
    // A lone listing stays plain; the original result order is never changed.
    const groups = [];
    for (let start = 0; start < rows.length; ) {
      const account = String(state.rendered[start].listing?.account || '').trim();
      let end = start + 1;
      if (account) {
        const key = account.toLowerCase();
        while (end < rows.length && String(state.rendered[end].listing?.account || '').trim().toLowerCase() === key) {
          end += 1;
        }
      }
      if (end - start >= 2) {
        groups.push(
          `<section class="rb-seller-group" data-rb-seller="${esc(account)}" aria-label="${end - start} listings from ${esc(account)}">${rows.slice(start, end).join('')}</section>`
        );
      } else {
        groups.push(rows[start]);
      }
      start = end;
    }
    listEl.innerHTML = groups.join('');
    // Keep the active highlight/visited classes after a row is re-rendered.
    for (const button of listEl.querySelectorAll('.rb-highlight')) {
      const entry = state.rendered[Number(button.dataset.rbHighlight)];
      if (entry && state.usedHighlights?.has(entry.listing?.id)) button.classList.add('is-used');
    }
  }

  function applyPayload(payload, { preserveVisited = false } = {}) {
    state.listings = Array.isArray(payload?.listings) ? payload.listings.slice(0, 20) : [];
    state.stats = Array.isArray(payload?.stats) ? payload.stats : [];
    state.filters = payload?.filters && typeof payload.filters === 'object' && !Array.isArray(payload.filters) ? payload.filters : {};
    state.total = Number(payload?.total) || 0;
    state.ignoredAccounts = new Set(
      Array.isArray(payload?.ignoredAccounts) ? payload.ignoredAccounts : []
    );
    if (!preserveVisited) {
      state.visited = new Set();
      state.sold = new Set();
      state.usedHighlights = new Set();
    }
    state.pending = new Set();
    render();
  }

  async function refresh() {
    if (!refreshBtn || refreshBtn.disabled) return;
    refreshBtn.disabled = true;
    refreshBtn.classList.add('is-spinning');
    setStatus('Refreshing listings…', 'loading');
    try {
      const result = await window.nyxih.rapidBuyRefresh();
      if (result?.ok) {
        applyPayload(result, { preserveVisited: true });
        setStatus('Listings refreshed.', 'success');
      } else {
        setStatus(result?.message || 'Could not refresh the search.', 'error');
      }
    } catch (error) {
      setStatus(error?.message || 'Could not refresh the search.', 'error');
    } finally {
      refreshBtn.disabled = false;
      refreshBtn.classList.remove('is-spinning');
    }
  }

  async function travel(index, button) {
    const entry = state.rendered[index];
    if (!entry) return;
    const listing = entry.listing;
    const token = String(listing?.hideoutToken || '');
    if (!token) {
      setStatus('This listing has no hideout portal.', 'warning');
      return;
    }
    const key = rowKey(listing);
    if (state.sold.has(key)) {
      setStatus('Item is already sold — travel disabled.', 'warning');
      return;
    }
    if (state.pending.has(key)) return;
    state.pending.add(key);
    if (button) button.classList.add('is-busy');
    setStatus('Requesting hideout travel…', 'loading');
    let result;
    try {
      result = await window.nyxih.tradeSearchTravel({ token });
    } catch (error) {
      result = { ok: false, message: String(error?.message || error || 'Travel failed.') };
    }
    state.pending.delete(key);
    const message = String(result?.message || '');
    const sold =
      !result?.ok &&
      (Number(result?.status) === 404 ||
        /no longer available|resource not found|already sold|\bsold\b|item not available|expired|removed/i.test(
          message
        ));
    if (result?.login) {
      setStatus('Log in to pathofexile.com in Trade Search first.', 'warning');
    } else if (result?.ok) {
      state.visited.add(key);
      state.sold.delete(key);
      render();
      setStatus('Travel request sent.', 'success');
      try {
        await window.nyxih.rapidBuyFocusGame?.();
      } catch {
        /* focus is best effort */
      }
      return;
    } else if (sold) {
      state.sold.add(key);
      state.visited.delete(key);
      render();
      setStatus('Item is already sold — travel disabled.', 'warning');
      return;
    } else {
      setStatus(message || 'Travel failed.', 'error');
    }
    render();
  }

  async function highlight(index, button) {
    const entry = state.rendered[index];
    if (!entry?.regex) {
      setStatus('No highlight regex is available for this listing.', 'warning');
      return;
    }
    setStatus('Pasting highlight into the game search…', 'loading');
    try {
      const result = await window.nyxih.rapidBuyHighlight({ regex: entry.regex });
      if (result?.ok) {
        state.usedHighlights ??= new Set();
        state.usedHighlights.add(entry.listing?.id);
        if (button) button.classList.add('is-used');
        setStatus('Highlight pasted into the game search.', 'success');
      } else {
        setStatus(result?.message || 'Could not paste the highlight regex.', 'error');
      }
    } catch (error) {
      setStatus(error?.message || 'Could not paste the highlight regex.', 'error');
    }
  }

  async function goHome(button) {
    if (homePending) return;
    if (!window.nyxih?.rapidBuyHome) {
      setStatus('The Home button is not available.', 'error');
      return;
    }
    homePending = true;
    if (button) button.disabled = true;
    try {
      const result = await window.nyxih.rapidBuyHome();
      if (result?.ok === false) {
        homePending = false;
        if (button) button.disabled = false;
        setStatus(result?.message || 'Could not return home.', 'error');
      }
    } catch (error) {
      homePending = false;
      if (button) button.disabled = false;
      setStatus(error?.message || 'Could not return home.', 'error');
    }
  }

  listEl?.addEventListener('click', (event) => {
    const travelButton = event.target.closest?.('[data-rb-travel]');
    if (travelButton) {
      void travel(Number(travelButton.dataset.rbTravel), travelButton);
      return;
    }
    const highlightButton = event.target.closest?.('[data-rb-highlight]');
    if (highlightButton) {
      void highlight(Number(highlightButton.dataset.rbHighlight), highlightButton);
    }
  });
  refreshBtn?.addEventListener('click', () => {
    void refresh();
  });
  homeBtn?.addEventListener('click', () => {
    void goHome(homeBtn);
  });
  byId('rb-open-trade')?.addEventListener('click', () => {
    void window.nyxih.rapidBuyOpenTrade?.();
  });
  byId('rb-close')?.addEventListener('click', () => {
    void window.nyxih.rapidBuyClose?.();
  });

  window.nyxih?.onRapidBuyShow?.((payload) => {
    shown = true;
    homePending = false;
    if (homeBtn) homeBtn.disabled = false;
    applyPayload(payload);
    setStatus('');
  });
  if (window.nyxih?.rapidBuyState) {
    window.nyxih
      .rapidBuyState()
      .then((payload) => {
        if (payload && shown === false) applyPayload(payload);
      })
      .catch(() => {});
  }
  updateSub();
})();
