/**
 * Companion Services menu. The full board, post form and request desk live in
 * the dedicated Services window. Incoming requests are owned by the main
 * process: the popup opens only while a real buyer request is waiting.
 */

const CATEGORY_BUTTONS = [
  ['Carries', 'carries', ''],
  ['Boss carry', 'carries', 'boss'],
  ['Trial carry', 'carries', 'trial'],
  ['Leveling carry', 'carries', 'leveling'],
  ['Map carry', 'carries', 'map'],
  ['Challenges', 'carries', 'challenges'],
  ['Crafting services', 'crafting', 'crafting'],
  ['Bulk exchange', 'bulk', 'bulk']
];

function openPayload(button) {
  const payload = { tab: button.dataset.openTab || 'board' };
  if (button.dataset.openCategory) payload.category = button.dataset.openCategory;
  if (button.dataset.openSubtype) payload.subtype = button.dataset.openSubtype;
  return payload;
}

export function render() {
  return `<section class="services-menu-view">
    <div class="services-menu-head">
      <div class="services-menu-head-row">
        <div>
          <span class="eyebrow">Services</span>
          <h2>Find players for in-game services</h2>
        </div>
      </div>
      <p class="muted small">Carries, crafting help and bulk exchange — with live in-game presence. The board, posting and request desk open in the Services window; incoming requests pop up while Nyxih is running.</p>
    </div>

    <button class="services-open-card" id="services-open-board" type="button" data-open-tab="board">
      <span class="services-open-icon"><svg class="icon"><use href="#i-services" /></svg></span>
      <span class="services-open-copy">
        <strong>Open Services</strong>
        <span>Browse available sellers, post a service and manage requests.</span>
      </span>
      <span class="services-open-arrow">›</span>
    </button>

    <div class="services-menu-grid">
      <button class="services-menu-card" type="button" data-open-tab="post">
        <span class="services-menu-card-icon"><svg class="icon"><use href="#i-spark" /></svg></span>
        <span class="services-menu-card-copy"><strong>Post a service</strong><span>Carries, crafting or bulk exchange.</span></span>
      </button>
      <button class="services-menu-card" type="button" data-open-tab="requests">
        <span class="services-menu-card-icon"><svg class="icon"><use href="#i-feed" /></svg></span>
        <span class="services-menu-card-copy"><strong>Requests</strong><span>Incoming, Invite / Decline, completion and reviews.</span></span>
      </button>
      <button class="services-menu-card services-menu-card-wide" id="services-open-incoming" type="button" data-open-incoming-live="1">
        <span class="services-menu-card-icon is-live"><svg class="icon"><use href="#i-spark" /></svg></span>
        <span class="services-menu-card-copy"><strong>Open incoming request</strong><span>Shows the minimal New request popup only while a buyer request is waiting.</span></span>
        <span class="services-menu-arrow">›</span>
      </button>
    </div>
    <p class="services-menu-live-note" id="services-menu-live-note" role="status" hidden></p>

    <div class="services-menu-cats">
      <span class="eyebrow">Browse by service</span>
      <div class="services-cat-pills">
        ${CATEGORY_BUTTONS.map(
          ([label, category, subtype]) =>
            `<button type="button" data-open-tab="board" data-open-category="${category}"${
              subtype ? ` data-open-subtype="${subtype}"` : ''
            }>${label}</button>`
        ).join('')}
      </div>
    </div>

    <div class="services-menu-note">
      <strong>Listing board only.</strong> No payments, escrow or account access. Leveling carries are group play only; crafting happens through in-game trades and collateral. Requests are confirmed by the buyer, and reviews are tied to completed requests.
    </div>

    <div class="services-menu-community" id="services-menu-community">
      <span class="eyebrow">Community &amp; support</span>
      <div class="services-menu-links">
        <button type="button" class="services-menu-link" id="services-menu-discord" data-open-url="https://discord.gg/CnsBF6vJnN">Join the Discord</button>
        <button type="button" class="services-menu-link" id="services-menu-tip" data-open-url="https://ko-fi.com/nyxih">Tip Nyxih on Ko-fi</button>
      </div>
    </div>
  </section>`;
}

export function bind(panel) {
  const note = panel.querySelector('#services-menu-live-note');
  const setNote = (text, kind = '') => {
    if (!note) return;
    note.textContent = text || '';
    note.hidden = !text;
    note.className = `services-menu-live-note${kind ? ` is-${kind}` : ''}`;
  };
  panel.querySelectorAll('[data-open-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      setNote('');
      window.nyxih.openServices?.(openPayload(button));
    });
  });
  panel.querySelectorAll('[data-open-incoming-live]').forEach((button) => {
    button.addEventListener('click', async () => {
      setNote('');
      let live = null;
      try {
        live = await window.nyxih.incomingRequestState?.();
      } catch {
        live = null;
      }
      if (live && (!live.status || ['pending', 'seen', 'accepted'].includes(live.status))) {
        let result = null;
        try {
          result = await window.nyxih.openIncomingRequest?.({});
        } catch {
          result = { ok: false };
        }
        if (result && result.ok === false) setNote('No active request right now.', 'warn');
        return;
      }
      setNote('No active request right now. Accepted requests are in the request desk.', 'warn');
    });
  });
}
