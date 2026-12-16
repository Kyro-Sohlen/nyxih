(function () {
  const root = document.getElementById('incoming-root');
  let current = null;
  let busy = false;
  let notice = '';
  let noticeKind = 'info';

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function cleanText(value) {
    return String(value ?? '').trim().replace(/\s+/g, ' ');
  }

  /** Normalise live popup data from the main process; null when nothing is live. */
  function normalize(payload) {
    if (!payload || typeof payload !== 'object') return null;
    if (payload.status === 'none') return null;
    const buyerCharacter = cleanText(payload.buyerCharacter || payload.buyer?.character || '');
    const listingTitle = cleanText(payload.listingTitle || payload.title || '');
    const displayPrice = cleanText(payload.displayPrice || payload.priceLabel || '');
    if (!buyerCharacter && !listingTitle) return null;
    return {
      buyerCharacter: buyerCharacter || 'Buyer',
      listingTitle: listingTitle || 'your listing',
      displayPrice: displayPrice || 'Free',
      status: payload.status || 'pending',
      code: payload.code || '',
      declineMessage: payload.declineMessage || '',
      notice: payload.notice || ''
    };
  }

  function isActionable(status) {
    return ['pending', 'seen', 'accepted'].includes(status || 'pending');
  }

  function setButtonsDisabled(disabled, { keepClose = true } = {}) {
    root?.querySelectorAll('button').forEach((button) => {
      if (keepClose && button.dataset.action === 'close') return;
      button.disabled = disabled;
    });
  }

  function renderNotice(card) {
    if (!notice) return;
    const node = el('p', `incoming-notice is-${noticeKind}`, notice);
    node.setAttribute('role', noticeKind === 'error' ? 'alert' : 'status');
    card.append(node);
  }

  function renderEmpty() {
    const card = el('section', 'incoming-popup incoming-empty');
    card.setAttribute('aria-label', 'No active request');
    const head = el('div', 'incoming-head');
    head.append(el('h2', 'incoming-title', 'No active request'));
    const close = el('button', 'incoming-close', '×');
    close.type = 'button';
    close.dataset.action = 'close';
    close.setAttribute('aria-label', 'Close');
    head.append(close);
    card.append(head);
    card.append(el('p', 'incoming-line', 'There is no pending request right now. It may have expired or already been handled.'));
    renderNotice(card);
    root.append(card);
  }

  function render(payload, { keepNotice = false } = {}) {
    if (!root) return;
    if (!keepNotice) {
      const payloadNotice = payload && typeof payload === 'object' ? cleanText(payload.notice) : '';
      notice = payloadNotice;
      noticeKind = payloadNotice ? 'warn' : 'info';
    }
    current = normalize(payload);
    busy = false;
    root.replaceChildren();
    if (!current) {
      renderEmpty();
      return;
    }

    const card = el('section', `incoming-popup${notice ? ' has-notice' : ''}`);
    card.setAttribute('aria-label', 'New request');

    const head = el('div', 'incoming-head');
    head.append(el('h2', 'incoming-title', 'New request'));
    const close = el('button', 'incoming-close', '×');
    close.type = 'button';
    close.dataset.action = 'close';
    close.setAttribute('aria-label', 'Close');
    head.append(close);
    card.append(head);

    const rule = document.createElement('img');
    rule.className = 'brand-rule incoming-rule';
    rule.src = './assets/div.png';
    rule.alt = '';
    rule.setAttribute('aria-hidden', 'true');
    rule.draggable = false;
    card.append(rule);

    const buyer = current.buyerCharacter || 'Buyer';
    const title = current.listingTitle || 'your listing';
    const price = current.displayPrice || 'Free';
    card.append(
      el(
        'p',
        'incoming-line',
        `@From ${buyer}: Requested to join "${title}" for "${price}"`
      )
    );

    renderNotice(card);

    const actions = el('div', 'incoming-actions');
    if (isActionable(current.status)) {
      const invite = el('button', 'svc-btn svc-btn-primary', 'Invite');
      invite.type = 'button';
      invite.dataset.action = 'invite';
      const decline = el('button', 'svc-btn svc-btn-danger', 'Decline');
      decline.type = 'button';
      decline.dataset.action = 'decline';
      actions.append(invite, decline);
    } else {
      const closeButton = el('button', 'svc-btn svc-btn-primary', 'Close');
      closeButton.type = 'button';
      closeButton.dataset.action = 'close';
      actions.append(closeButton);
    }
    card.append(actions);

    root.append(card);
  }

  function handleResult(action, result) {
    const errorText = result?.error?.message || (result?.ok === false && !result?.gameAction?.copied ? result?.message : '') || '';
    if (!result || result?.ok === false || (errorText && !result?.gameAction?.copied && !result?.notice)) {
      notice = String(errorText || 'Could not complete that action. Try again.').trim();
      noticeKind = 'error';
      busy = false;
      render(current, { keepNotice: true });
      return;
    }
    const copied = Boolean(result.gameAction?.copied || result.copied);
    const text = cleanText(result.notice || result.message || (copied ? 'Copied to clipboard — paste in game.' : ''));
    if (action === 'close') {
      current = null;
      notice = '';
      busy = false;
      render(null);
      return;
    }
    if (text) {
      notice = text;
      noticeKind = copied || result.gameAction?.ok === false ? 'warn' : 'ok';
      busy = true;
      render(current, { keepNotice: true });
      setButtonsDisabled(true);
      return;
    }
    // The main process closes the popup after a successful action; keep the
    // buttons disabled in case the window stays visible for a moment.
    busy = true;
    setButtonsDisabled(true);
  }

  async function act(action) {
    if (busy && action !== 'close') return;
    if (!current && action !== 'close') return;
    busy = true;
    notice = '';
    setButtonsDisabled(true);
    let result = null;
    try {
      result = await window.nyxih?.incomingRequestAction?.({ action });
    } catch (error) {
      result = { ok: false, error: { message: String(error?.message || error) } };
    }
    if (result === undefined) {
      // No bridge: nothing was sent, re-enable the explicit buttons.
      busy = false;
      notice = 'Request actions are unavailable in this build.';
      noticeKind = 'error';
      render(current, { keepNotice: true });
      return;
    }
    handleResult(action, result);
  }

  document.addEventListener('click', (event) => {
    const button = event.target?.closest?.('[data-action]') || null;
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'invite' || action === 'decline' || action === 'close') {
      void act(action);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') void act('close');
  });

  // Live only: the main process owns the incoming request and the popup data.
  window.nyxih?.onIncomingRequest?.((payload) => render(payload));
  Promise.resolve(window.nyxih?.incomingRequestState?.())
    .then((state) => {
      if (state) render(state);
      else if (!current) render(null);
    })
    .catch(() => {});
})();
