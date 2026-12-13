export function render() {
  return `<section class="market-menu-view">
    <div class="market-menu-head">
      <span class="eyebrow">Market</span>
      <h2>Choose a market tool</h2>
      <p class="muted small">Both open in their own Sarn window.</p>
    </div>
    <div class="market-menu-grid">
      <button class="market-menu-card" id="market-menu-trade" type="button">
        <span class="market-menu-icon"><svg class="icon"><use href="#i-price" /></svg></span>
        <span class="market-menu-copy">
          <strong>Trade</strong>
          <span>Search items, currency and bulk listings.</span>
        </span>
        <span class="market-menu-arrow">›</span>
      </button>
      <button class="market-menu-card" id="market-menu-exchange" type="button">
        <span class="market-menu-icon"><svg class="icon"><use href="#i-market" /></svg></span>
        <span class="market-menu-copy">
          <strong>Market Exchange</strong>
          <span>Hourly exchange rates, trends and favourite pairs.</span>
        </span>
        <span class="market-menu-arrow">›</span>
      </button>
    </div>
  </section>`;
}

export function bind(panel) {
  panel.querySelector('#market-menu-trade')?.addEventListener('click', () => window.sarn.openTrader());
  panel.querySelector('#market-menu-exchange')?.addEventListener('click', () => window.sarn.openMarket());
}
