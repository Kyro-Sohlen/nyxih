import { esc, kbdHtml, listedAgo } from '../lib.js';

const CURRENCY_LABEL = {
  chaos: 'chaos',
  divine: 'divine',
  exalted: 'exalted',
  mirror: 'mirror',
  alch: 'alchemy',
  vaal: 'vaal',
  regal: 'regal',
  alteration: 'alteration',
  fusing: 'fusing',
  aug: 'augment'
};

function currency(id) {
  return CURRENCY_LABEL[id] || id || '?';
}

/** Matrix domains use long labels; map them onto the row badge/colour names. */
function displayLabel(raw) {
  const label = String(raw || '').toLowerCase();
  if (/^corrupted/.test(label)) return 'corrupted';
  if (label === 'base_implicit') return 'implicit';
  if (label === 'synthesised_implicit') return 'synthesised';
  if (label === 'delve_implicit') return 'delve';
  if (label === 'explicit_prefix') return 'prefix';
  if (label === 'explicit_suffix') return 'suffix';
  if (label === 'unique_explicit') return 'unique';
  if (label === 'socketed_gem_or_rune') return 'support';
  return label;
}

/** Price Check number fields use one decimal place at most (19.81 -> 19.8). */
export function oneDecimalDisplay(value) {
  if (value === '' || value === null || value === undefined) return '';
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value ?? '');
  return String(Math.round((number + Math.sign(number) * Number.EPSILON) * 10) / 10);
}

function commerceHtml(result, ctx = {}) {
  const found = Number.isFinite(result.total)
    ? `${result.total >= 10000 ? '10,000+' : esc(result.total)} buyable now${result.cached ? ' · cached' : ''}`
    : '';
  const nonCorruptedToggle =
    Number.isFinite(result.total) && ctx
      ? `<label class="non-corrupted-toggle" title="Only show listings that are not corrupted">
           <input type="checkbox" data-action="non-corrupted" ${ctx.nonCorruptedOnly ? 'checked' : ''} />
           <span>non-corrupted</span>
         </label>`
      : '';
  const dust = result.dust
    ? `<span class="dust-line" title="Kingsmarch disenchant value. Formula: 5 × floor(25 × per-item value × clamp(ilvl−64,1,20) × quality/influence factor).">Dust ≈ <strong>${Number(result.dust.value).toLocaleString('en-US')}</strong></span>`
    : result.dustUnknown
      ? `<span class="dust-line" title="Dust depends on item level, and OCR did not read the Item Level line.">Dust — item level missing</span>`
      : '';
  if (!found && !dust) return '';
  return `<div class="commerce-row">${
    found ? `<p class="found-line">${found}${nonCorruptedToggle}</p>` : '<span></span>'
  }${dust}</div>`;
}

/**
 * Reserve the commerce line's height during the local preview (before the
 * trade total is known) so the fixed item/stats card does not grow by ~26 px
 * when "X buyable now" and the non-corrupted toggle arrive with the result.
 */
function commerceBlockHtml(result, ctx = {}) {
  const content = commerceHtml(result, ctx);
  if (content) return content;
  if (
    !result.previewOnly &&
    result.item &&
    !result.currency &&
    !Number.isFinite(result.total)
  ) {
    return '<div class="commerce-row commerce-row-reserve" aria-hidden="true"></div>';
  }
  return '';
}

function priceHtml(price) {
  const amount = typeof price.amount === 'number' ? price.amount : Number(price.amount);
  const rounded = Number.isInteger(amount) ? String(amount) : amount.toFixed(2).replace(/0$/, '');
  // Compact Price Check rows use the full GGG currency name (5 Divine Orb,
  // 125 Chaos Orb) instead of tiny coin icons; the wider GGG cards keep icons.
  const label = gggCurrencyLabel(price.currency) || currency(price.currency);
  return `<span class="price"><span class="price-amount">${esc(rounded)}</span><em>${esc(label)}</em></span>`;
}

function deltaClass(delta) {
  if (delta === null || delta === 0) return 'flat';
  return delta > 0 ? 'up' : 'down';
}

const MOD_COLORS = {
  explicit: 'var(--poe-mod-explicit)',
  implicit: 'var(--poe-mod-explicit)',
  unique: 'var(--poe-mod-explicit)',
  rune: 'var(--poe-mod-rune)',
  bonded: 'var(--poe-mod-rune)',
  corrupted: 'var(--poe-mod-rune)',
  crafted: 'var(--poe-mod-crafted)',
  enchant: 'var(--poe-mod-crafted)',
  fractured: 'var(--poe-mod-fractured)',
  desecrated: 'var(--poe-mod-desecrated)',
  sanctified: 'var(--poe-mod-sanctified)',
  searing: 'var(--poe-mod-searing)',
  eater: 'var(--poe-mod-eater)',
  shaper: 'var(--poe-mod-shaper)',
  elder: 'var(--poe-mod-elder)',
  crusader: 'var(--poe-mod-crusader)',
  redeemer: 'var(--poe-mod-redeemer)',
  hunter: 'var(--poe-mod-hunter)',
  warlord: 'var(--poe-mod-warlord)',
  synthesised: 'var(--poe-mod-synthesised)',
  foulborn: 'var(--poe-mod-foulborn)',
  soulcore: 'var(--poe-mod-rune)',
  augment: 'var(--poe-mod-rune)',
  perfect: 'var(--poe-mod-sanctified)'
};

function modRowsHtml(listing) {
  if (!listing.mods.length) return `<p class="muted small">No mod lines returned.</p>`;
  return `<div class="mod-list">${listing.mods
    .map((mod) => {
      const delta = mod.delta === null ? '' : `<span class="delta ${deltaClass(mod.delta)}">${mod.delta > 0 ? '+' : ''}${mod.delta}</span>`;
      const tag =
        mod.label && mod.label !== 'explicit'
          ? `<span class="mod-tag mod-tag-${esc(mod.label)}">${esc(mod.label)}</span>`
          : '';
      const rawLabel = String(mod.label || mod.type || '').toLowerCase();
      const colorLabel = /^corrupted/.test(rawLabel)
        ? 'corrupted'
        : rawLabel === 'prefix' || rawLabel === 'suffix' || rawLabel === 'explicit' || rawLabel === 'implicit'
          ? 'explicit'
          : rawLabel || (mod.type === 'explicit' || mod.type === 'implicit' ? 'explicit' : '');
      const color = MOD_COLORS[colorLabel] || 'var(--text)';
      return `<div class="mod-row mod-${esc(mod.type)}">
        <span class="mod-text mod-color-${esc(colorLabel)}" style="color:${color}">${esc(mod.text)}${tag}</span>
        ${delta}
      </div>`;
    })
    .join('')}</div>`;
}

function listingHtml(listing, openSet, game = 'poe1') {
  const isOpen = openSet.has(listing.id);
  const gggDetail = Boolean(
    listing.preview &&
      ((Array.isArray(listing.displayMods) && listing.displayMods.length) ||
        (Array.isArray(listing.preview.properties) && listing.preview.properties.length) ||
        (Array.isArray(listing.preview.tags) && listing.preview.tags.length) ||
        listing.preview.description ||
        (Array.isArray(listing.preview.requirements) && listing.preview.requirements.length))
  );
  const corruptedChip = listing.corrupted ? `<span class="chip chip-warn">corrupted</span>` : '';
  const age = listedAgo(listing.indexed);
  const gemLabel = listing.gem
    ? [
        listing.gemLevel ? `Level ${listing.gemLevel}${listing.gemLevelMax ? ' (max)' : ''}` : 'Gem',
        Number.isFinite(listing.quality) ? `${listing.quality}% quality` : ''
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const qualityLabel =
    listing.gem && Number.isFinite(listing.quality) ? `${listing.quality}% quality` : '';
  const cardLabel = listing.card
    ? `Stock ${Number.isFinite(listing.stackSize) ? `×${listing.stackSize}` : '—'}`
    : '';
  const ilvlLabel =
    !listing.gem && Number.isFinite(listing.ilvl) ? `ilvl ${listing.ilvl}` : '';
  const socketLabel =
    game !== 'poe1' && Number.isFinite(listing.sockets)
      ? `${listing.sockets} socket${listing.sockets === 1 ? '' : 's'}`
      : '';
  const ageLabel = age;
  const showState = !listing.card && !/^(currency|divination card)$/i.test(String(listing.rarity || ''));
  const stateLabel = showState && listing.corrupted ? 'Corrupted' : '';
  const middleBits = [
    qualityLabel ? `<span class="listing-quality">${esc(qualityLabel)}</span>` : '',
    cardLabel ? `<span class="listing-quality">${esc(cardLabel)}</span>` : ''
  ].filter(Boolean);

  return `
    <article class="listing ${isOpen ? 'is-open' : ''}" data-listing="${esc(listing.id)}">
      <button class="listing-head" data-listing-toggle="${esc(listing.id)}" aria-expanded="${isOpen}">
        ${priceHtml(listing.price)}
        <span class="listing-middle">${middleBits.join('')}</span>
        <span class="listing-tail">
          ${stateLabel ? '<span class="listing-state is-corrupted" title="Corrupted" aria-label="Corrupted">C</span>' : ''}
          <span class="listing-ilvl">${esc(ilvlLabel)}</span>
          <span class="listing-age" ${listing.indexed ? `title="${esc(new Date(listing.indexed).toLocaleString())}"` : ''}>${esc(ageLabel)}</span>
        </span>
        <svg class="icon chevron"><use href="#i-chevron" /></svg>
      </button>
      <div class="listing-detail ${isOpen && gggDetail ? 'listing-detail-ggg' : ''}" ${isOpen ? '' : 'hidden'}>
        <div class="listing-detail-head">
          <div class="listing-account">${esc(listing.account)} · ${esc(listing.typeLine)}</div>
          <button class="btn listing-trade listing-trade-app" data-listing-open-trade="${esc(listing.id)}" title="Open this listing's base and rolls in Nyxih Trade Search">
            <svg class="icon"><use href="#i-trade" /></svg>
            <span>Open in Trade</span>
          </button>
          <button class="btn listing-trade" data-listing-trade="${esc(listing.id)}" title="Open this listing's base and exact rolls on the trade site">
            <svg class="icon"><use href="#i-external" /></svg>
            <span>Open in browser</span>
          </button>
        </div>
        ${
          listing.affixes && (listing.affixes.emptyPrefixes || listing.affixes.emptySuffixes)
            ? `<div class="listing-affixes">
                 ${listing.affixes.emptyPrefixes ? `<span class="chip">open prefix ${listing.affixes.emptyPrefixes}</span>` : ''}
                 ${listing.affixes.emptySuffixes ? `<span class="chip">open suffix ${listing.affixes.emptySuffixes}</span>` : ''}
               </div>`
            : ''
        }
        ${isOpen && gggDetail ? gggListingDetailHtml(listing) : modRowsHtml(listing)}
        ${listing.corrupted && !(isOpen && gggDetail) ? '<div class="listing-corrupted">Corrupted</div>' : ''}
      </div>
    </article>`;
}

function listingRowsHtml(listings, openSet, game = 'poe1') {
  return (Array.isArray(listings) ? listings : [])
    .map((listing) => listingHtml(listing, openSet, game))
    .join('');
}

function baseImplicitRowHtml(result, ctx = {}) {
  if (!result?.baseImplicit) return '';
  const base = result.baseImplicitBase || result.item?.baseType || 'the base type';
  const text = String(result.baseImplicit || '').replace(/\s*\n\s*/g, ' ');
  const baseOn = ctx.exactBase === true || (ctx.exactBase === undefined && result.exactBase === true);
  return `<div class="stat-row price-base-implicit-row stat-row-implicit ${baseOn ? '' : 'is-off'}" title="Base implicit — guaranteed while Exact base is on (${esc(base)})">
    <button class="check" data-action="exact-base" aria-pressed="${baseOn}" aria-label="Toggle exact base (base implicit)" title="${baseOn ? 'Exact base is on — this base implicit is guaranteed. Click to search all bases in the class.' : 'Exact base is off — this base implicit is not guaranteed. Click to search this exact base only.'}">
      <svg class="icon"><use href="#i-check" /></svg>
    </button>
    <div class="stat-body">
      <div class="stat-label">
        <span class="stat-tier-badge tier-implicit" title="Base implicit">I</span>
        <span class="stat-name"><span class="stat-text">${esc(text)}</span></span>
      </div>
    </div>
  </div>`;
}

function priceExactBaseRowHtml(result, ctx = {}) {
  const item = result?.item;
  if (!item || result.currency || result.gem || result.map || item.rarity === 'unique') return '';
  const baseName = item.tradeBase || item.baseType || item.typeLine || '';
  if (!baseName) return '';
  const exceptionalBase =
    ctx.mode === 'base' &&
    item.exceptional === true &&
    /^Exceptional\s+/i.test(String(item.baseType || ''));
  const displayBase = exceptionalBase ? item.baseType : baseName;
  const exceptionalNote = exceptionalBase
    ? ` The trade type is ${baseName}; Exceptional is matched with Normal rarity and the exceptional quality/socket filter.`
    : '';
  const baseOn = ctx.exactBase === true || (ctx.exactBase === undefined && result.exactBase === true);
  return `<div class="stat-row price-exact-base-row">
    <button class="check" data-action="exact-base" aria-pressed="${baseOn}" aria-label="Search only this exact base" title="${esc(baseOn ? 'Searching this exact base only, together with the selected mods' : 'Searching all bases in this class. Tick to search only this exact base with the selected mods.')}${esc(exceptionalNote)}">
      <svg class="icon"><use href="#i-check" /></svg>
    </button>
    <div class="stat-body">
      <div class="stat-label"><span class="stat-name"><span class="stat-text">Exact base only: ${esc(displayBase)}</span></span></div>
    </div>
  </div>`;
}

export function itemDisplayTitle(item) {
  if (!item) return '';
  const rarity = String(item.rarity || '').trim().toLowerCase();
  if (rarity === 'unique') return item.name || item.baseType || item.typeLine || '';
  return item.baseType || item.name || item.typeLine || '';
}

function rarityLabelText(rarity) {
  const value = String(rarity || '').trim();
  if (!value) return '';
  return value.replace(/(^|[\s_-])([a-z])/g, (_, separator, letter) => `${separator}${letter.toUpperCase()}`);
}

function rarityControlHtml(result, ctx = {}) {
  const rarity = String(result?.item?.rarity || '').trim().toLowerCase();
  if (!rarity) return '';
  const label = rarityLabelText(rarity);
  const filterable =
    result?.rarityFilterable === true && ['normal', 'magic', 'rare'].includes(rarity);
  if (!filterable) {
    return `<span class="inline-ilvl inline-rarity-plain"><span>${esc(label)}</span></span>`;
  }
  const isAny = Array.isArray(ctx.rarities) && ctx.rarities.length === 0;
  const on = !isAny;
  const title = on ? 'Uncheck to search any rarity' : `Check to search only ${label} rarity`;
  return `<span class="inline-ilvl inline-rarity ${on ? 'is-on' : ''}">
    <button class="socket-check" data-action="rarity-filter" aria-pressed="${on}" aria-label="Toggle ${esc(label)} rarity filter" title="${esc(title)}">
      <svg class="icon"><use href="#i-check" /></svg>
    </button>
    <span>${esc(label)}</span>
  </span>`;
}

function maxIlvlControlHtml(result, ctx = {}) {
  const item = result?.item;
  if (!item || result?.maxIlvlFilterable !== true || !Number.isFinite(item.itemLevel)) return '';
  const maxValue = Number.isFinite(ctx.maxs?.['misc.ilvl']) ? ctx.maxs['misc.ilvl'] : item.itemLevel;
  const on = Number.isFinite(ctx.maxs?.['misc.ilvl']);
  return `<span class="inline-ilvl inline-max-ilvl ${on ? 'is-on' : ''}">
    <button class="socket-check" data-action="max-ilvl-filter" aria-pressed="${on}" aria-label="Toggle maximum item-level filter" title="${on ? 'Disable the maximum item-level filter' : 'Enable the maximum item-level filter'}">
      <svg class="icon"><use href="#i-check" /></svg>
    </button>
    <span>max ilvl</span>
    <input class="inline-ilvl-input" type="number" min="1" max="100" step="1" value="${esc(maxValue)}" data-max="misc.ilvl" aria-label="Maximum Item Level" ${on ? '' : 'disabled'} />
  </span>`;
}

const GGG_CURRENCY_NAMES = {
  chaos: 'Chaos Orb',
  divine: 'Divine Orb',
  exalted: 'Exalted Orb',
  regal: 'Regal Orb',
  alch: 'Orb of Alchemy',
  alchemy: 'Orb of Alchemy',
  vaal: 'Vaal Orb',
  annul: 'Orb of Annulment',
  annulment: 'Orb of Annulment',
  mirror: 'Mirror of Kalandra',
  transmute: 'Orb of Transmutation',
  transmutation: 'Orb of Transmutation',
  aug: 'Orb of Augmentation',
  augment: 'Orb of Augmentation',
  augmentation: 'Orb of Augmentation',
  alteration: 'Orb of Alteration',
  chance: 'Orb of Chance',
  scouring: 'Orb of Scouring',
  blessed: 'Blessed Orb',
  regret: 'Orb of Regret',
  chromatic: 'Chromatic Orb',
  jeweller: "Jeweller's Orb",
  jewellers: "Jeweller's Orb",
  fusing: 'Orb of Fusing',
  binding: 'Orb of Binding',
  unmaking: 'Orb of Unmaking',
  horizon: 'Orb of Horizons',
  harbinger: "Harbinger's Orb",
  engineers: "Engineer's Orb",
  ancient: 'Ancient Orb',
  scroll: 'Scroll of Wisdom',
  wisdom: 'Scroll of Wisdom'
};

function gggCurrencyLabel(code) {
  const raw = String(code || '').trim();
  const key = raw.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return GGG_CURRENCY_NAMES[key] || (/\borb\b/i.test(raw) ? raw : `${raw || 'Currency'} Orb`);
}

/**
 * Small 7-day change-trend graph for bulk items. poe.ninja's exchange overview
 * supplies recent percentage-change samples (the final point is the 7-day
 * change); draw them around zero with the same green/red semantics as the
 * market window.
 */
function currencyTrendHtml(currency) {
  const c = currency || {};
  const data = (Array.isArray(c.sparkline) ? c.sparkline : [])
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value));
  if (data.length < 2) return '';
  const width = 112;
  const height = 28;
  const padX = 2;
  const padY = 3;
  const min = Math.min(0, ...data);
  const max = Math.max(0, ...data);
  const span = max - min || 1;
  const xFor = (index) => padX + (index / (data.length - 1)) * (width - padX * 2);
  const yFor = (value) => padY + ((max - value) / span) * (height - padY * 2);
  const points = data
    .map((value, index) => `${xFor(index).toFixed(1)},${yFor(value).toFixed(1)}`)
    .join(' ');
  const last = data[data.length - 1];
  const change = Number.isFinite(c.change) ? c.change : last;
  const up = change >= 0;
  const title = `poe.ninja 7-day change trend: ${change > 0 ? '+' : ''}${Math.round(change * 100) / 100}%`;
  return `<span class="currency-trend" title="${esc(title)}">
    <svg class="currency-spark ${up ? 'is-up' : 'is-down'}" viewBox="0 0 ${width} ${height}" role="img" aria-label="7-day price trend">
      <line class="currency-spark-base" x1="${padX}" y1="${yFor(0).toFixed(1)}" x2="${width - padX}" y2="${yFor(0).toFixed(1)}" />
      <polyline points="${points}" />
      <circle cx="${xFor(data.length - 1).toFixed(1)}" cy="${yFor(last).toFixed(1)}" r="2" />
    </svg>
  </span>`;
}

const CURRENCY_UNIT_NAMES = {
  chaos: 'Chaos Orb',
  divine: 'Divine Orb',
  exalted: 'Exalted Orb'
};

const CURRENCY_UNIT_LABELS = {
  chaos: 'chaos',
  divine: 'divine',
  exalted: 'exalted'
};

function currencyUnitIcon(currency, unit) {
  if (unit === 'divine') return currency.divineIcon || null;
  if (unit === 'exalted') return currency.exaltedIcon || null;
  if (unit === 'chaos') return currency.chaosIcon || null;
  return currency.icon || null;
}

/**
 * Pick the unit to show for a bulk value.
 *
 * PoE1: chaos below 1 divine, divine above it (as before).
 * PoE2: poe.ninja's primary is divine; show exalted below 1 divine (the way
 * PoE2 items are normally quoted), divine from 1 divine up. Live fallback
 * values stay in the currency GGG quoted them in.
 */
export function currencyValueFor(currency, entry = currency) {
  const c = currency || {};
  const primary = String(c.primary || c.base || 'chaos');
  const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : null);
  if (c.source === 'live' || c.source === 'base') {
    return {
      unit: c.source === 'base' ? 'chaos' : String(c.base || primary),
      value: num(entry.lowest ?? entry.value ?? c.lowest)
    };
  }
  const divine = num(entry.divine ?? (primary === 'divine' ? entry.value ?? entry.lowest : null));
  const exalted = num(entry.exalted);
  const chaos = num(entry.chaos ?? (primary === 'chaos' ? entry.value ?? entry.lowest : null));
  if (primary === 'divine') {
    if (divine !== null && divine >= 1) return { unit: 'divine', value: divine };
    if (exalted !== null) return { unit: 'exalted', value: exalted };
    if (chaos !== null) return { unit: 'chaos', value: chaos };
    return { unit: 'divine', value: divine };
  }
  if (divine !== null && divine >= 1) return { unit: 'divine', value: divine };
  if (chaos !== null) return { unit: 'chaos', value: chaos };
  if (exalted !== null) return { unit: 'exalted', value: exalted };
  return { unit: primary, value: num(entry.value ?? entry.lowest) };
}

export function formatCurrencyValue(value, unit) {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  if (value < 0.01) return '<0.01';
  if (unit === 'exalted') {
    return value < 10 ? value.toFixed(2) : String(Math.round(value * 100) / 100);
  }
  if (value < 1) return value.toFixed(2);
  return String(Math.round(value * 100) / 100);
}

/** Volume is published in the primary unit; show it in the chosen value unit for PoE2. */
function currencyVolumeFor(currency, displayUnit) {
  const c = currency || {};
  const primary = String(c.primary || c.base || 'chaos');
  let volume = Number(c.volume || 0);
  let unit = primary;
  if (
    c.source === 'poe.ninja' &&
    primary === 'divine' &&
    displayUnit === 'exalted' &&
    Number.isFinite(Number(c.rates?.exalted))
  ) {
    volume *= Number(c.rates.exalted);
    unit = 'exalted';
  }
  return { volume, unit };
}

function gggPropertyClass(name, index) {
  const property = String(name || '').toLowerCase();
  if (/fire/.test(property)) return 'ggg-val-fire';
  if (/cold/.test(property)) return 'ggg-val-cold';
  if (/lightning/.test(property)) return 'ggg-val-lightning';
  if (/chaos/.test(property)) return 'ggg-val-chaos';
  if (/elemental/.test(property)) {
    return ['ggg-val-fire', 'ggg-val-cold', 'ggg-val-lightning'][index] || 'ggg-val';
  }
  return 'ggg-val';
}

function gggModColor(mod) {
  const label = String(mod.label || mod.type || 'explicit').toLowerCase();
  if (['rune', 'bonded', 'corrupted', 'enchant'].includes(label)) return 'var(--poe-mod-rune)';
  if (label === 'desecrated' || label === 'veiled') return 'var(--poe-mod-desecrated)';
  if (label === 'fractured') return 'var(--poe-mod-fractured)';
  if (label === 'forgemarked') return 'var(--poe-mod-sanctified)';
  return 'var(--poe-mod-explicit)';
}

function gggFormatStat(value) {
  if (!Number.isFinite(value)) return '';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function gggModRowsHtml(mods) {
  const helper = (typeof window !== 'undefined' && window.NyxihSearchCard) || {};
  return (Array.isArray(mods) ? mods : [])
    .map((mod, index, all) => {
      const label = String(mod.label || mod.type || 'explicit').toLowerCase();
      const color = gggModColor(mod);
      const newGroup = index > 0 && String(all[index - 1].type || '') !== String(mod.type || '');
      const groupClass = newGroup ? ' ggg-mod-new-group' : '';
      if (label === 'grant') {
        return `<div class="ggg-mod ggg-grant${groupClass}" title="Granted skill">
          <span class="ggg-grant-icon">${mod.icon ? `<img src="${esc(mod.icon)}" alt="" loading="lazy" />` : ''}</span>
          <span class="ggg-mod-text" style="color:${color}">${esc(mod.text)}</span>
        </div>`;
      }
      const affixes = helper.modAffixes ? helper.modAffixes(mod) : [];
      const tiers = affixes.filter((part) => part.tier);
      const hoverTiers = affixes.filter((part) => part.hoverTier);
      const hoverNames = affixes.filter((part) => part.hoverName);
      const joinParts = (parts, pick) =>
        parts
          .map((part) => `<span class="ggg-tier ggg-tier-${part.cls}">${esc(pick(part))}</span>`)
          .join('<span class="ggg-tier-sep">+</span>');
      const baseTier = tiers.length ? joinParts(tiers, (part) => part.tier) : '';
      const hoverTier = hoverTiers.length ? joinParts(hoverTiers, (part) => part.hoverTier) : '';
      const hoverName = hoverNames.length ? joinParts(hoverNames, (part) => part.hoverName) : '';
      const hoverText = helper.modHoverText ? helper.modHoverText(mod) : '';
      const origin =
        mod.bonded || label === 'bonded'
          ? 'Bonded rune modifier'
          : label === 'rune'
            ? 'Socketed rune modifier'
            : label === 'implicit'
              ? 'Item implicit'
              : label === 'fractured'
                ? 'Fractured modifier'
                : label === 'desecrated'
                  ? 'Desecrated (Abyss) modifier'
                  : label === 'veiled'
                    ? 'Unrevealed Abyss modifier'
                  : 'Item explicit modifier';
      const abyssClass = label === 'desecrated' || label === 'veiled' ? ' ggg-mod-desecrated' : '';
      return `<div class="ggg-mod${groupClass}${abyssClass}" title="${esc(`${origin}${hoverText ? ` · ${hoverText}` : ''}`)}">
        <span class="ggg-mod-tier">
          <span class="ggg-tier-base">${baseTier}</span>
          ${hoverTier ? `<span class="ggg-tier-hover">${hoverTier}</span>` : ''}
        </span>
        <span class="ggg-mod-text" style="color:${color}">${esc(mod.text)}</span>
        <span class="ggg-mod-name">${hoverName ? `<span class="ggg-name-hover">${hoverName}</span>` : ''}</span>
      </div>`;
    })
    .join('');
}

/**
 * The Price Checker's listings use the same GGG card front as Trade Search:
 * art + rarity-tinted tooltip + price/actions panel. Data comes from the
 * enriched listing (preview/stats/displayMods/runes) built in priceCheck.
 */
export function gggListingDetailHtml(listing) {
  const rarity = gggRarity(listing.rarity);
  const preview = listing.preview || {};
  const isGem =
    Boolean(preview.gem) ||
    listing.rarity === 'gem' ||
    /gem/i.test(String(listing.itemClass || ''));
  const gemSockets = Array.isArray(preview.gemSockets) ? preview.gemSockets : [];
  const tags = Array.isArray(preview.tags) ? preview.tags : [];
  const description = String(preview.description || '');
  const fullName = String(listing.name || '').trim();
  const typeLine = String(listing.typeLine || listing.baseType || '').trim();
  const title = fullName && fullName !== typeLine ? fullName : typeLine || fullName || 'Unknown item';
  const subtitle = typeLine && typeLine !== title ? typeLine : '';
  const propertyRows = (preview.properties || [])
    .map((property) => {
      if (property.inline) {
        const segments = Array.isArray(property.segments) ? property.segments : [];
        const sentence = segments
          .map((segment) =>
            segment.value
              ? `<strong class="${gggPropertyClass(property.name, 0)}${Number(segment.style) === 1 ? ' ggg-val-aug' : ''}">${esc(segment.text)}</strong>`
              : `<span class="ggg-prop-text">${esc(segment.text)}</span>`
          )
          .join('');
        return `<div class="ggg-prop ggg-prop-line">${sentence || esc(property.name)}</div>`;
      }
      const values = (property.values || [])
        .map(
          (value, valueIndex) =>
            `<strong class="${gggPropertyClass(property.name, valueIndex)}">${esc(value)}</strong>`
        )
        .join('<span class="ggg-prop-sep">, </span>');
      return `<div class="ggg-prop"><span class="ggg-prop-label">${esc(property.name)}:</span>${values}</div>`;
    })
    .join('');
  const requirementText = (preview.requirements || [])
    .map((requirement) =>
      /^Level$/i.test(requirement.name)
        ? `Level: ${requirement.values.join(', ')}`
        : `${requirement.values.join(', ')} ${requirement.name}`
    )
    .join(', ');
  const metaLines = [];
  if (!(isGem && !(Number(listing.ilvl) > 0)) && Number.isFinite(Number(listing.ilvl))) {
    metaLines.push(`Item Level: <strong>${esc(listing.ilvl)}</strong>`);
  }
  if (requirementText) metaLines.push(`Requires: <strong>${esc(requirementText)}</strong>`);
  const socketsHtml = gemSockets.length
    ? `<div class="ggg-gem-sockets" aria-label="Gem sockets">${gemSockets
        .map(
          (socket) =>
            `<span class="ggg-gem-socket" title="Gem socket${socket && socket !== 'W' ? ` (${esc(socket)})` : ''}"></span>`
        )
        .join('')}</div>`
    : '';
  const tagsHtml = tags.length
    ? `<div class="ggg-tags">${tags.map((tag) => `<span class="ggg-tag">${esc(tag)}</span>`).join('')}</div>`
    : '';
  const descriptionHtml = description
    ? `<div class="ggg-description">${esc(description)}</div>`
    : '';
  const flavourText = String(preview.flavourText || '');
  const flavourHtml = flavourText
    ? `<div class="ggg-flavour">${esc(flavourText)}</div>`
    : '';
  const mods = gggModRowsHtml(listing.displayMods || []);
  const priceAmount = Number.isFinite(Number(listing.price?.amount))
    ? Number(listing.price.amount)
    : listing.price?.amount;
  const fullCurrency = gggCurrencyLabel(listing.price?.currency);
  const buyout =
    priceAmount !== undefined && listing.price?.currency
      ? `<div class="ggg-buyout">${esc(`-B/O ${priceAmount} ${fullCurrency}`)}</div>`
      : '';
  const stats = [
    ['dps', 'DPS'],
    ['pdps', 'Physical DPS'],
    ['edps', 'Elemental DPS']
  ]
    .filter(([key]) => Number.isFinite(Number(listing.stats?.[key])))
    .map(
      ([key, label]) =>
        `<div class="ggg-stat"><span>${esc(label)}:</span><strong>${gggFormatStat(Number(listing.stats[key]))}</strong></div>`
    )
    .join('');
  return `<div class="price-detail-ggg rarity-frame-${rarity}">
    <div class="ggg-head">
      <div class="ggg-title">${esc(title)}</div>
      ${subtitle ? `<div class="ggg-subtitle">${esc(subtitle)}</div>` : ''}
    </div>
    ${socketsHtml}
    ${tagsHtml}
    ${propertyRows ? `<div class="ggg-props">${propertyRows}</div>` : ''}
    ${metaLines.length ? `<div class="ggg-divider ggg-divider-props"></div><div class="ggg-meta">${metaLines.map((line) => `<div class="ggg-meta-line">${line}</div>`).join('')}</div>` : ''}
    ${mods ? `<div class="ggg-divider"></div><div class="ggg-mods">${mods}</div>` : ''}
    ${descriptionHtml}
    ${listing.corrupted ? '<div class="ggg-corrupt">Corrupted</div>' : ''}
    ${flavourHtml}
    ${buyout}
    ${stats ? `<div class="ggg-stats">${stats}</div>` : ''}
  </div>`;
}

function gggRarity(value) {
  const rarity = String(value || 'normal').toLowerCase();
  return ['unique', 'rare', 'magic', 'normal'].includes(rarity) ? rarity : 'normal';
}

function filtersHtml(result, ctx = {}, headerHtml = '') {
  // Base mode is driven by the actual switch, not inferred from whichever rows
  // happen to be enabled: base searches show properties + fractured affixes only.
  const baseItemMode = ctx.mode === 'base';
  const busy = ctx.tradeStatus === 'loading' || Boolean(ctx.busy);
  const hasItem = Boolean(ctx.lastItemText) || Boolean(result.item);
  const searchDisabled = busy || !hasItem;
  const searchLabel = busy ? 'Searching…' : ctx.dirty ? 'Search •' : 'Search';
  const relaxable = (result.filters || []).some((filter) => {
    const fid = filter.key || filter.id;
    const enabled = Array.isArray(ctx.enabledIds) ? ctx.enabledIds.includes(fid) : filter.enabled;
    return enabled && !filter.presence && !filter.exact &&
      Number.isFinite(Number(filter.min)) && Number(filter.min) > 0;
  });
  const searchButton = `
      <div class="stat-actions">
        <button class="btn btn-primary ${ctx.dirty ? 'is-dirty' : ''}" data-action="search" ${searchDisabled ? 'disabled' : ''}
          title="${busy ? 'Searching the trade site…' : ctx.dirty ? 'Filters changed — run the search' : 'Run a search with these filters'}">
          ${searchLabel}
        </button>
        ${relaxable ? `<button class="btn btn-ghost btn-relax" type="button" data-action="relax-stats" ${busy ? 'disabled' : ''}
          title="Lower every enabled numeric minimum by 10%. The same stat types stay required; no stat row is dropped or retyped.">Relax −10%</button>` : ''}
      </div>`;

  if (result.currency) {
    const c = result.currency;
    const source =
      c.source === 'poe.ninja' ? 'poe.ninja' : c.source === 'live' ? 'GGG exchange' : 'reference';
    const plural =
      {
        Forgemarks: 'forgemarks',
        SoulCores: 'soul cores',
        Runes: 'runes',
        Essences: 'essences',
        Fragments: 'fragments',
        Abyss: 'abyssal bones',
        UncutGems: 'uncut gems',
        LineageSupportGems: 'lineage gems',
        Idols: 'idols',
        Ritual: 'ritual items',
        Expedition: 'expedition items',
        Delirium: 'liquid emotions',
        Breach: 'breach items',
        Verisium: 'verisium items',
        Astrolabe: 'astrolabes',
        Runegraft: 'runegrafts',
        AllflameEmber: 'allflame embers',
        EnshroudingCrystal: 'enshrouding crystals',
        Thread: 'threads',
        Omen: 'omens',
        Tattoo: 'tattoos',
        DeliriumOrb: 'delirium orbs',
        Artifact: 'artifacts',
        DjinnCoin: 'djinn coins',
        Ducat: 'ducats',
        Oil: 'oils',
        DivinationCard: 'divination cards',
        Fragment: 'fragments',
        Fossil: 'fossils',
        Essence: 'essences',
        Resonator: 'resonators',
        Currency: 'currencies'
      }[c.category] || 'prices';

    // Sibling prices use the same adaptive unit as the headline: PoE1
    // chaos/divine, PoE2 exalted/divine.
    const priceCell = (entry) => {
      const view = currencyValueFor(c, entry);
      const icon = currencyUnitIcon(c, view.unit);
      return `${formatCurrencyValue(view.value, view.unit)}${
        icon
          ? `<img class="coin" src="${esc(icon)}" alt="" title="${esc(CURRENCY_UNIT_NAMES[view.unit] || view.unit)}" />`
          : ''
      }`;
    };

    const familyTotal = Number(c.familyTotal);
    const game = result.item?.game === 'poe2' ? 'poe2' : 'poe1';
    const shownCount = (c.siblings || []).length;
    const nearest =
      c.source === 'poe.ninja' && Number.isFinite(familyTotal) && familyTotal > shownCount + 1
        ? ` · nearest ${shownCount} of ${familyTotal}`
        : '';
    const siblings = (c.siblings || [])
      .map(
        (entry) => `<li class="sibling" data-info-item data-info-id="${esc(entry.id || '')}" data-info-name="${esc(entry.name || '')}" data-info-game="${game}">
          <button class="sibling-toggle" type="button" data-info-toggle aria-expanded="false" title="Click for item details">
            ${
              entry.icon
                ? `<img class="sibling-icon" src="${esc(entry.icon)}" alt="" />`
                : '<span class="sibling-icon"></span>'
            }
            <span class="sibling-name">${esc(entry.name)}</span>
            <span class="sibling-price">${priceCell(entry)}</span>
            <span class="sibling-caret" aria-hidden="true">▸</span>
          </button>
          <div class="sibling-detail" data-info-panel hidden></div>
        </li>`
      )
      .join('');

    return `<section class="card">
      <div class="card-head">
        <span class="eyebrow">Bulk exchange</span>
        <span class="chip">${source}</span>
      </div>
      ${siblings ? `<div class="sibling-head">Other ${plural}${nearest}</div><ul class="sibling-list">${siblings}</ul>` : ''}
    </section>`;
  }

  if (!result.filters.length) {
    const description = result.gem
      ? `Gem — ${[
          result.gem.level ? `level ${result.gem.level}${result.gem.maxLevel ? ' (max)' : ''}` : null,
          result.gem.quality ? `${result.gem.quality}% quality` : null,
          result.gem.transfigured ? 'transfigured' : null,
          result.gem.imbued ? 'imbued' : null,
          result.gem.supports?.length
            ? `supported by ${result.gem.supports.map((s) => `level ${s.level} ${s.name}`).join(', ')}`
            : null,
          result.gem.corrupted ? 'corrupted' : null
        ]
          .filter(Boolean)
          .join(', ') || 'by name'}`
      : result.map
        ? `Map — ${[
            result.map.tier ? `tier ${result.map.tier}` : null,
            result.map.unique ? 'unique' : null,
            result.map.ravaged ? 'blight-ravaged' : result.map.blighted ? 'blighted' : null,
            result.item && result.item.corrupted ? 'corrupted' : null
          ]
            .filter(Boolean)
            .join(', ') || 'by category and tier'}`
        : result.item && result.item.fixedMods
          ? 'Fixed unique — base modifiers are identical on every copy. Corruption can still add an implicit.'
          : result.item && result.item.rarity === 'unique'
            ? 'Unique — compared by name and base type.'
            : 'No stat filters for this item.';

    return `<section class="card">
      ${headerHtml ? `${headerHtml}<div class="stat-divider"></div>` : ''}
      <div class="card-head"><span class="eyebrow">Filters</span></div>
      <p class="muted small" style="margin:0">${description}</p>
      ${
        priceExactBaseRowHtml(result, ctx) || result.baseImplicit
          ? `<div class="stat-list price-base-implicit-list">${priceExactBaseRowHtml(result, ctx)}${
              result.baseImplicit ? baseImplicitRowHtml(result, ctx) : ''
            }</div>`
          : ''
      }
      ${
        Array.isArray(result.unmatched) && result.unmatched.length
          ? `<div class="unmatched-block">
               <div class="stat-section-label">Not searched — no matching trade filter</div>
               <ul class="unmatched-list">${result.unmatched.map((text) => `<li>${esc(text)}</li>`).join('')}</ul>
             </div>`
          : ''
      }
      ${commerceBlockHtml(result, ctx)}
      ${result.previewOnly ? '<p class="preview-hint">Preview only — adjust the checked filters and values, then press Search.</p>' : ''}
      ${
        result.uniqueStatsRelaxed && (result.filters || []).some((filter) => filter.corrupted)
          ? '<p class="preview-hint corrupted-roll-hint">Corrupted unique rolls can sit above or below the normal ranges (including fixed values such as +119(100) Spirit). These boxes keep the item’s rolled values — edit the minimums and press Search to narrow the result, or untick rows you do not want to constrain.</p>'
          : ''
      }
      ${searchButton}
    </section>`;
  }

  const rowHtml = (filter) => {
    // Hybrid/pure pairs can share a GGG stat id; the main process gives each
    // row a unique key so ticks and minimums never bleed between rows.
    const fid = filter.key || filter.id;
    // While the selection is dirty (changed but not searched), render from the
    // pending state so ticks and values are visible immediately.
    const enabled = Array.isArray(ctx.enabledIds)
      ? ctx.enabledIds.includes(fid)
      : Boolean(filter.enabled);
    const pendingMin = ctx.mins && Number.isFinite(ctx.mins[fid]) ? ctx.mins[fid] : null;
    const hasPendingMax = Boolean(
      ctx.maxs && Object.prototype.hasOwnProperty.call(ctx.maxs, fid)
    );
    const pendingMax = hasPendingMax ? ctx.maxs[fid] : null;
    // Extra skill-level rows stay fully editable and never write a max. T1 and
    // unique level rows start at the printed value; lower rare tiers use the
    // ordinary 5% floor alike every other numeric rare row.
    const levelDefault = Boolean(filter.exact);
    const minValue = pendingMin === null ? filter.min : pendingMin;
    const maxValue = hasPendingMax
      ? Number.isFinite(pendingMax) ? pendingMax : ''
      : filter.max;

    // Presence filters (mercenary skills/supports, "Cannot be Frozen") have no
    // value to set — showing min/max boxes full of zeros is noise.
    const hasValue =
      !filter.presence &&
      (Number.isFinite(minValue) || Number.isFinite(maxValue) || Boolean(filter.bounds));
    const value = Number.isFinite(minValue) ? minValue : '';
    const valueText = pendingMin === null ? oneDecimalDisplay(value) : String(value);
    const maxValueText = hasPendingMax
      ? Number.isFinite(maxValue) ? String(maxValue) : ''
      : oneDecimalDisplay(maxValue);
    // Original item roll for property rows (Armour, Evasion, Energy Shield,
    // Ward, DPS, links, …); shown in parentheses next to the search label.
    const propertyRollText =
      filter.property && Number.isFinite(Number(filter.roll))
        ? filter.rollText || String(filter.roll)
        : '';

    // Typed values may sit outside the affix band; highlight rather than block.
    const outsideBand =
      !filter.pseudo &&
      Boolean(filter.bounds) &&
      Number.isFinite(minValue) &&
      (minValue < filter.bounds.min || minValue > filter.bounds.max);

    // Uniques have one fixed roll band; a range slider is the natural control and
    // lets the minimum be lowered all the way to the band floor.
    const uniqueSlider = false;
    const sliderStep =
      Number.isInteger(filter.bounds?.min) && Number.isInteger(filter.bounds?.max) ? 1 : 0.1;
    const sliderValue = uniqueSlider
      ? Math.min(filter.bounds.max, Math.max(filter.bounds.min, Number(value) || filter.bounds.min))
      : value;
    const sliderFill = uniqueSlider
      ? Math.max(0, Math.min(100, ((sliderValue - filter.bounds.min) / (filter.bounds.max - filter.bounds.min)) * 100))
      : 0;
    const sliderDecimals = sliderStep < 1 ? 1 : 0;
    const parts = Array.isArray(filter.parts) ? filter.parts : [];
    const partValues =
      ctx.parts && Array.isArray(ctx.parts[fid])
        ? ctx.parts[fid]
        : parts.map((part) => (Number.isFinite(part.value) ? part.value : part.min));
    const uniqueParts =
      parts.length > 1
        ? [parts[0], parts[parts.length - 1]]
        : [
            { min: filter.bounds?.min ?? 0, max: filter.bounds?.max ?? 0 },
            { min: filter.bounds?.min ?? 0, max: filter.bounds?.max ?? 0 }
          ];
    const uniqueValues =
      parts.length > 1
        ? [partValues[0], partValues[partValues.length - 1]]
        : [
            Number.isFinite(minValue) ? minValue : uniqueParts[0].min,
            Number.isFinite(maxValue) ? maxValue : uniqueParts[1].max
          ];
    const overallMin = uniqueParts[0].min;
    const overallMax = uniqueParts[1].max;
    const handlePct = (value) =>
      overallMax > overallMin
        ? Math.max(0, Math.min(100, ((value - overallMin) / (overallMax - overallMin)) * 100))
        : 0;
    const dualHandleInput = uniqueSlider
      ? `<span class="roll-dual-wrap" data-roll-dual-single="${parts.length <= 1 ? '1' : '0'}">
          <span class="roll-dual-rail" data-roll-rail="${esc(fid)}">
             <span class="roll-dual-fill" style="left:${handlePct(uniqueValues[0])}%;right:${100 - handlePct(uniqueValues[1])}%"></span>
             ${Number.isFinite(filter.bounds.roll) ? `<span class="roll-dual-tick" style="left:${handlePct(filter.bounds.roll)}%" title="Item roll: ${filter.bounds.roll}"></span>` : ''}
            <button class="roll-dual-handle" data-roll-handle="${esc(fid)}" data-roll-handle-index="0"
               style="left:${handlePct(uniqueValues[0])}%" aria-label="Low roll"></button>
            <button class="roll-dual-handle" data-roll-handle="${esc(fid)}" data-roll-handle-index="1"
               style="left:${handlePct(uniqueValues[1])}%" aria-label="High roll"></button>
           </span>
           <span class="roll-readout">
             <input class="stat-number roll-number" type="number" step="${sliderStep}"
               min="${uniqueParts[0].min}" max="${uniqueParts[0].max}"
               value="${Number(uniqueValues[0]).toFixed(sliderDecimals)}"
            data-roll-dual-value="${esc(fid)}" data-roll-dual-index="0" title="Low roll (${uniqueParts[0].min}–${uniqueParts[0].max})" />
             <span class="roll-sep">–</span>
             <input class="stat-number roll-number" type="number" step="${sliderStep}"
               min="${uniqueParts[1].min}" max="${uniqueParts[1].max}"
               value="${Number(uniqueValues[1]).toFixed(sliderDecimals)}"
            data-roll-dual-value="${esc(fid)}" data-roll-dual-index="1" title="High roll (${uniqueParts[1].min}–${uniqueParts[1].max})" />
             <span class="roll-range">${parts.length > 1 ? `low ${uniqueParts[0].min}–${uniqueParts[0].max} · high ${uniqueParts[1].min}–${uniqueParts[1].max}` : `range ${uniqueParts[0].min}–${uniqueParts[1].max}`}</span>
           </span>
         </span>`
      : '';


    const numberInput = hasValue
      ? uniqueSlider
        ? enabled
          ? dualHandleInput
          : ''
        : `<span class="stat-range-fields ${filter.minOnly ? 'is-single' : ''}">
             <input class="stat-number ${outsideBand ? 'is-custom' : ''}" type="number" step="${filter.step || 1}" value="${valueText}"
               data-min="${esc(fid)}" placeholder="min" ${enabled ? '' : 'disabled'}
               title="${levelDefault ? `Level minimum — editable; T1 and unique rows start at the printed value, lower rare tiers use the 5% floor (current minimum +${esc(String(value))}; lowering it widens the search)` : filter.uniqueExact ? 'Exact unique roll — starts at the item\'s printed value; edit or untick it freely to widen the search' : filter.highRoll ? 'High roll — starts at the exact printed value; edit it freely (lowering it widens the search)' : outsideBand ? (filter.corrupted ? 'Corrupted roll outside the normal range — the search still uses this value' : 'Outside this affix tier — the search still uses this value') : propertyRollText ? `Minimum accepted value — item value ${esc(propertyRollText)} (default is at most 5% below it)` : 'Minimum accepted value'}" />
             ${
               filter.minOnly || filter.property
                 ? ''
                 : `<input class="stat-number" type="number" step="${filter.step || 1}" value="${maxValueText}"
               data-max="${esc(fid)}" placeholder="MAX" ${enabled ? '' : 'disabled'} title="Maximum accepted value (leave empty for unlimited)" />`
             }
           </span>`
      : '';

    const label = displayLabel(
      filter.label ||
        (filter.type && !['explicit', 'implicit'].includes(String(filter.type).toLowerCase()) ? filter.type : '')
    );
    const labelClass = label;
    const labelNames = {
      prefix: ['P', 'Prefix'],
      suffix: ['S', 'Suffix'],
      corrupted: ['C', 'Corruption'],
      fractured: ['F', 'Fractured'],
      crafted: ['C', 'Crafted'],
      implicit: ['I', 'Implicit'],
      enchant: ['E', 'Enchant'],
      rune: ['R', 'Rune'],
      bonded: ['R', 'Bonded rune'],
      desecrated: ['D', 'Desecrated'],
      sanctified: ['S', 'Sanctified'],
      essence: ['E', 'Essence'],
      unique: ['U', 'Unique'],
      scourge: ['S', 'Scourge'],
      enhance: ['E', 'Enhance'],
      synthesised: ['SY', 'Synthesised'],
      foulborn: ['FB', 'Foulborn'],
      cluster: ['CL', 'Cluster Jewel'],
      soulcore: ['SC', 'Soul Core'],
      augment: ['A', 'Augment'],
      perfect: ['P', 'Perfect'],
      searing: ['X', 'Searing Exarch'],
      eater: ['W', 'Eater of Worlds'],
      shaper: ['SH', 'Shaper'],
      elder: ['EL', 'Elder'],
      crusader: ['CR', 'Crusader'],
      redeemer: ['RD', 'Redeemer'],
      hunter: ['H', 'Hunter'],
      warlord: ['WL', 'Warlord'],
      veiled: ['V', 'Veiled'],
      delve: ['D', 'Delve']
    };
    const labelInfo = labelNames[labelClass] || null;
    const badgeTitle = [
      labelInfo ? labelInfo[1] : filter.fractured ? 'Fractured' : filter.implicit ? 'Implicit' : null,
      filter.tier ? `Tier ${filter.tier}` : null,
    ]
      .filter(Boolean)
      .join(', ');
    const tierLetter = labelInfo ? labelInfo[0] : filter.fractured ? 'F' : filter.implicit ? 'I' : 'T';
    const tierCode = filter.tier
      ? String(filter.tier)
          .split(/\s*\+\s*/)
          .map((part) => `${tierLetter}${part}`)
          .join(' + ')
      : '';
    const fallbackBadgeClass = labelClass || (filter.fractured ? 'fractured' : filter.implicit ? 'implicit' : 'explicit');
    // `filter.pseudo` describes the trade-site search family. Show the word
    // "pseudo" only when several real modifiers were combined (the backend's
    // pseudoAggregated flag); a single printed stat searched through pseudo.*
    // keeps its original text, source badge and colour.
    const isPseudo = Boolean(filter.pseudoAggregated);
    const tierBadge = !isPseudo
      ? tierCode
        ? `<span class="stat-tier-badge tier-${esc(fallbackBadgeClass)} tier-level-${Math.max(1, Math.min(9, Number(filter.tier) || 9))}" title="${esc(badgeTitle)}">${esc(tierCode)}</span>`
        : labelInfo && !['prefix', 'suffix', 'explicit'].includes(labelClass)
          ? `<span class="stat-tier-badge tier-${esc(fallbackBadgeClass)}" title="${esc(badgeTitle)}">${esc(labelInfo[0])}</span>`
          : !label && filter.implicit && !filter.property
            ? `<span class="stat-tier-badge tier-implicit" title="Implicit">I</span>`
            : ''
      : '';
    const badges = [
      filter.mercenary === 'skill' ? '<span class="stat-tier" title="Skill">skill</span>' : '',
      filter.mercenary === 'support' ? '<span class="stat-tier" title="Support">support</span>' : '',
      filter.fuzzy
        ? '<span class="stat-tier stat-tier-warn" title="OCR text was fuzzy-matched to this stat. Check the roll.">fuzzy OCR</span>'
        : ''
    ]
      .filter(Boolean)
      .join(' ');
    const pseudoSuffix = isPseudo
      ? `<span class="stat-tier-badge tier-pseudo stat-pseudo-suffix" title="pseudo total — ${filter.pseudoCount > 1 ? `sum of ${filter.pseudoCount} matching modifiers` : 'derived aggregated stat'}. The individual rolls are hidden.">pseudo</span>`
      : '';

    const isBusy = Boolean(busy && (busy.all || busy.id === fid));
    const spinner = isBusy ? '<span class="spinner stat-spinner" title="Updating…"></span>' : '';
    const labelText =
      filter.property && filter.text
        ? `${filter.text}${propertyRollText ? ` (${propertyRollText})` : ''}`
        : filter.display || filter.mod;
    const runeName = String(filter.runeName || '').trim();
    const runeNameHtml = runeName
      ? `<span class="stat-rune-name" title="Socketed rune or soul core">${esc(runeName)}</span>`
      : '';

    const gameClass = result.item.game === 'poe2' ? 'game-poe2' : 'game-poe1';
    const b = filter.bounds;
    const uniqueRoll = result.item.rarity === 'unique';
    const filterKind = String(filter.label || filter.type || '').toLowerCase();
    const isRuneRow = /rune|bonded|soulcore|augment|perfect/.test(filterKind);
    const tierNumber =
      filter.tier === null || filter.tier === undefined || filter.tier === ''
        ? null
        : Number(filter.tier);
    const highTier =
      (Number.isFinite(tierNumber) && tierNumber <= 1) || uniqueRoll;
    const perfectRoll =
      filter.highRoll === true ||
      (filter.highRoll === undefined &&
        !isPseudo &&
        !isRuneRow &&
        !/\bstun\b/i.test(labelText) &&
        highTier &&
        b &&
        Number.isFinite(b.roll) &&
        Number.isFinite(b.min) &&
        Number.isFinite(b.max) &&
        b.max > b.min &&
        b.roll >= b.max - Math.max(0.5, Math.abs(b.max) * 0.1));
    const rowLabel = isPseudo
      ? 'pseudo'
      : label ||
        (filter.fractured
          ? 'fractured'
          : filter.implicit
            ? 'implicit'
            : !filter.property
              ? 'explicit'
              : '');
    const highRollTitle =
      filter.highRoll === true
        ? 'High roll — starts at the exact printed value'
        : 'High roll — within 10% of the maximum';
    const perfectMark = perfectRoll
      ? `<span class="stat-perfect" style="color:${MOD_COLORS[rowLabel] || MOD_COLORS.explicit}" title="${highRollTitle}">!</span>`
      : '';
    return `
      <div class="stat-row ${enabled ? '' : 'is-off'} ${filter.mercenary === 'support' ? 'stat-row-support' : ''} ${gameClass} ${rowLabel ? `stat-row-${esc(rowLabel)}` : ''}">
        <button class="check ${perfectRoll ? 'is-perfect' : ''}" data-filter="${esc(fid)}" aria-pressed="${enabled}" aria-label="Toggle ${esc(labelText)}"${perfectRoll ? ` title="${highRollTitle}"` : ''}>
          <svg class="icon"><use href="#i-check" /></svg>
        </button>
        <div class="stat-body ${uniqueSlider ? 'is-multipart' : ''}">
          <div class="stat-label">${tierBadge}<span class="stat-name"><span class="stat-text" data-full-text="${esc(labelText)}">${esc(labelText)}</span>${runeNameHtml}<span class="stat-overlay">${badges}</span>${pseudoSuffix}</span></div>
          <div class="stat-controls">${perfectMark}${numberInput}${spinner}</div>
        </div>
      </div>`;
  };

  // Base mode exposes the same filter set as stats mode. Stat filters start
  // unchecked unless they are fractured; only properties keep their defaults.
  // Granted skills are printed in the item header, like the game's tooltip.
  // Keep their backend rows for the query/default logic, but never repeat
  // them as ordinary stat-filter rows in the Price Check list.
  const shownFilters = result.filters
    .filter((filter) =>
      result.item?.rarity === 'unique' || !String(filter.id || '').startsWith('skill.')
    )
    .map((filter) =>
      baseItemMode && !filter.property ? { ...filter, enabled: Boolean(filter.fractured) } : filter
    );
  const propertyFilters = shownFilters.filter(
    (filter) =>
      filter.property &&
      !filter.footer &&
      // PoE2 already has the editable socket-count control in the item header.
      // Never draw the backend's socket.count row a second time in stats for
      // any item class (weapon, armour, jewellery, unique or rare).
      filter.id !== 'socket.count' &&
      !(result.item?.game === 'poe1' && filter.id === 'socket.links')
  );
  const footerFilters = baseItemMode ? [] : shownFilters.filter((filter) => filter.footer);
  const corruptedFilters = shownFilters.filter(
    (filter) => !filter.property && /^corrupted/i.test(String(filter.label || ''))
  );
  const normalFilters = shownFilters.filter(
    (filter) => !filter.property && !/^corrupted/i.test(String(filter.label || ''))
  );
  const mainFilters = normalFilters;
  const propertyRows = propertyFilters.length
    ? `<div class="property-grid">${propertyFilters.map(rowHtml).join('')}</div>`
    : '';
  const baseRow = baseImplicitRowHtml(result, ctx);
  const exactBaseRow = priceExactBaseRowHtml(result, ctx);
  const modifierParts = mainFilters.map((filter) => rowHtml(filter));
  if (baseRow) {
    const isRuneFilter = (filter) => {
      const kind = String(filter.label || filter.type || '').toLowerCase();
      return /rune|bonded|soulcore|augment|perfect/.test(kind) || filter.bonded === true;
    };
    let insertAt = 0;
    mainFilters.forEach((filter, index) => {
      if (isRuneFilter(filter)) insertAt = index + 1;
    });
    modifierParts.splice(
      insertAt,
      0,
      `${insertAt > 0 ? '<div class="stat-divider price-base-implicit-sep"></div>' : ''}${baseRow}`
    );
  }
  const modifierRows = modifierParts.join('');
  const corruptedRows = corruptedFilters.length
    ? `<div class="stat-list corrupted-mod-list">${corruptedFilters.map(rowHtml).join('')}</div>`
    : '';
  const footerRows = footerFilters.length
    ? `<div class="stat-divider"></div><div class="affix-footer">${footerFilters.map(rowHtml).join('')}</div>`
    : '';
  const divider =
    propertyFilters.length && (corruptedFilters.length || mainFilters.length)
      ? '<div class="stat-divider"></div>'
      : '';
  const corruptedDivider =
    corruptedFilters.length && mainFilters.length
      ? '<div class="stat-divider"></div>'
      : '';
  const rows = `${exactBaseRow}${exactBaseRow ? '<div class="stat-divider price-exact-base-sep"></div>' : ''}${propertyRows}${divider}${corruptedRows}${corruptedDivider}${modifierRows}${footerRows}`;

  const modeSwitch = result.item.rarity === 'unique' || result.isWarrant || !result.filters.length
    ? ''
    : `<div class="mode-switch" role="group" aria-label="Search mode">
        <span class="mode-thumb ${baseItemMode ? 'is-base' : ''}"></span>
        <button class="mode-option ${baseItemMode ? '' : 'is-active'}" data-action="mode-stats" title="Search the item's rolled stats">stats</button>
        <button class="mode-option ${baseItemMode ? 'is-active' : ''}" data-action="mode-base" title="Search the base type, keeping only fractured stats">base</button>
      </div>`;
  const topChips = [
    Array.isArray(result.unmatched) && result.unmatched.length
      ? `<span class="chip chip-warn" title="These modifier lines were read but have no recognised trade filter, so they were NOT part of the search. The price may be incomplete — the exact lines are listed under 'Not searched' below.">${result.unmatched.length} modifier${result.unmatched.length === 1 ? '' : 's'} not searched</span>`
      : '',
    result.rarityUnion
      ? '<span class="chip" title="Two rarity searches were merged for these results. Select one rarity to use the trade-site shortcut.">rarities merged</span>'
      : '',
    result.mapRollsRelaxed
      ? '<span class="chip chip-warn" title="No listing matched this exact roll combination; this check used the tier market. Your ticks are unchanged.">rolls relaxed</span>'
      : result.mapRelaxed
        ? '<span class="chip chip-warn" title="No map matched this map\'s IIR/packsize/Atlas floors; this check kept the tier and the mod filters but dropped the bonus floors. Your ticks are unchanged.">bonuses relaxed</span>'
        : '',
    result.reducedFrom
      ? `<span class="chip chip-warn" title="GGG rejects queries with this many filters; this check used ${Number.isFinite(result.appliedCount) ? result.appliedCount : result.filters.filter((filter) => filter.enabled).length} of ${result.reducedFrom}. Your ticks are unchanged.">reduced</span>`
      : '',
    result.uniqueStatsRelaxed
      ? '<span class="chip chip-warn" title="No listing matched every unique modifier; this check widened to the closest comparable market. Your ticks are unchanged. Corrupted unique rolls (including fixed values like +119(100) Spirit) stay in the editable boxes — edit the minimums and press Search, or untick stats to narrow it.">stats relaxed</span>'
      : '',
    ctx.statsRelaxPercent
      ? `<span class="chip chip-warn" title="You lowered numeric minimums by ${esc(ctx.statsRelaxPercent)}%. Stat types and enabled rows were kept.">values relaxed −${esc(ctx.statsRelaxPercent)}%</span>`
      : '',
    result.enchantRelaxed
      ? '<span class="chip chip-warn" title="No listing matched both Enhancement allocations; this check relaxed one allocation. Your ticks are unchanged — untick a row to narrow the search.">allocation relaxed</span>'
      : ''
  ]
    .filter(Boolean)
    .join('');
  const genericRefHtml = result.item && result.rarity === 'unique' && !result.previewOnly && !result.currency && Number.isFinite(result.total)
    ? `<div class="generic-ref-block">
         <button class="btn btn-ghost btn-generic-ref" type="button" data-action="generic-reference" ${ctx.genericBusy ? 'disabled' : ''}
           title="Ask GGG for the same unique name/base with NO modifier filters. This is a separate generic market reference, never this item's price.">
           ${ctx.genericBusy ? 'Loading generic reference…' : 'Show generic name/base reference'}
         </button>
         ${ctx.genericRef
           ? `<div class="generic-ref-result">
                <strong>Generic reference only — not this item's price.</strong>
                ${ctx.genericRef.listings?.[0]?.price ? `Cheapest ${priceHtml(ctx.genericRef.listings[0].price)} of ${esc(ctx.genericRef.total)} listing${ctx.genericRef.total === 1 ? '' : 's'}; no modifier filters applied.` : `No priced generic listings in the returned matches (${esc(ctx.genericRef.total)} total).`}
              </div>`
           : ''}
         ${ctx.genericError ? `<div class="generic-ref-error">${esc(ctx.genericError)}</div>` : ''}
       </div>`
    : '';

  return `
    <section class="card">
      <div class="filter-topline">
        <div class="filter-top-left">${headerHtml}</div>
        <div class="filter-top-right">
          <div class="filter-top-controls">
            <span class="header-progress" aria-live="polite">${ctx.busy && ctx.busy.all ? '<span class="spinner stat-spinner" title="Updating…"></span>' : ''}</span>
            ${modeSwitch}
          </div>
          ${topChips ? `<div class="filter-top-chips">${topChips}</div>` : ''}
        </div>
      </div>
      <div class="stat-divider"></div>
      ${genericRefHtml}
      <div class="stat-list">${rows}</div>
      ${
        Array.isArray(result.unmatched) && result.unmatched.length
          ? `<div class="unmatched-block">
               <div class="stat-section-label">Not searched — no matching trade filter</div>
               <ul class="unmatched-list">
                 ${result.unmatched.map((text) => `<li>${esc(text)}</li>`).join('')}
               </ul>
             </div>`
          : ''
      }
      ${commerceBlockHtml(result, ctx)}
      ${result.previewOnly ? '<p class="preview-hint">Preview only — adjust the checked filters and values, then press Search.</p>' : ''}
      ${
        result.uniqueStatsRelaxed && (result.filters || []).some((filter) => filter.corrupted)
          ? '<p class="preview-hint corrupted-roll-hint">Corrupted unique rolls can sit above or below the normal ranges (including fixed values such as +119(100) Spirit). These boxes keep the item’s rolled values — edit the minimums and press Search to narrow the result, or untick rows you do not want to constrain.</p>'
          : ''
      }
      ${searchButton}
    </section>`;
}
function rawStatsHtml(item) {
  const rawLines = String(item.raw || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const skipExact = new Set([item.name, item.baseType, item.typeLine].filter(Boolean));
  const lines = rawLines.filter(
    (line) =>
      !/^(?:Item Class|Rarity|Requires|Requirements|Level|Str|Dex|Int|Item Level|Grants Skill|Sockets):/i.test(line) &&
      !skipExact.has(line) &&
      !/^-+$/.test(line) &&
      !/^\{/.test(line)
  );
  if (!lines.length) return '';
  return `<div class="raw-stats" aria-label="Item stats">${lines
    .map((line) => `<div class="raw-stat">${esc(line)}</div>`)
    .join('')}</div>`;
}

function summaryHtml(result, compact = false, ctx = {}, embedded = false) {
  const item = result.item;

  // Bulk items: the name is the item, and "buyable now" is meaningless — there is
  // no item search behind a currency check. The price lives with the name, not in
  // a separate card.
  if (result.currency) {
    const c = result.currency;
  const title = itemDisplayTitle(item) || c.name;
    const view = currencyValueFor(c);
    const value = formatCurrencyValue(view.value, view.unit);
    const unitIcon = currencyUnitIcon(c, view.unit);
    const unitName = CURRENCY_UNIT_NAMES[view.unit] || `${view.unit} Orb`;
    const unitLabel = CURRENCY_UNIT_LABELS[view.unit] || view.unit || c.base || 'chaos';
    const stackSize = Number(result.stack?.size || item.stackSize);
    const stackTotal =
      Number.isFinite(stackSize) && stackSize > 0 && Number.isFinite(view.value)
        ? Math.round(view.value * stackSize * 100) / 100
        : null;
    const stackLine =
      stackTotal !== null
        ? `<div class="muted small stack-worth">You have ×${stackSize} · ≈ <span class="currency-value"><strong>${formatCurrencyValue(stackTotal, view.unit)}</strong> ${esc(unitLabel)}</span></div>`
        : '';
    const sparse = c.source === 'live' && c.sparse;
    const priceLabel =
      c.source === 'poe.ninja' ? 'Value ≈' : sparse ? 'Indicative ≈' : 'Buy ≈';
    const volumeView = currencyVolumeFor(c, view.unit);
    const detail =
      c.source === 'poe.ninja'
        ? `${Math.round(volumeView.volume).toLocaleString('en-US')} ${volumeView.unit} traded/hour${
            Number.isFinite(c.change)
              ? ` · <span class="trend ${c.change >= 0 ? 'up' : 'down'}">${
                  c.change > 0 ? '+' : ''
                }${c.change}% 7d</span>`
              : ''
          }`
        : c.source === 'live'
          ? `${Number(c.offerCount || 0)} GGG exchange offer${
              Number(c.offerCount || 0) === 1 ? '' : 's'
            } · median${c.sparse ? ' · sparse, indicative only' : ''}${
              c.stock ? ` · ${c.stock} in stock` : ''
            }`
          : '';
    const trend = currencyTrendHtml(c);
    const game = item.game === 'poe2' ? 'poe2' : 'poe1';

    return `
    <section class="card">
      <div class="item-head currency-head">
        ${c.icon ? `<img class="item-icon" src="${esc(c.icon)}" alt="" title="${esc(title)}" />` : ''}
        <div class="currency-rarity">${rarityControlHtml(result, ctx)}</div>
        <div class="currency-side">
          ${
            c.source === 'base'
              ? '<div class="muted small">Reference currency</div>'
              : `<div class="item-price"><span class="muted small">${priceLabel}</span> <strong>${value}</strong>${
                  unitIcon
                    ? `<img class="coin" src="${esc(unitIcon)}" alt="" title="${unitName}" />`
                    : ''
                } <span class="muted small">each</span></div>`
          }
          ${stackLine}
          ${detail ? `<div class="muted small">${detail}</div>` : ''}
          ${trend}
        </div>
      </div>
      <div class="bulk-info" data-info-item data-info-id="${esc(c.id || '')}" data-info-name="${esc(title)}" data-info-game="${game}">
        <button class="bulk-info-toggle" type="button" data-info-toggle aria-expanded="false" title="Click for item details">
          <span class="info-caret" aria-hidden="true">▸</span>
          <span>Item details</span>
        <span class="info-hint">what it is · effect</span>
        </button>
        <div class="sibling-detail bulk-info-detail" data-info-panel hidden></div>
      </div>
    </section>`;
  }

const gemItem = Boolean(result.gem || item.game === 'poe2' && /gem/i.test(String(item.itemClass || '')));
const flags = [
    item.variant ? item.variant : '',
    ...(Array.isArray(item.influences) ? item.influences.map((name) => String(name).replace(/_/g, ' ')) : []),
    item.mercenaryLevel ? `Mercenary Lv ${item.mercenaryLevel}` : '',
    item.mercenaryBuild ? item.mercenaryBuild : '',
    item.visceraSlotLabel ? item.visceraSlotLabel : '',
    item.unidentified ? 'unidentified' : '',
    item.hiveblood ? `${item.hiveblood} Hiveblood` : '',
    item.growsInto ? `grows ${item.growsInto}` : '',
    item.mapArea ? `area ${item.mapArea}` : '',
    item.reward ? `reward ${item.reward}` : '',
  item.twiceCorrupted ? 'twice corrupted' : !gemItem && item.corrupted ? 'corrupted' : ''
  ].filter(Boolean);

  // A rare's or magic's name is randomly generated; the base type is the item.
  // Only uniques have a meaningful name.
  const named = item.rarity === 'unique';
  const title = itemDisplayTitle(item);
  const kind = named ? item.baseType : item.itemClass;
  const ilvlValue = Number.isFinite(ctx.mins?.['misc.ilvl']) ? ctx.mins['misc.ilvl'] : item.itemLevel;
  const ilvlOn = Number.isFinite(ctx.mins?.['misc.ilvl']);
  const ilvlEditor = Number.isFinite(ilvlValue)
    ? `<span class="inline-ilvl ${ilvlOn ? 'is-on' : ''}">
         <button class="socket-check" data-action="ilvl-filter" aria-pressed="${ilvlOn}" aria-label="Toggle item-level filter" title="${ilvlOn ? 'Disable the item-level filter' : 'Enable the item-level filter'}">
           <svg class="icon"><use href="#i-check" /></svg>
         </button>
         <span>ilvl</span>
         <input class="inline-ilvl-input" type="number" min="1" max="100" step="1" value="${esc(ilvlValue)}" data-min="misc.ilvl" aria-label="Item Level" ${ilvlOn ? '' : 'disabled'} />
       </span>`
    : '';
  const socketValue = Number.isFinite(ctx.mins?.['socket.count'])
    ? ctx.mins['socket.count']
    : item.sockets?.length;
  // In stats mode the header checkbox mirrors the enabled socket.count row;
  // base mode/exceptional bases can drive the same control via socketEnabled.
  const socketOn = Boolean(
    ctx.socketEnabled || (Array.isArray(ctx.enabledIds) && ctx.enabledIds.includes('socket.count'))
  );
  const socketEditor = item.game === 'poe2' && Number.isFinite(socketValue)
    ? `<span class="inline-socket ${socketOn ? 'is-on' : ''}">
         <button class="socket-check" data-action="socket-filter" aria-pressed="${socketOn}" aria-label="Toggle socket filter" title="${socketOn ? 'Disable socket filter' : 'Enable socket filter'}">
           <svg class="icon"><use href="#i-check" /></svg>
         </button>
         <span title="Minimum sockets — higher socket counts are allowed">sockets</span>
         <input class="inline-ilvl-input" type="number" min="0" max="10" step="1" value="${esc(socketValue)}" data-min="socket.count" aria-label="Minimum Socket Count" ${socketOn ? '' : 'disabled'} />
       </span>`
    : '';
  const qualityValue = Number.isFinite(ctx.mins?.['misc.quality'])
    ? ctx.mins['misc.quality']
    : item.quality;
  const qualityOn = Number.isFinite(ctx.mins?.['misc.quality']);
  const qualityEditor = !result.gem && item.rarity !== 'gem' && Number.isFinite(qualityValue) && Number(qualityValue) > 0
    ? `<span class="inline-ilvl inline-quality ${qualityOn ? 'is-on' : ''}">
         <button class="socket-check" data-action="quality-filter" aria-pressed="${qualityOn}" aria-label="Toggle quality filter" title="${qualityOn ? 'Disable the minimum-quality filter' : 'Enable the minimum-quality filter'}">
           <svg class="icon"><use href="#i-check" /></svg>
         </button>
         <span title="Minimum quality — higher quality is allowed">Qlt.</span>
         <input class="inline-ilvl-input" type="number" min="0" max="100" step="1" value="${esc(qualityValue)}" data-min="misc.quality" aria-label="Minimum Quality" ${qualityOn ? '' : 'disabled'} />
       </span>`
    : '';
  const linksValue = Number.isFinite(ctx.mins?.['socket.links']) ? ctx.mins['socket.links'] : item.links;
  const linksOn = Array.isArray(ctx.enabledIds)
    ? ctx.enabledIds.includes('socket.links')
    : item.links >= 5;
  const linksEditor =
    item.game === 'poe1' && item.links >= 5
      ? `<span class="inline-links ${linksOn ? 'is-on' : ''}">
           <button class="socket-check" data-action="links-filter" aria-pressed="${linksOn}" aria-label="Toggle links filter" title="${linksOn ? 'Disable the links filter' : 'Enable the links filter'}">
             <svg class="icon"><use href="#i-check" /></svg>
           </button>
           <span>Links:</span>
           <input class="inline-ilvl-input" type="number" min="1" max="6" step="1" value="${esc(linksValue)}" data-min="socket.links" aria-label="Minimum Links" ${linksOn ? '' : 'disabled'} />
         </span>`
      : '';
  const gemLevelValue = Number.isFinite(ctx.gemLevelOverride)
    ? ctx.gemLevelOverride
    : result.gem?.level ?? item.gemLevel;
  const gemQualityValue = Number.isFinite(ctx.gemQualityOverride)
    ? ctx.gemQualityOverride
    : result.gem?.quality ?? item.quality;
  const gemCorruptionBonus = Number(result.gem?.corruptionLevelBonus ?? item.gemCorruptionLevelBonus ?? 0);
  const gemLevelEnabled = ctx.gemLevelEnabled !== false;
  const gemQualityEnabled = ctx.gemQualityEnabled !== false;
  const gemSocketsEnabled = ctx.gemSocketsEnabled !== false;
  const gemCheck = (action, pressed, label) => `<button class="socket-check gem-prop-check" type="button" data-action="${action}" aria-pressed="${pressed}" aria-label="Toggle ${label} filter" title="${pressed ? 'Disable' : 'Enable'} ${label} filter"><svg class="icon"><use href="#i-check" /></svg></button>`;
  const gemLevelEditor = gemItem && Number.isFinite(Number(gemLevelValue))
    ? `<span class="inline-gem-level${gemLevelEnabled ? '' : ' is-off'}">
         ${gemCheck('gem-level-filter', gemLevelEnabled, 'gem level')}
         <span>Level</span>
         <input class="inline-ilvl-input gem-inline-input" type="number" min="1" max="40" step="1" value="${esc(gemLevelValue)}" data-gem-edit="level" aria-label="Gem Level" ${gemLevelEnabled ? '' : 'disabled'} />
         ${gemCorruptionBonus ? `<span class="gem-corrupt-bonus">(${gemCorruptionBonus > 0 ? '+' : ''}${esc(gemCorruptionBonus)})</span>` : ''}
       </span>`
    : '';
  const gemQualityEditor = gemItem && Number.isFinite(Number(gemQualityValue))
    ? `<span class="inline-gem-quality${gemQualityEnabled ? '' : ' is-off'}">
         ${gemCheck('gem-quality-filter', gemQualityEnabled, 'gem quality')}
         <span>Quality</span>
         <input class="inline-ilvl-input gem-inline-input" type="number" min="0" max="100" step="1" value="${esc(gemQualityValue)}" data-gem-edit="quality" aria-label="Gem Quality" ${gemQualityEnabled ? '' : 'disabled'} /><span class="gem-percent">%</span>
       </span>`
    : '';
  const gemSocketEditor = gemItem && Number.isFinite(socketValue)
    ? `<span class="inline-gem-sockets${gemSocketsEnabled ? '' : ' is-off'}">
         ${gemCheck('gem-socket-filter', gemSocketsEnabled, 'gem sockets')}
         <span>sockets</span>
         <input class="inline-ilvl-input gem-inline-input" type="number" min="0" max="10" step="1" value="${esc(socketValue)}" data-min="socket.count" aria-label="Minimum Socket Count" ${gemSocketsEnabled ? '' : 'disabled'} />
       </span>`
    : '';
  const gemInlineMeta = gemLevelEditor || gemQualityEditor || gemSocketEditor
    ? `<span class="gem-inline-meta">${gemLevelEditor}${gemQualityEditor}${gemSocketEditor}</span>`
    : '';
  const subtitleParts = [
    { html: ilvlEditor, kind: 'ilvl' },
    { html: gemItem ? '' : socketEditor, kind: 'socket' },
    { html: qualityEditor, kind: 'quality' },
    { html: linksEditor, kind: 'links' },
    ...flags.map((flag) => ({ html: esc(flag), kind: 'flag' }))
  ].filter((part) => part.html);
  // Render every control as its own flex slot. No dot separators: the slots line
  // up with the fixed rarity/max-ilvl columns and the gaps do the spacing.
  const subtitle = subtitleParts
    .map(
      (part) =>
        `<span class="item-subtitle-part item-subtitle-${part.kind}">${part.html}</span>`
    )
    .join('');
  const grantedSkills = Array.isArray(item.grantedSkills) ? item.grantedSkills : [];
  const grantedLabel = grantedSkills
    .map((skill) => `${skill.level ? `Level ${skill.level} ` : ''}${skill.name}`)
    .join(', ');
  const grantedSkillHtml = grantedSkills.length
    ? `<div class="granted-skill" title="Granted skill — use Exact base only to pin this base; otherwise other bases with the same skill are included">
         <span class="granted-skill-label">Grants Skill:</span>
         <strong>${esc(grantedLabel)}</strong>
       </div>`
    : '';
  // Keep the icon slot reserved on the local preview/first paint so the card
  // does not grow by ~26 px when the fetched item icon arrives.
  const icon = result.icon
    ? `<img class="item-thumb" src="${esc(result.icon)}" alt="" title="${esc(title)}" />`
    : !result.currency && !result.previewOnly && result.item
      ? '<span class="item-thumb item-thumb-pending" aria-hidden="true"></span>'
      : '';
  const summary = result.priceSummary;
  const stackSize = Number(result.stack?.size || item.stackSize);
  const stackTotal =
    summary && Number.isFinite(stackSize) && stackSize > 0 && Number.isFinite(Number(summary.amount))
      ? Math.round(Number(summary.amount) * stackSize * 100) / 100
      : null;
  const stackLine =
    stackTotal !== null
      ? `<div class="muted small stack-worth">You have ×${stackSize} · ≈ <span class="currency-value"><strong>${stackTotal}</strong> ${esc(summary.currency || '')}</span></div>`
      : '';
  const rarityControl = rarityControlHtml(result, ctx);
  const gemRarityStack = gemItem
    ? `<span class="gem-rarity-stack">${rarityControl}${item.corrupted ? `<span class="gem-corrupted-label">${item.twiceCorrupted ? 'Twice corrupted' : 'Corrupted'}</span>` : ''}</span>`
    : rarityControl;
  const header = `
      <div class="item-title-row">
        ${icon}
        <div class="item-title-copy">
          <div class="item-title-line item-rarity-line">
            ${gemRarityStack}
            ${gemInlineMeta}
            ${maxIlvlControlHtml(result, ctx)}
          </div>
          <div class="muted small item-subtitle">${subtitle}</div>
        </div>
      </div>
      ${ctx.manualReturn ? `<div class="manual-return-row">
        <button class="btn btn-ghost manual-return" data-action="manual-return">Back to builder</button>
        <button class="btn btn-ghost manual-return" data-action="manual-reset">New search</button>
      </div>` : ''}
      ${grantedSkillHtml}
      ${stackLine}
      `;

  if (embedded) return `<div class="item-header-block">${header}</div>`;

  return `
    <section class="card">
      ${header}
      ${result.itemOnly ? '<div class="price-initial-pending" aria-hidden="true"><span class="spinner"></span></div>' : ''}
      ${Number.isFinite(result.total) && !result.filters.length ? commerceHtml(result) : ''}
    </section>`;
}

function uniqueChooserHtml(result) {
  const item = result.item || {};
  const names = Array.isArray(result.uniqueCandidates) ? result.uniqueCandidates : [];
  const cards =
    Array.isArray(result.uniqueCandidateCards) && result.uniqueCandidateCards.length
      ? result.uniqueCandidateCards
      : names.map((name) => ({ name, base: item.baseType || '', icon: null }));
  return `<section class="card unique-choice-card">
    <div class="card-head">
      <span class="eyebrow">Unidentified ${esc(item.baseType || 'unique')}</span>
      <span class="chip">choose unique</span>
    </div>
    <p class="muted small" style="margin:0 0 10px">
      Pick which unique this is. Click its image or name to search unidentified copies by that unique's name and base type.
    </p>
    <div class="unique-choice-grid">
      ${cards
        .map(
          (card) =>
            `<button type="button" class="btn unique-choice-btn" data-action="pick-unique" data-name="${esc(card.name)}" title="Price unidentified ${esc(card.name)}">
              <span class="unique-choice-art">${
                card.icon
                  ? `<img class="unique-choice-img" src="${esc(card.icon)}" alt="" draggable="false" decoding="async" />`
                  : `<span class="unique-choice-placeholder" aria-hidden="true">${esc(String(card.name || '?').slice(0, 1))}</span>`
              }</span>
              <span class="unique-choice-name">${esc(card.name)}</span>
              <span class="unique-choice-base">${esc(card.base || item.baseType || 'Unique')}</span>
            </button>`
        )
        .join('')}
    </div>
  </section>`;
}

export function render(ctx) {
  const hotkey = ctx.state ? ctx.state.settings.hotkeys.priceCheck : 'Alt+Q';
  const status = ctx.tradeStatus || 'idle';
  const result = ctx.trade;

  // The popup does not need the hotkey explainer card; the companion does.
  const head = ctx.compact
    ? ''
    : `
    <section class="card">
      <div class="card-head">
        <span class="eyebrow">${esc(itemDisplayTitle(result?.item) || 'Price check')}</span>
        <span class="chip">PoE 1</span>
      </div>
      <div class="hotkey-display">${kbdHtml(hotkey)}</div>
      <p class="muted small" style="text-align:center;margin:0">
        Copy an item in game, then press the hotkey.<br />
        One clipboard read per press — nothing polls.
      </p>
      <div class="hero-actions" style="justify-content:center">
        <button class="btn btn-primary" data-action="price-check" ${status === 'loading' ? 'disabled' : ''}>
          ${status === 'loading' ? 'Checking…' : 'Price check clipboard'}
        </button>
      </div>
    </section>`;

  // Compact popup: the item card stays pinned, everything below scrolls. That keeps
  // the name, price and filters visible while a long listing list scrolls past.
  const layout = (fixed, content) =>
    ctx.compact
      ? `<div class="price-fixed">${fixed}</div><div class="price-scroll"><div class="stack">${content}</div></div>`
      : `<div class="stack">${fixed}${content}</div>`;

  if (status === 'loading') {
    return layout(``, `${head}
      <section class="card"><div class="loading-row"><span class="spinner"></span>
      <span class="muted small">${esc(ctx.tradeStep || 'reading clipboard')}…</span></div></section>`);
  }

  if (status === 'error' && !(result && result.item)) {
    return layout(``, `${head}
      <section class="card">
        <div class="card-head"><span class="eyebrow">Could not check</span><span class="chip chip-warn">error</span></div>
        <p class="muted small" style="margin:0">${esc(ctx.tradeError || 'Unknown error.')}</p>
      </section>`);
  }

  if (!result) {
    return layout(``, `${head}
      <section class="card">
        <div class="card-head"><span class="eyebrow">Clipboard</span><span class="chip">waiting</span></div>
        <pre class="clip is-empty">Nothing checked yet. Hover an item in game, press Ctrl+C, then the hotkey above.</pre>
      </section>`);
  }

  if (!result.ok) {
    const reasons = {
      'not-an-item': 'That clipboard text is not an item. Hover an item in game and press the hotkey again.',
      'no-mods': 'That item has no mods to compare — nothing to search for.',
      'unsupported-kind': result.message || 'That item kind has no trade market Nyxih can read.',
      'unsupported-class': result.message || 'That item class has no trade category mapped yet — send the item text and it can be added.',
      'unsupported-base': 'GGG has no trade category for this item type, so there is nothing to search.',
      'unknown-item': result.message || 'GGG does not know this item — it may be untradeable or renamed.',
      'rate-limited': result.message || 'GGG rate limit reached. Wait a bit and try again.',
      empty: 'The clipboard was empty. Click the game window, hover the item, and press the hotkey again.',
      network: result.message || 'Could not reach pathofexile.com.',
      'mock-missing': 'Smoke fixture missing.'
    };

    // A rate-limited check still parsed the item — pin it and its stats so filters can
    // be inspected (and adjusted) while the limit runs out.
    const hasFilters = Boolean(result.filters && result.filters.length);
    const embeddedSummary = result.item
      ? summaryHtml(result, Boolean(ctx.compact), ctx, hasFilters)
      : '';
    const preview = hasFilters ? filtersHtml(result, ctx, embeddedSummary) : '';
    const fixed = hasFilters ? '' : embeddedSummary;

    return layout(
      fixed,
      `${head}${preview}
      <section class="card">
        <div class="card-head"><span class="eyebrow">Not priced</span><span class="chip chip-warn">${esc(result.reason || 'error')}</span></div>
        <p class="muted small" style="margin:0">${esc(reasons[result.reason] || result.message || 'Unknown reason.')}</p>
      </section>`
    );
  }

  const summary = summaryHtml(result, Boolean(ctx.compact), ctx, Boolean(result.item) && !result.currency);
  if (result.itemOnly) {
    // First local paint: the item and its copied stats are on screen while the
    // stat mapping and trade search finish. Never hold the window for prices.
    const itemCard = summaryHtml(result, Boolean(ctx.compact), ctx, false);
    const statsLoading = `
      <section class="card">
        <div class="loading-row"><span class="spinner"></span>
        <span class="muted small">Reading stats and fetching prices…</span></div>
      </section>`;
    return ctx.compact
      ? layout(itemCard, statsLoading)
      : layout('', `${head}${itemCard}${statsLoading}`);
  }
  if (result.needsUnique) {
    return layout(summary, uniqueChooserHtml(result));
  }
  const filters = filtersHtml(result, ctx, Boolean(result.item) && !result.currency ? summary : '');
  const searchError = ctx.tradeError
    ? `<section class="card">
        <div class="card-head"><span class="eyebrow">Trade search failed</span><span class="chip chip-warn">error</span></div>
        <p class="muted small" style="margin:0">${esc(ctx.tradeError)}</p>
        <p class="muted small" style="margin:6px 0 0">The item and its stat filters are local and still usable.</p>
      </section>`
    : '';

  // A currency check has no item stat filters; the bulk card carries the summary.
  if (result.currency) {
    // Bulk values are aggregate prices from poe.ninja / GGG's exchange, not
    // individual website listings. Never render listing cards for these — a
    // single stale 1:1 exchange offer is not a market price.
    return layout(summary, `${searchError}${filters}`);
  }

  const listings = listingRowsHtml(result.listings, ctx.openListings, result.item?.game || 'poe1');
  // The parsed preview has the item + filters before the trade fetch returns.
  // Show a loading row for prices instead of a misleading "no listings" card.
  const awaitingPrices =
    ctx.fetchingPrices === true && result.listings.length === 0 && !result.previewOnly;
  const reserveListings = result.previewOnly !== true;
  // Normal item results always keep a fixed ten-row listing viewport and fetch
  // 20 listings up front, so the popup opens at its final height before prices
  // arrive, short results do not shrink it, and rows 11-20 scroll inside the
  // same area. Manual preview-only cards stay auto-height.
  const listingInner = awaitingPrices
    ? '<div class="loading-row"><span class="spinner"></span><span class="muted small">Fetching live listings…</span></div>'
    : result.previewOnly
      ? '<div class="empty"><span class="small">Press Search to fetch listings for this built item.</span></div>'
      : listings || '<div class="empty"><span class="small">No priced listings came back.</span></div>';
  const listingBody = reserveListings ? `<div class="listing-list">${listingInner}</div>` : listingInner;

  // The item and its filters stay pinned (you may be adjusting them while browsing);
  // only the listings scroll.
  return layout(
    Boolean(result.item) && !result.currency ? filters : `${summary}${filters}`,
    `${searchError}
    <section class="card${reserveListings ? ' listings-card' : ''}">
      <div class="card-head">
        <span class="eyebrow">Listings</span>
        <span class="chip" title="${listingOrderTitle(result.listingOrder)}">${
          result.previewOnly
            ? 'not searched'
            : awaitingPrices
              ? 'loading…'
              : listingsChipText(result.listings.length, result.listingOrder)
        }</span>
      </div>
      ${listingBody}
    </section>`
  );
}

function listingOrderTitle(listingOrder) {
  return listingOrder === 'chaos-value'
    ? 'Ordered by converted chaos value of each listing'
    : 'Official trade-site order';
}

/**
 * The one selection object used by both the Search request and the footer's
 * Open in Trade/browser actions. Keeping them identical prevents an action
 * from rebuilding an old/default query instead of the visible item selection.
 */
export function priceCheckSelectionPayload(
  ctx,
  { requestId, exactSelection = false, previewOnly = false } = {}
) {
  return {
    requestId,
    previewOnly: previewOnly === true,
    enabledIds: ctx.enabledIds,
    widenLevel: ctx.widenLevel || 0,
    itemText: ctx.lastItemText || undefined,
    league: ctx.league || undefined,
    fromOcr: ctx.fromOcr === true,
    mins: ctx.mins,
    maxs: ctx.maxs,
    listingLimit: ctx.listingLimit || 20,
    exactBase: ctx.exactBase,
    baseMode: ctx.mode === 'base',
    fracturedOnly: ctx.fracturedOnly,
    corruptedOnly: ctx.corruptedOnly,
    uniqueName: ctx.uniqueName || undefined,
    exactSelection: exactSelection === true,
    nonCorruptedOnly: ctx.nonCorruptedOnly === true,
    gemLevelOverride: Number.isFinite(ctx.gemLevelOverride) ? ctx.gemLevelOverride : undefined,
    gemQualityOverride: Number.isFinite(ctx.gemQualityOverride) ? ctx.gemQualityOverride : undefined,
    socketEnabled: ctx.socketEnabled,
    gemLevelEnabled: ctx.gemLevelEnabled !== false,
    gemQualityEnabled: ctx.gemQualityEnabled !== false,
    gemSocketsEnabled: ctx.gemSocketsEnabled !== false,
    rarities: ctx.rarities
  };
}

/**
 * Rebuild the visible Price Check selection locally (no listing fetch).
 * Footer actions call this so they never reuse an earlier search's query or
 * race a half-finished preview that has no real request body.
 */
export async function previewCurrentPriceSelection(api, ctx) {
  if (!ctx.trade?.ok || !ctx.trade.item) throw new Error('Price check an item first.');
  const requestId = `action-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const current = await api.priceCheck(
    priceCheckSelectionPayload(ctx, { requestId, exactSelection: true, previewOnly: true })
  );
  if (!current?.ok || !current.queryBody) {
    throw new Error(current?.message || 'Could not build the current search.');
  }
  return current;
}

export function priceTradeActionPayload(current, fallbackLeague = '') {
  const item = current.item || {};
  return {
    kind: 'item',
    queryBody: current.queryBody,
    league: current.league || fallbackLeague,
    label: [item.name, item.baseType || item.typeLine].filter(Boolean).join(' ') || 'Price check',
    statLabels: Object.fromEntries(
      (current.filters || [])
        .filter((filter) => filter && typeof filter.id === 'string' && filter.id)
        .map((filter) => [filter.id, filter.display || filter.text || filter.id])
    )
  };
}

export async function openCurrentPriceInTrade(api, ctx) {
  const current = await previewCurrentPriceSelection(api, ctx);
  const result = await api.openInTrade(priceTradeActionPayload(current, ctx.league));
  if (!result?.ok) throw new Error(result?.message || 'Could not open in Trade Search.');
  return result;
}

export async function openCurrentPriceInBrowser(api, ctx) {
  const current = await previewCurrentPriceSelection(api, ctx);
  const search = await api.tradeSearchRunImported({
    queryBody: current.queryBody,
    league: current.league || ctx.league
  });
  if (!search?.ok || !search.url) {
    throw new Error(search?.message || 'Could not build the trade search URL.');
  }
  await api.openExternal(search.url);
  return search;
}

/**
 * The row's own `name`/`rarity` are enough for identified listings. An
 * unidentified unique has no name on the trade result, so the chosen unique
 * from the active Price Check (the row belongs to that search) must travel
 * with Open in Trade / Open in browser or the query falls back to every
 * Diamond. Keep the chosen identity and the unidentified-market flag intact.
 */
export function listingActionPayload(listing, trade) {
  const searchItem = trade?.item || {};
  const chosenUnidentifiedUnique =
    listing?.unidentified &&
    searchItem.rarity === 'unique' &&
    searchItem.uniqueNameKnown &&
    searchItem.name
      ? String(searchItem.name)
      : '';
  return {
    baseType: listing?.baseType,
    typeLine: listing?.typeLine,
    name: listing?.name || chosenUnidentifiedUnique,
    itemClass: listing?.itemClass,
    rarity: listing?.rarity || (chosenUnidentifiedUnique ? 'unique' : undefined),
    mods: listing?.mods,
    // The rich rows are what the fetched GGG preview shows. They include the
    // granted skill, source stat ids and unrevealed placeholders that the
    // compact comparison mods omit; pass them intact to the listing query.
    ...(Array.isArray(listing?.displayMods) ? { displayMods: listing.displayMods } : {}),
    ...(typeof listing?.corrupted === 'boolean' ? { corrupted: listing.corrupted } : {}),
    ...(chosenUnidentifiedUnique
      ? { unidentified: true, uniqueNameKnown: true }
      : {})
  };
}

/** The "N shown" chip label. */
export function listingsChipText(shown, listingOrder) {
  return `${shown} shown${listingOrder === 'chaos-value' ? ' · chaos value' : ''}`;
}

/**
 * Bind the listing row controls for the whole panel.
 */
export function bindListingRows(scope, ctx) {
  if (!scope) return;
  const hosts = Array.isArray(scope) ? scope : [scope];
  for (const host of hosts) {
    if (!host || typeof host.querySelectorAll !== 'function') continue;

    host.querySelectorAll('[data-listing-open-trade]').forEach((button) => {
      button.addEventListener('click', async (event) => {
        event.stopPropagation();
        const listing = (ctx.trade?.listings || []).find((entry) => entry.id === button.dataset.listingOpenTrade);
        if (!listing || button.disabled) return;
        const label = button.querySelector('span');
        const previous = label ? label.textContent : '';
        button.disabled = true;
        if (label) label.textContent = 'Opening…';
        try {
          const result = await window.nyxih.openInTrade({
            kind: 'listing',
            listing: listingActionPayload(listing, ctx.trade),
            league: ctx.league || ctx.trade?.league || ctx.state?.settings?.trade?.league || undefined,
            label: [listing.name || (listing.unidentified && ctx.trade?.item?.uniqueNameKnown ? ctx.trade.item.name : ''), listing.baseType || listing.typeLine].filter(Boolean).join(' ')
          });
          if (!result?.ok) {
            ctx.toast?.(result?.message || 'Could not open in Trade Search.', 'error');
          }
        } catch {
          ctx.toast?.('Could not open in Trade Search.', 'error');
        } finally {
          setTimeout(() => {
            button.disabled = false;
            if (label) label.textContent = previous;
          }, 1200);
        }
      });
    });

    host.querySelectorAll('[data-listing-trade]').forEach((button) => {
      button.addEventListener('click', async (event) => {
        event.stopPropagation();
        const listing = (ctx.trade?.listings || []).find((entry) => entry.id === button.dataset.listingTrade);
        if (!listing || button.disabled) return;
        const label = button.querySelector('span');
        const previous = label ? label.textContent : '';
        button.disabled = true;
        if (label) label.textContent = 'Opening…';
        try {
          const result = await window.nyxih.listingUrl({
            listing: listingActionPayload(listing, ctx.trade),
            league: ctx.league || ctx.trade?.league || ctx.state?.settings?.trade?.league || undefined
          });
          if (result?.ok && result.url) {
            await window.nyxih.openExternal(result.url);
          } else if (label) {
            label.textContent = result?.message || 'No trade result';
          }
        } catch {
          if (label) label.textContent = 'Could not open';
        } finally {
          setTimeout(() => {
            button.disabled = false;
            if (label) label.textContent = previous;
          }, 1800);
        }
      });
    });

    host.querySelectorAll('[data-listing-toggle]').forEach((button) => {
      button.addEventListener('click', () => ctx.toggleListing(button.dataset.listingToggle));
    });
  }
}

export function bind(panel, ctx) {
  panel.querySelectorAll('[data-action="price-check"]').forEach((button) => {
    button.addEventListener('click', () => ctx.priceCheck());
  });

  panel.querySelectorAll('[data-filter]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleFilter(button.dataset.filter));
  });

  panel.querySelectorAll('[data-action="rarity-filter"]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleRarityFilter?.());
  });

  panel.querySelectorAll('[data-action="max-ilvl-filter"]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleMaxIlvlFilter?.());
  });

  panel.querySelectorAll('[data-action="search"]').forEach((button) => {
    button.addEventListener('click', () => ctx.searchNow && ctx.searchNow());
  });

  panel.querySelectorAll('[data-action="relax-stats"]').forEach((button) => {
    button.addEventListener('click', () => ctx.relaxStats && ctx.relaxStats());
  });

  panel.querySelectorAll('[data-action="generic-reference"]').forEach((button) => {
    button.addEventListener('click', () => ctx.loadGenericReference && ctx.loadGenericReference());
  });


  panel.querySelectorAll('[data-action="mode-stats"]').forEach((button) => {
    button.addEventListener('click', () => ctx.switchToStats && ctx.switchToStats());
  });

  panel.querySelectorAll('[data-action="edit-item"]').forEach((button) => {
    button.addEventListener('click', () => ctx.editManual && ctx.editManual());
  });

  panel.querySelectorAll('[data-action="manual-return"]').forEach((button) => {
    button.addEventListener('click', () => ctx.returnToManual && ctx.returnToManual());
  });

  panel.querySelectorAll('[data-action="manual-reset"]').forEach((button) => {
    button.addEventListener('click', () => ctx.resetManualSearch && ctx.resetManualSearch());
  });

  panel.querySelectorAll('[data-action="socket-filter"]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleSocketFilter && ctx.toggleSocketFilter());
  });

  panel.querySelectorAll('[data-action="gem-level-filter"]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleGemLevelFilter && ctx.toggleGemLevelFilter());
  });

  panel.querySelectorAll('[data-action="gem-quality-filter"]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleGemQualityFilter && ctx.toggleGemQualityFilter());
  });

  panel.querySelectorAll('[data-action="gem-socket-filter"]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleGemSocketFilter && ctx.toggleGemSocketFilter());
  });

  panel.querySelectorAll('[data-action="ilvl-filter"]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleIlvlFilter && ctx.toggleIlvlFilter());
  });

  panel.querySelectorAll('[data-action="quality-filter"]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleQualityFilter && ctx.toggleQualityFilter());
  });

  panel.querySelectorAll('[data-action="exact-base"]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleExactBase && ctx.toggleExactBase());
  });

  panel.querySelectorAll('[data-action="links-filter"]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleLinksFilter && ctx.toggleLinksFilter());
  });

  panel.querySelectorAll('[data-action="non-corrupted"]').forEach((input) => {
    input.addEventListener('change', () => ctx.toggleNonCorrupted && ctx.toggleNonCorrupted());
  });

  panel.querySelectorAll('[data-gem-edit]').forEach((input) => {
    input.addEventListener('change', () => {
      ctx.setGemOverride && ctx.setGemOverride(input.dataset.gemEdit, input.value);
    });
  });

  panel.querySelectorAll('[data-action="mode-base"]').forEach((button) => {
    button.addEventListener('click', () => ctx.switchToBase && ctx.switchToBase());
  });

  panel.querySelectorAll('[data-action="corrupted"]').forEach((button) => {
    button.addEventListener('click', () => ctx.toggleCorrupted && ctx.toggleCorrupted());
  });

  panel.querySelectorAll('[data-action="pick-unique"]').forEach((button) => {
    button.addEventListener('click', () => ctx.pickUnique && ctx.pickUnique(button.dataset.name || ''));
  });

  panel.querySelectorAll('[data-roll-part]').forEach((input) => {
    const id = input.dataset.rollPart;
    const index = Number(input.dataset.rollPartIndex);
    const all = [...panel.querySelectorAll(`[data-roll-part="${id}"]`)];
    const number = panel.querySelector(`[data-roll-part-number="${id}"][data-roll-part-index="${index}"]`);
    const values = all.map((slider) => Number(slider.value));
    const apply = () => {
      const sum = values.reduce((total, value) => total + value, 0);
      const average = Math.round((sum / values.length) * 100) / 100;
      if (!ctx.parts) ctx.parts = {};
      ctx.parts[id] = [...values];
      if (ctx.setMinLive) ctx.setMinLive(id, average);
      return average;
    };
    input.addEventListener('input', () => {
      values[index] = Number(input.value);
      if (number) number.value = input.value;
      apply();
    });
    input.addEventListener('change', () => {
      const average = apply();
      if (ctx.setMin) ctx.setMin(id, average);
    });
    number?.addEventListener('change', () => {
      values[index] = Number(number.value);
      input.value = number.value;
      const average = apply();
      if (ctx.setMin) ctx.setMin(id, average);
    });
  });

  panel.querySelectorAll('[data-roll-handle]').forEach((handle) => {
    const id = handle.dataset.rollHandle;
    const index = Number(handle.dataset.rollHandleIndex);
    const wrap = handle.closest('.roll-dual-wrap');
    const rail = wrap?.querySelector('.roll-dual-rail');
    const fill = wrap?.querySelector('.roll-dual-fill');
    const inputs = [...(wrap?.querySelectorAll('[data-roll-dual-value]') || [])];
    const lowInput = inputs[0];
    const highInput = inputs[1];
    if (!rail || !lowInput || !highInput) return;
    const lowMin = Number(lowInput.min);
    const lowMax = Number(lowInput.max);
    const highMin = Number(highInput.min);
    const highMax = Number(highInput.max);
    const overallMin = Math.min(lowMin, highMin);
    const overallMax = Math.max(lowMax, highMax);
    const single = wrap.dataset.rollDualSingle === '1';
    let dragging = false;

    const paint = (low, high) => {
      const left = ((low - overallMin) / (overallMax - overallMin)) * 100;
      const right = ((high - overallMin) / (overallMax - overallMin)) * 100;
      wrap.querySelectorAll('[data-roll-handle-index]').forEach((button) => {
        button.style.left = `${button.dataset.rollHandleIndex === '0' ? left : right}%`;
      });
      if (fill) {
        fill.style.left = `${left}%`;
        fill.style.right = `${100 - right}%`;
      }
      lowInput.value = String(low);
      highInput.value = String(high);
    };

    const apply = (commit = false) => {
      const low = Math.max(lowMin, Math.min(lowMax, Number(lowInput.value)));
      const high = Math.max(highMin, Math.min(highMax, Number(highInput.value)));
      const safeLow = Math.min(low, high);
      const safeHigh = Math.max(low, high);
      paint(safeLow, safeHigh);
      if (single) {
        if (ctx.setMinLive) ctx.setMinLive(id, safeLow);
        if (ctx.setMaxLive) ctx.setMaxLive(id, safeHigh);
        if (commit && ctx.setMin && ctx.setMax) {
          ctx.setMin(id, safeLow);
          ctx.setMax(id, safeHigh);
        }
      } else {
        const adjacent = [safeLow, safeHigh];
        const average = Math.round((adjacent[0] + adjacent[1]) / 2 * 100) / 100;
        ctx.parts = ctx.parts || {};
        ctx.parts[id] = adjacent;
        if (ctx.setMinLive) ctx.setMinLive(id, average);
        if (commit && ctx.setMin) ctx.setMin(id, average);
      }
    };

    const onPointerMove = (event) => {
      if (!dragging) return;
      const rect = rail.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      const value = overallMin + ratio * (overallMax - overallMin);
      if (index === 0) {
        lowInput.value = String(Math.max(lowMin, Math.min(lowMax, value)));
        if (Number(lowInput.value) > Number(highInput.value)) highInput.value = lowInput.value;
      } else {
        highInput.value = String(Math.max(highMin, Math.min(highMax, value)));
        if (Number(highInput.value) < Number(lowInput.value)) lowInput.value = highInput.value;
      }
      apply(false);
    };

    const stop = () => {
      if (!dragging) return;
      dragging = false;
      try {
        handle.releasePointerCapture(handle.__pointerId);
      } catch {
        /* released */
      }
      apply(true);
    };

    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      dragging = true;
      handle.__pointerId = event.pointerId;
      try {
        handle.setPointerCapture(event.pointerId);
      } catch {
        /* pointer capture is a nicety */
      }
    });
    handle.addEventListener('pointermove', onPointerMove);
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);

    inputs.forEach((input, inputIndex) => {
      input.addEventListener('change', () => {
        if (inputIndex === 0) lowInput.value = input.value;
        else highInput.value = input.value;
        apply(true);
      });
    });
  });

  panel.querySelectorAll('.stat-dual-wrap').forEach((wrap) => {
    const minSlider = wrap.querySelector('[data-dual-min]');
    const maxSlider = wrap.querySelector('[data-dual-max]');
    if (!minSlider || !maxSlider) return;
    const id = minSlider.dataset.dualMin;
    const minNumber = panel.querySelector(`[data-dual-number-min="${id}"]`);
    const maxNumber = panel.querySelector(`[data-dual-number-max="${id}"]`);
    const decimals = Number(minSlider.step) < 1 ? 1 : 0;
    const min = Number(minSlider.min);
    const max = Number(minSlider.max);

    const paint = () => {
      const lo = Math.max(min, Math.min(max, Number(minSlider.value)));
      const hi = Math.max(lo, Math.min(max, Number(maxSlider.value)));
      wrap.style.setProperty('--lo', `${((lo - min) / (max - min)) * 100}%`);
      wrap.style.setProperty('--hi', `${((hi - min) / (max - min)) * 100}%`);
      if (minNumber) minNumber.value = lo.toFixed(decimals);
      if (maxNumber) maxNumber.value = hi.toFixed(decimals);
      return { lo, hi };
    };

    const commit = () => {
      const { lo, hi } = paint();
      if (ctx.setMin) ctx.setMin(id, lo);
      if (ctx.setMax) ctx.setMax(id, hi);
    };

    minSlider.addEventListener('input', () => {
      if (Number(minSlider.value) > Number(maxSlider.value)) maxSlider.value = minSlider.value;
      const { lo, hi } = paint();
      if (ctx.setMinLive) ctx.setMinLive(id, lo);
      if (ctx.setMaxLive) ctx.setMaxLive(id, hi);
    });
    maxSlider.addEventListener('input', () => {
      if (Number(maxSlider.value) < Number(minSlider.value)) minSlider.value = maxSlider.value;
      const { lo, hi } = paint();
      if (ctx.setMinLive) ctx.setMinLive(id, lo);
      if (ctx.setMaxLive) ctx.setMaxLive(id, hi);
    });
    minSlider.addEventListener('change', commit);
    maxSlider.addEventListener('change', commit);
    minNumber?.addEventListener('change', () => {
      minSlider.value = minNumber.value;
      if (Number(minSlider.value) > Number(maxSlider.value)) maxSlider.value = minSlider.value;
      commit();
    });
    maxNumber?.addEventListener('change', () => {
      maxSlider.value = maxNumber.value;
      if (Number(maxSlider.value) < Number(minSlider.value)) minSlider.value = maxSlider.value;
      commit();
    });
  });

  panel.querySelectorAll('[data-max]').forEach((input) => {
    input.addEventListener('input', () => {
      if (input.readOnly || !ctx.setMaxLive) return;
      const raw = input.value.trim();
      if (raw === '' || Number.isFinite(Number(raw))) {
        ctx.setMaxLive(input.dataset.max, raw === '' ? NaN : Number(raw));
      }
    });
    input.addEventListener('change', () => {
      if (input.readOnly) return;
      const raw = input.value.trim();
      if (!ctx.setMax) return;
      ctx.setMax(input.dataset.max, raw === '' ? NaN : Number(raw));
    });
  });

  panel.querySelectorAll('[data-min]').forEach((input) => {
    input.addEventListener('input', () => {
      if (input.readOnly || !ctx.setMinLive) return;
      const value = Number(input.value);
      if (Number.isFinite(value)) ctx.setMinLive(input.dataset.min, value);
    });
    input.addEventListener('change', () => {
      if (input.readOnly) return;
      const value = Number(input.value);
      if (Number.isFinite(value) && ctx.setMin) ctx.setMin(input.dataset.min, value);
    });
  });

  bindListingRows(panel, ctx);
}
