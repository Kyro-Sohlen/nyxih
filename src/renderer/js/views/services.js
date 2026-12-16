/**
 * Companion Services menu. The full board, post form, requests and demo
 * incoming-request popup live in the dedicated Services window.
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
  if (button.dataset.openIncoming === '1') payload.incoming = true;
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
        <span class="services-preview-chip"><span class="services-dot is-available"></span> Preview</span>
      </div>
      <p class="muted small">Carries, crafting help and bulk exchange — with live in-game presence. Sample listings for now; the live board is not connected yet.</p>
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
      <button class="services-menu-card services-menu-card-wide" type="button" data-open-tab="requests" data-open-incoming="1">
        <span class="services-menu-card-icon is-live"><svg class="icon"><use href="#i-spark" /></svg></span>
        <span class="services-menu-card-copy"><strong>Preview incoming request</strong><span>See the minimal New request popup: Invite or Decline.</span></span>
        <span class="services-menu-arrow">›</span>
      </button>
    </div>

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
  </section>`;
}

export function bind(panel) {
  panel.querySelectorAll('[data-open-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      // The incoming preview is a standalone bottom-centre popup — it must open
      // even while the big Services window stays closed.
      if (button.dataset.openIncoming === '1') {
        window.nyxih.openIncomingRequest?.({ reset: true });
        return;
      }
      window.nyxih.openServices?.(openPayload(button));
    });
  });
}
