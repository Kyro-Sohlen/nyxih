(function () {
  const root = document.getElementById('incoming-root');
  let current = null;
  let busy = false;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function render(payload) {
    if (!root) return;
    current = payload && typeof payload === 'object' ? payload : null;
    busy = false;
    root.replaceChildren();
    if (!current) return;

    const card = el('section', 'incoming-popup');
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

    const buyer = String(current.buyerCharacter || 'Buyer').trim() || 'Buyer';
    const title = String(current.listingTitle || 'your listing').trim() || 'your listing';
    const price = String(current.displayPrice || 'Free').trim() || 'Free';
    card.append(
      el(
        'p',
        'incoming-line',
        `@From ${buyer}: Requested to join "${title}" for "${price}"`
      )
    );

    const actions = el('div', 'incoming-actions');
    const invite = el('button', 'svc-btn svc-btn-primary', 'Invite');
    invite.type = 'button';
    invite.dataset.action = 'invite';
    const decline = el('button', 'svc-btn svc-btn-danger', 'Decline');
    decline.type = 'button';
    decline.dataset.action = 'decline';
    actions.append(invite, decline);
    card.append(actions);

    root.append(card);
  }

  async function act(action) {
    if (!current || busy) return;
    busy = true;
    root?.querySelectorAll('button').forEach((button) => {
      button.disabled = true;
    });
    try {
      await window.nyxih?.incomingRequestAction?.({ action });
    } catch {
      busy = false;
      root?.querySelectorAll('button').forEach((button) => {
        button.disabled = false;
      });
    }
  }

  document.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-action]') : null;
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'invite' || action === 'decline' || action === 'close') {
      void act(action);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') void act('close');
  });

  window.nyxih?.onIncomingRequest?.((payload) => render(payload));
  Promise.resolve(window.nyxih?.incomingRequestState?.())
    .then((state) => {
      if (state && !current) render(state);
    })
    .catch(() => {});
})();
