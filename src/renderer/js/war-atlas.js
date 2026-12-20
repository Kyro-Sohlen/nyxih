'use strict';

import {
  MAP_VIEWBOX,
  WAR_FACTIONS,
  WAR_VARIANTS,
  captureAgeColor,
  castleRows,
  contestedColor,
  deriveWarAtlas,
  flagKeysOf,
  flagLabel,
  flagStateLabel,
  formatAgo,
  formatChange,
  formatCount,
  formatDateTime,
  formatStrength,
  formatStrengthWhole,
  mapPoint,
  ownerRanking,
  parseTimeSeconds,
  searchMatchesCastle,
  strengthColor,
  warFaction
} from './war-atlas-core.js';

const STORAGE = {
  variant: 'nyxih.warAtlas.variant',
  account: 'nyxih.warAtlas.account',
  faction: 'nyxih.warAtlas.faction',
  layer: 'nyxih.warAtlas.layer',
  labels: 'nyxih.warAtlas.labels'
};

const LAYERS = new Set(['control', 'strength', 'commanders', 'contested', 'capture-age']);
const RANKING_TABS = new Set(['owners', 'factions', 'castles', 'activity']);
const RANKING_LABELS = {
  owners: 'Owners',
  factions: 'Factions',
  castles: 'Castles',
  activity: 'Activity'
};

const state = {
  initialized: false,
  viewTab: 'map',
  rankingTab: 'owners',
  variant: 'sc',
  account: '',
  myFaction: '',
  layer: 'control',
  labels: true,
  search: '',
  situation: 'all',
  loading: false,
  data: null,
  displaySnapshot: null,
  history: [],
  historyTotal: 0,
  readingId: null,
  events: [],
  eventsTotal: 0,
  selectedIndex: null,
  hoveredIndex: null,
  derivedCache: new Map(),
  currentDerived: null,
  displayDerived: null,
  mapZoom: 1,
  mapPan: { x: 0, y: 0 },
  mapDrag: null,
  suppressMapClick: false,
  viewGen: 0,
  snapshotGen: 0,
  historyLoading: false,
  eventsLoading: false
};

const ESC_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ESC_MAP[character]);
}

function byId(id) {
  return document.getElementById(id);
}

function readStored(key, fallback = '') {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* localStorage can be unavailable in hardened profiles */
  }
}

function loadStateFromStorage() {
  const variant = readStored(STORAGE.variant, 'sc');
  state.variant = WAR_VARIANTS.some((entry) => entry.id === variant) ? variant : 'sc';
  state.account = readStored(STORAGE.account, '');
  const faction = readStored(STORAGE.faction, '');
  state.myFaction = WAR_FACTIONS.some((entry) => entry.id === faction) ? faction : '';
  const layer = readStored(STORAGE.layer, 'control');
  state.layer = LAYERS.has(layer) ? layer : 'control';
  state.labels = readStored(STORAGE.labels, '1') !== '0';
}

function variantInfo(id = state.variant) {
  return WAR_VARIANTS.find((entry) => entry.id === id) || WAR_VARIANTS[0];
}

function factionIcon(shape) {
  if (shape === 'shield') {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 5 5.8v5.4c0 4.4 2.8 7.7 7 9.9 4.2-2.2 7-5.5 7-9.9V5.8l-7-3Z"/></svg>';
  }
  if (shape === 'diamond') {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 8 10-8 10-8-10 8-10Z"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/></svg>';
}

function factionBadge(name) {
  const faction = warFaction(name);
  return `<span class="wa-faction-icon" style="color:${faction.color}">${factionIcon(faction.shape)}</span>`;
}

function getDerived(snapshot) {
  if (!snapshot) return null;
  const key = snapshot.id ?? snapshot.fetchedAt ?? 'current';
  if (state.derivedCache.has(key)) return state.derivedCache.get(key);
  const derived = deriveWarAtlas(snapshot);
  state.derivedCache.set(key, derived);
  return derived;
}

function accountMatches(castle) {
  const account = state.account.trim().toLowerCase();
  return Boolean(account && String(castle?.account || '').trim().toLowerCase() === account);
}

function situationMatches(castle, derived) {
  const situation = state.situation;
  if (!situation || situation === 'all') return true;
  if (situation === 'frontline') return Boolean(castle.isFrontline);
  if (situation === 'weak') return Number(castle.relative_strength) < 0.3;
  if (situation === 'key') return derived.graph.keyNodes.has(castle.index);
  if (situation === 'commanders') return Number(castle.commanders) >= 100;
  if (situation.startsWith('flag:')) {
    const label = situation.slice(5);
    return flagKeysOf(castle).some((key) => flagLabel(key) === label);
  }
  return true;
}

function nodeMatches(castle, derived) {
  return situationMatches(castle, derived) && searchMatchesCastle(castle, state.search);
}

function nodeColor(castle, nowSeconds) {
  const faction = warFaction(castle.faction);
  if (state.layer === 'strength') return strengthColor(castle.relative_strength);
  if (state.layer === 'contested') {
    return contestedColor(castle.links ? castle.rivals / castle.links : 0);
  }
  if (state.layer === 'capture-age') {
    const captured = parseTimeSeconds(castle.captured);
    return captureAgeColor(captured === null ? 86400 : Math.max(0, nowSeconds - captured));
  }
  return faction.color;
}

function nodeRadius(castle) {
  if (state.layer === 'commanders') {
    return 6 + Math.min(11, Math.log10(Math.max(0, Number(castle.commanders) || 0) + 1) * 3.1);
  }
  return 8;
}

function formatFixed(value, digits = 2) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(digits) : '0';
}

function setBanner(message, { tone = 'info', action = '' } = {}) {
  const banner = byId('wa-banner');
  if (!banner) return;
  if (!message) {
    banner.hidden = true;
    banner.innerHTML = '';
    banner.removeAttribute('data-tone');
    return;
  }
  const actionHtml = action
    ? `<button class="wa-btn wa-btn-small" type="button" data-banner-action="${esc(action)}">${
        action === 'refresh' ? 'Refresh' : 'Retry'
      }</button>`
    : '';
  banner.hidden = false;
  banner.dataset.tone = tone;
  banner.innerHTML = `<span class="wa-banner-text">${esc(message)}</span>${actionHtml}`;
}

function hideBanner() {
  setBanner('');
}

function accountNoteText(derived) {
  const account = state.account.trim();
  if (!account) return 'Saved locally. Your castles get a gold ring.';
  if (!derived) return 'Saved locally. Open a reading to see the highlighted castles.';
  const count = derived.castles.filter(accountMatches).length;
  if (!count) return `No castles match ${account} on this reading.`;
  return `${count} castle${count === 1 ? '' : 's'} highlighted for ${account} on this reading.`;
}

function eventTitle(event) {
  if (event.type === 'captured') return 'Changed sides';
  if (event.type === 'flag') {
    const label = flagLabel(event.flagKey);
    if (label === 'Under attack') {
      if (event.flagState === 'removed') return 'Attack flag cleared';
      if (event.flagState === 'added') return 'Under attack';
      return 'Under attack changed';
    }
    if (event.flagState === 'added') return label;
    if (event.flagState === 'removed') return `${label} cleared`;
    return `${label} changed`;
  }
  return String(event.type || 'Change');
}

function eventDetail(event) {
  if (event.type === 'captured') {
    const from = event.fromAccount || 'unknown owner';
    const to = event.toAccount || 'unknown owner';
    return `${from} → ${to}`;
  }
  if (event.type === 'flag') {
    return [event.toFaction || event.fromFaction || '', event.toAccount || '']
      .filter(Boolean)
      .join(' · ');
  }
  return '';
}

/* ---------------- data loading ---------------- */

async function loadView({ resetMap = false } = {}) {
  const api = window.nyxih;
  if (!api || typeof api.warAtlasView !== 'function') {
    setBanner('War Atlas is unavailable in this build.', { tone: 'error', action: 'retry' });
    return;
  }
  const generation = ++state.viewGen;
  state.snapshotGen += 1;
  state.historyLoading = false;
  state.eventsLoading = false;
  state.loading = true;
  renderChrome();
  let response;
  try {
    response = await api.warAtlasView({
      variant: state.variant,
      historyLimit: 288,
      eventsLimit: 100
    });
  } catch (error) {
    response = { ok: false, error: { message: error?.message || 'Request failed.' } };
  }
  if (generation !== state.viewGen) return;
  state.loading = false;
  if (!response || response.ok === false) {
    const message =
      response?.error?.message || response?.message || 'War Atlas could not be loaded.';
    setBanner(`War Atlas could not load: ${message}`, { tone: 'error', action: 'retry' });
    renderChrome();
    return;
  }

  state.data = response;
  state.displaySnapshot = response.snapshot || null;
  state.readingId = response.snapshot?.id ?? null;
  state.history = Array.isArray(response.history?.readings)
    ? response.history.readings.slice()
    : [];
  state.historyTotal = Number(response.history?.total) || state.history.length;
  state.events = Array.isArray(response.events?.items) ? response.events.items.slice() : [];
  state.eventsTotal = Number(response.events?.total) || state.events.length;
  state.derivedCache.clear();
  state.selectedIndex = null;
  state.hoveredIndex = null;
  state.snapshotGen += 1;
  state.historyLoading = false;
  state.eventsLoading = false;
  if (resetMap) {
    state.mapZoom = 1;
    state.mapPan = { x: 0, y: 0 };
  }
  if (!response.snapshot) {
    setBanner('No War Atlas readings yet. The Worker collects all four Conquerors variants every 5 minutes.', {
      tone: 'info',
      action: 'refresh'
    });
  } else {
    hideBanner();
  }
  renderAll();
}

async function loadHistoricalSnapshot(id) {
  const api = window.nyxih;
  if (!api || typeof api.warAtlasSnapshot !== 'function') return;
  const generation = ++state.snapshotGen;
  state.historyLoading = true;
  renderTimeline();
  let response;
  try {
    response = await api.warAtlasSnapshot({ variant: state.variant, id });
  } catch (error) {
    response = { ok: false, error: { message: error?.message || 'Request failed.' } };
  }
  if (generation !== state.snapshotGen) return;
  state.historyLoading = false;
  if (!response || response.ok === false || !response.snapshot) {
    const message =
      response?.error?.message || response?.message || 'That reading could not be loaded.';
    setBanner(`War Atlas could not load that reading: ${message}`, { tone: 'error', action: 'retry' });
    renderTimeline();
    return;
  }
  state.displaySnapshot = response.snapshot;
  state.readingId = response.snapshot.id;
  hideBanner();
  renderAll();
}

function selectLatestReading() {
  if (!state.data?.snapshot) return;
  state.snapshotGen += 1;
  state.historyLoading = false;
  state.displaySnapshot = state.data.snapshot;
  state.readingId = state.data.snapshot.id;
  hideBanner();
  renderAll();
}

function selectReadingByIndex(index) {
  const reading = state.history[index];
  if (!reading) return;
  if (state.displaySnapshot?.id === reading.id) return;
  if (state.data?.snapshot?.id === reading.id) {
    selectLatestReading();
    return;
  }
  void loadHistoricalSnapshot(reading.id);
}

async function loadOlderHistory() {
  if (!state.history.length || state.historyLoading) return;
  const api = window.nyxih;
  if (!api || typeof api.warAtlasHistory !== 'function') return;
  const oldest = state.history[0];
  const viewGeneration = state.viewGen;
  state.historyLoading = true;
  renderTimeline();
  let response;
  try {
    response = await api.warAtlasHistory({
      variant: state.variant,
      limit: 288,
      before: oldest.fetchedAt
    });
  } catch (error) {
    response = { ok: false, error: { message: error?.message || 'Request failed.' } };
  }
  if (viewGeneration !== state.viewGen) return;
  state.historyLoading = false;
  if (!response || response.ok === false) {
    setBanner(
      `War Atlas could not load older readings: ${
        response?.error?.message || response?.message || 'Request failed.'
      }`,
      { tone: 'error', action: 'retry' }
    );
    renderTimeline();
    return;
  }
  const incoming = Array.isArray(response.readings) ? response.readings : [];
  const seen = new Set(state.history.map((reading) => reading.id));
  const older = incoming.filter((reading) => !seen.has(reading.id));
  state.history = [...older, ...state.history];
  state.historyTotal = Number(response.total) || state.historyTotal;
  renderTimeline();
}

async function loadMoreEvents() {
  if (state.eventsLoading || !state.events.length) return;
  const api = window.nyxih;
  if (!api || typeof api.warAtlasEvents !== 'function') return;
  const last = state.events[state.events.length - 1];
  const viewGeneration = state.viewGen;
  state.eventsLoading = true;
  renderRanking({ preserveScroll: true });
  let response;
  try {
    response = await api.warAtlasEvents({
      variant: state.variant,
      limit: 100,
      before: last.id
    });
  } catch (error) {
    response = { ok: false, error: { message: error?.message || 'Request failed.' } };
  }
  if (viewGeneration !== state.viewGen) return;
  state.eventsLoading = false;
  if (!response || response.ok === false) {
    setBanner(
      `War Atlas could not load older activity: ${
        response?.error?.message || response?.message || 'Request failed.'
      }`,
      { tone: 'error', action: 'retry' }
    );
    renderRanking({ preserveScroll: true });
    return;
  }
  const incoming = Array.isArray(response.items) ? response.items : [];
  const seen = new Set(state.events.map((event) => event.id));
  for (const event of incoming) {
    if (!seen.has(event.id)) {
      seen.add(event.id);
      state.events.push(event);
    }
  }
  state.eventsTotal = Number(response.total) || state.eventsTotal;
  renderRanking({ preserveScroll: true });
}

/* ---------------- rendering ---------------- */

function renderAll() {
  state.currentDerived = getDerived(state.data?.snapshot);
  state.displayDerived = getDerived(state.displaySnapshot);
  if (
    state.displayDerived &&
    state.selectedIndex !== null &&
    !state.displayDerived.byIndex.has(state.selectedIndex)
  ) {
    state.selectedIndex = null;
  }
  if (state.situation.startsWith('flag:')) {
    const label = state.situation.slice(5);
    if (!state.displayDerived?.flagGroups?.some((group) => group.label === label)) {
      state.situation = 'all';
    }
  }
  renderChrome();
  if (state.viewTab === 'map') {
    renderFactions();
    renderSummary();
    renderFilters();
    renderMap();
    renderTimeline();
    renderSide();
  } else {
    renderRanking();
  }
}

function renderChrome() {
  document.querySelectorAll('[data-view-tab]').forEach((button) => {
    const active = button.dataset.viewTab === state.viewTab;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('[data-variant]').forEach((button) => {
    const active = button.dataset.variant === state.variant;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const mapView = byId('wa-map-view');
  if (mapView) mapView.hidden = state.viewTab !== 'map';
  const rankingView = byId('wa-ranking-view');
  if (rankingView) rankingView.hidden = state.viewTab !== 'ranking';
  const factionStrip = byId('wa-factions');
  if (factionStrip) factionStrip.hidden = state.viewTab !== 'map' || !state.displayDerived;
  const summary = byId('wa-summary');
  if (summary) summary.hidden = state.viewTab !== 'map';
  const refresh = byId('wa-refresh');
  if (refresh) refresh.disabled = state.loading;
  const layer = byId('wa-layer');
  if (layer) layer.value = state.layer;
  const labels = byId('wa-labels');
  if (labels) {
    labels.setAttribute('aria-pressed', String(state.labels));
    labels.classList.toggle('is-on', state.labels);
  }
  const updated = byId('wa-updated');
  if (updated) {
    if (state.loading) {
      updated.textContent = 'Loading…';
      updated.removeAttribute('title');
    } else if (state.data?.snapshot) {
      const snapshot = state.data.snapshot;
      updated.textContent = `Updated ${formatAgo(snapshot.fetchedAt)} · 5-min feed`;
      updated.title = `GGG last update: ${formatDateTime(parseTimeSeconds(snapshot.sourceUpdatedAt))}`;
    } else if (state.data) {
      updated.textContent = 'No readings yet';
      updated.removeAttribute('title');
    } else {
      updated.textContent = '—';
      updated.removeAttribute('title');
    }
  }
}

function renderVariantButtons() {
  const host = byId('wa-variant-switch');
  if (!host) return;
  host.innerHTML = WAR_VARIANTS.map(
    (variant) =>
      `<button type="button" class="wa-variant-btn${
        variant.id === state.variant ? ' is-active' : ''
      }" data-variant="${esc(variant.id)}" aria-pressed="${variant.id === state.variant}">${esc(
        variant.label
      )}</button>`
  ).join('');
}

function renderFactions() {
  const host = byId('wa-factions');
  if (!host) return;
  if (!state.displayDerived) {
    host.innerHTML = '';
    return;
  }
  const total = Math.max(1, state.displayDerived.counts.castles);
  host.innerHTML = state.displayDerived.factions
    .map((faction) => {
      const mine = state.myFaction === faction.id;
      const percent = (faction.count / total) * 100;
      return `<button type="button" class="wa-faction-card${mine ? ' is-mine' : ''}" data-faction-card="${esc(
        faction.id
      )}" aria-pressed="${mine}" title="Show ${esc(faction.label)} frontier">
        <span class="wa-faction-top">
          <span class="wa-faction-icon" style="color:${faction.color}">${factionIcon(faction.shape)}</span>
          <span class="wa-faction-name">${esc(faction.label)}</span>
          <span class="wa-faction-count">${formatCount(faction.count)}</span>
        </span>
        <span class="wa-faction-sub">${formatCount(faction.count)} castles · ${percent.toFixed(1)}%</span>
        <span class="wa-faction-meta">${formatCount(faction.players)} players · ${formatCount(
          faction.frontline
        )} on the front</span>
        <span class="wa-faction-meta">${formatCount(faction.commanders)} commanders</span>
      </button>`;
    })
    .join('');
}

function renderSummary() {
  const host = byId('wa-summary');
  if (!host) return;
  const derived = state.displayDerived;
  if (!derived) {
    host.innerHTML = '';
    return;
  }
  const parts = [`${formatCount(derived.counts.castles)} castles`, `${formatCount(derived.counts.links)} links`];
  if (state.historyTotal) parts.push(`${formatCount(state.historyTotal)} readings`);
  if (derived.counts.missing) {
    parts.push(
      `<span title="Missing indices: ${esc(derived.counts.missingIndices.join(', '))}">${formatCount(
        derived.counts.missing
      )} not reported</span>`
    );
  }
  if (derived.flagCounts.bloodMoon) parts.push(`${formatCount(derived.flagCounts.bloodMoon)} Blood Moon`);
  if (derived.flagCounts.underAttack) parts.push(`${formatCount(derived.flagCounts.underAttack)} Under attack`);
  const historical =
    state.data?.snapshot &&
    state.displaySnapshot &&
    state.displaySnapshot.id !== state.data.snapshot.id;
  const historyNote = historical
    ? `<span class="wa-history-flag">Viewing ${esc(formatDateTime(state.displaySnapshot.fetchedAt))}</span>`
    : '';
  host.innerHTML = `<span>${parts.join(' · ')}</span>${historyNote}`;
}

function renderFilters() {
  const host = byId('wa-filters');
  if (!host) return;
  const derived = state.displayDerived;
  if (!derived) {
    host.innerHTML = '';
    return;
  }
  const chips = [
    { id: 'all', label: 'All', count: derived.counts.castles, title: 'All reported castles' },
    { id: 'frontline', label: 'Frontline', count: derived.counts.frontline, title: 'Castles with a rival neighbour' },
    { id: 'weak', label: 'Weak <30%', count: derived.counts.weak, title: 'Relative strength below 30%' },
    { id: 'key', label: 'Key', count: derived.counts.key, title: 'Bridges and articulation castles' },
    {
      id: 'commanders',
      label: '100+ cmds',
      count: derived.counts.commanders100,
      title: 'Castles with at least 100 commanders'
    }
  ];
  for (const group of derived.flagGroups || []) {
    chips.push({
      id: group.id,
      label: group.label,
      count: group.count,
      title: `Castles flagged ${group.label}`
    });
  }
  host.innerHTML = chips
    .map(
      (chip) =>
        `<button type="button" class="wa-chip${
          state.situation === chip.id ? ' is-active' : ''
        }" data-filter="${esc(chip.id)}" aria-pressed="${
          state.situation === chip.id
        }" title="${esc(chip.title)}">${esc(chip.label)} <span class="wa-chip-count">${formatCount(
          chip.count
        )}</span></button>`
    )
    .join('');
}

function renderMap() {
  const map = byId('wa-map');
  const legend = byId('wa-map-legend');
  const note = byId('wa-map-note');
  if (!map) return;
  hideTooltip();
  state.hoveredIndex = null;
  const derived = state.displayDerived;
  if (!derived) {
    map.innerHTML = '';
    if (legend) legend.innerHTML = '';
    if (note) {
      note.hidden = true;
      note.textContent = '';
    }
    return;
  }

  const byIndex = derived.byIndex;
  const nowSeconds = Date.now() / 1000;
  const matches = new Map();
  let matchCount = 0;
  for (const castle of derived.castles) {
    const match = nodeMatches(castle, derived);
    matches.set(castle.index, match);
    if (match) matchCount += 1;
  }

  const edgeParts = [];
  for (const [a, b] of derived.graph.edges) {
    const first = byIndex.get(a);
    const second = byIndex.get(b);
    if (!first || !second) continue;
    const pointA = mapPoint(first);
    const pointB = mapPoint(second);
    const rival = String(first.faction || '') !== String(second.faction || '');
    const dim = !matches.get(a) || !matches.get(b);
    const selected = state.selectedIndex === a || state.selectedIndex === b;
    edgeParts.push(
      `<line x1="${formatFixed(pointA.x, 1)}" y1="${formatFixed(pointA.y, 1)}" x2="${formatFixed(
        pointB.x,
        1
      )}" y2="${formatFixed(pointB.y, 1)}" class="wa-edge${rival ? ' is-rival' : ''}${
        selected ? ' is-selected' : ''
      }${dim ? ' is-dim' : ''}" data-a="${a}" data-b="${b}" />`
    );
  }

  const ordered = [...derived.castles].sort((a, b) => {
    const selectedA = a.index === state.selectedIndex ? 1 : 0;
    const selectedB = b.index === state.selectedIndex ? 1 : 0;
    return selectedA - selectedB || a.index - b.index;
  });
  const nodeParts = [];
  for (const castle of ordered) {
    const point = mapPoint(castle);
    const faction = warFaction(castle.faction);
    const radius = nodeRadius(castle);
    const color = nodeColor(castle, nowSeconds);
    const dim = !matches.get(castle.index);
    const selected = state.selectedIndex === castle.index;
    const owned = accountMatches(castle);
    const classes = ['wa-node'];
    if (dim) classes.push('is-dimmed');
    if (owned) classes.push('is-owned');
    if (selected) classes.push('is-selected');
    if (state.myFaction && state.myFaction === faction.id) classes.push('is-mine');
    const label = state.labels
      ? `<text class="wa-node-label" x="${formatFixed(point.x, 1)}" y="${formatFixed(
          point.y + radius + 15,
          1
        )}" text-anchor="middle">${castle.index}</text>`
      : '';
    nodeParts.push(
      `<g class="${classes.join(' ')}" data-node-index="${
        castle.index
      }" tabindex="0" role="button" aria-label="Castle ${castle.index}, ${esc(
        faction.label
      )}, ${esc(castle.account || 'unknown owner')}">` +
        `<circle class="wa-node-ring" cx="${formatFixed(point.x, 1)}" cy="${formatFixed(
          point.y,
          1
        )}" r="${formatFixed(radius + 5, 1)}" />` +
        `<circle class="wa-node-dot" cx="${formatFixed(point.x, 1)}" cy="${formatFixed(
          point.y,
          1
        )}" r="${formatFixed(radius, 1)}" style="fill:${esc(color)}" />` +
        `${label}</g>`
    );
  }

  const transform = `translate(${formatFixed(state.mapPan.x, 2)} ${formatFixed(
    state.mapPan.y,
    2
  )}) scale(${formatFixed(state.mapZoom, 3)})`;
  map.innerHTML = `<g id="wa-map-content" transform="${transform}">${edgeParts.join(
    ''
  )}${nodeParts.join('')}</g>`;
  renderMapLegend(derived);
  renderMapNote(derived, matchCount);
}

function renderMapLegend(derived) {
  const host = byId('wa-map-legend');
  if (!host) return;
  if (!derived) {
    host.innerHTML = '';
    return;
  }
  host.innerHTML = [
    ...WAR_FACTIONS.map(
      (faction) =>
        `<span class="wa-legend-item"><span class="wa-legend-dot" style="background:${faction.color}"></span>${esc(
          faction.label
        )}</span>`
    ),
    '<span class="wa-legend-item"><span class="wa-legend-line"></span>Allied</span>',
    '<span class="wa-legend-item"><span class="wa-legend-line is-rival"></span>Rival</span>'
  ].join('');
}

function renderMapNote(derived, matchCount) {
  const note = byId('wa-map-note');
  if (!note) return;
  if (!derived) {
    note.hidden = true;
    note.textContent = '';
    return;
  }
  const parts = [];
  if (derived.counts.missing) parts.push(`${formatCount(derived.counts.missing)} missing`);
  if (state.search.trim() || state.situation !== 'all') {
    parts.push(`${formatCount(matchCount)} / ${formatCount(derived.counts.castles)} shown`);
  }
  if (!parts.length) {
    note.hidden = true;
    note.textContent = '';
    return;
  }
  note.hidden = false;
  note.textContent = parts.join(' · ');
}

function applyMapTransform() {
  const content = byId('wa-map-content');
  if (!content) return;
  content.setAttribute(
    'transform',
    `translate(${formatFixed(state.mapPan.x, 2)} ${formatFixed(state.mapPan.y, 2)}) scale(${formatFixed(
      state.mapZoom,
      3
    )})`
  );
}

function zoomMapBy(factor) {
  if (!state.displayDerived) return;
  const nextZoom = Math.min(4, Math.max(0.65, state.mapZoom * factor));
  if (nextZoom === state.mapZoom) return;
  const cx = MAP_VIEWBOX.width / 2;
  const cy = MAP_VIEWBOX.height / 2;
  const localX = (cx - state.mapPan.x) / state.mapZoom;
  const localY = (cy - state.mapPan.y) / state.mapZoom;
  state.mapZoom = nextZoom;
  state.mapPan.x = cx - localX * nextZoom;
  state.mapPan.y = cy - localY * nextZoom;
  applyMapTransform();
}

function fitMap() {
  state.mapZoom = 1;
  state.mapPan = { x: 0, y: 0 };
  applyMapTransform();
}

function selectNode(index) {
  if (!Number.isFinite(index)) return;
  state.selectedIndex = state.selectedIndex === index ? null : index;
  hideTooltip();
  renderMap();
  renderSide();
}

function showLatestOnMap(index) {
  if (!state.data?.snapshot) return;
  state.snapshotGen += 1;
  state.historyLoading = false;
  state.displaySnapshot = state.data.snapshot;
  state.readingId = state.data.snapshot.id;
  state.viewTab = 'map';
  state.selectedIndex = index;
  hideBanner();
  renderAll();
}

function setHoveredNode(index) {
  if (state.hoveredIndex === index) return;
  state.hoveredIndex = index;
  const map = byId('wa-map');
  if (!map) return;
  const neighbors = new Set(
    index === null ? [] : state.displayDerived?.graph?.adjacency?.get(index) || []
  );
  map.querySelectorAll('[data-node-index]').forEach((node) => {
    const current = Number(node.dataset.nodeIndex);
    node.classList.toggle('is-hovered', current === index);
    node.classList.toggle('is-neighbor', neighbors.has(current));
  });
  map.querySelectorAll('[data-a][data-b]').forEach((edge) => {
    const a = Number(edge.dataset.a);
    const b = Number(edge.dataset.b);
    edge.classList.toggle('is-hover-edge', index !== null && (a === index || b === index));
  });
}

function tooltipHtml(castle) {
  const faction = warFaction(castle.faction);
  const flags = flagKeysOf(castle);
  return `<div class="wa-tooltip-title">${factionBadge(
    castle.faction
  )}#${castle.index} <span class="wa-tooltip-faction">${esc(faction.label)}</span></div>
    <div class="wa-tooltip-owner">${esc(castle.account || 'Unknown owner')}</div>
    <div class="wa-tooltip-grid">
      <span>Strength</span><strong>${formatStrength(castle.relative_strength)}</strong>
      <span>Commanders</span><strong>${formatCount(castle.commanders)}</strong>
      <span>Rivals / links</span><strong>${formatCount(castle.rivals)} / ${formatCount(
        castle.links
      )}</strong>
      <span>Captured</span><strong>${esc(formatAgo(parseTimeSeconds(castle.captured)))}</strong>
    </div>${
      flags.length
        ? `<div class="wa-tooltip-flags">${flags
            .map((key) => `<span class="wa-badge">${esc(flagLabel(key))}</span>`)
            .join('')}</div>`
        : ''
    }`;
}

function positionTooltip(event) {
  const shell = byId('wa-map-shell');
  const tooltip = byId('wa-tooltip');
  if (!shell || !tooltip || tooltip.hidden) return;
  const rect = shell.getBoundingClientRect();
  const width = tooltip.offsetWidth || 240;
  const height = tooltip.offsetHeight || 120;
  let left = event.clientX - rect.left + 16;
  let top = event.clientY - rect.top + 14;
  if (left + width > rect.width - 8) left = event.clientX - rect.left - width - 12;
  if (top + height > rect.height - 8) top = event.clientY - rect.top - height - 12;
  tooltip.style.left = `${Math.max(8, Math.round(left))}px`;
  tooltip.style.top = `${Math.max(8, Math.round(top))}px`;
}

function showTooltip(index, event) {
  const tooltip = byId('wa-tooltip');
  const castle = state.displayDerived?.byIndex.get(index);
  if (!tooltip || !castle) return;
  tooltip.innerHTML = tooltipHtml(castle);
  tooltip.hidden = false;
  positionTooltip(event);
}

function hideTooltip() {
  const tooltip = byId('wa-tooltip');
  if (tooltip) {
    tooltip.hidden = true;
    tooltip.innerHTML = '';
  }
}

function renderSide() {
  const host = byId('wa-side-content');
  if (!host) return;
  const derived = state.displayDerived;
  if (!derived) {
    host.innerHTML = '<div class="wa-side-empty"><strong>No reading selected</strong><p>Open War Atlas or press Refresh.</p></div>';
    updateAccountNote(null);
    return;
  }
  const selected =
    state.selectedIndex !== null ? derived.byIndex.get(state.selectedIndex) : null;
  if (selected) {
    const faction = warFaction(selected.faction);
    const flags = flagKeysOf(selected);
    const key = derived.graph.keyNodes.has(selected.index);
    const owned = accountMatches(selected);
    const score = Math.min(1, Math.max(0, Number(selected.relative_strength) || 0));
    const status = [];
    if (key) status.push('Key castle');
    if (owned) status.push('Your castle');
    for (const flag of flags) status.push(flagLabel(flag));
    host.innerHTML = `<div class="wa-side-head">
        <div>
          <div class="wa-side-title">#${selected.index} ${esc(faction.label)}</div>
          <div class="wa-side-sub">${esc(selected.account || 'Unknown owner')}</div>
        </div>
        <button class="wa-btn wa-btn-small" type="button" data-side-clear>Clear</button>
      </div>
      <div class="wa-detail-grid">
        <span>Strength</span><strong>${formatStrength(selected.relative_strength)}</strong>
        <span>Commanders</span><strong>${formatCount(selected.commanders)}</strong>
        <span>Rivals / links</span><strong>${formatCount(selected.rivals)} / ${formatCount(
          selected.links
        )}</strong>
        <span>Captured</span><strong>${esc(formatAgo(parseTimeSeconds(selected.captured)))}</strong>
        <span>Block</span><strong>${formatCount(selected.block_x)}, ${formatCount(selected.block_y)}</strong>
      </div>
      <div class="wa-strength-bar" aria-hidden="true"><span style="width:${(score * 100).toFixed(
        1
      )}%"></span></div>
      ${
        status.length
          ? `<div class="wa-badge-row">${status
              .map((label) => `<span class="wa-badge">${esc(label)}</span>`)
              .join('')}</div>`
          : ''
      }
      <p class="wa-side-hint">Strength and commander counts are copied from the current reading. ${
        key ? 'Key cities sit on bridges or articulation points.' : ''
      }</p>`;
  } else if (state.myFaction) {
    const faction = warFaction(state.myFaction);
    const border = derived.castles
      .filter((castle) => castle.faction === state.myFaction && castle.rivals > 0)
      .sort(
        (a, b) =>
          (Number(a.relative_strength) || 0) - (Number(b.relative_strength) || 0) ||
          (Number(a.commanders) || 0) - (Number(b.commanders) || 0) ||
          a.index - b.index
      );
    host.innerHTML = `<div class="wa-side-head">
        <div>
          <div class="wa-side-title">Frontline report</div>
          <div class="wa-side-sub">${factionBadge(faction.id)}${esc(faction.label)} border castles</div>
        </div>
      </div>
      <p class="wa-side-hint">Most vulnerable first, then fewest commanders. Select a row to open it on the map.</p>
      <div class="wa-frontline-list">${
        border.length
          ? border
              .slice(0, 12)
              .map(
                (castle) => `<button type="button" class="wa-side-row" data-side-node="${castle.index}">
                  <span class="wa-side-row-main">${factionBadge(castle.faction)}#${castle.index}</span>
                  <span class="wa-side-row-stat">${formatStrength(castle.relative_strength)}</span>
                  <span class="wa-side-row-stat">${formatCount(castle.commanders)} cmds</span>
                </button>`
              )
              .join('')
          : '<div class="wa-side-empty">No border castles are reported for this faction on this reading.</div>'
      }</div>`;
  } else {
    host.innerHTML = `<div class="wa-side-empty"><strong>Frontline report</strong><p>Pick a faction above to scout its border castles, or select a castle on the map for details.</p></div>`;
  }
  updateAccountNote(derived);
}

function updateAccountNote(derived) {
  const note = byId('wa-account-note');
  if (note) note.textContent = accountNoteText(derived);
}

function renderTimeline() {
  const timeline = byId('wa-timeline');
  const range = byId('wa-timeline-range');
  const start = byId('wa-timeline-start');
  const end = byId('wa-timeline-end');
  const count = byId('wa-timeline-count');
  const current = byId('wa-timeline-current');
  const latestButton = byId('wa-timeline-latest');
  const olderButton = byId('wa-timeline-older');
  if (!range || !timeline) return;
  const history = state.history;
  if (!history.length) {
    range.min = '0';
    range.max = '0';
    range.value = '0';
    range.disabled = true;
    if (start) start.textContent = '—';
    if (end) end.textContent = '—';
    if (count) count.textContent = '0 readings';
    if (current) current.textContent = 'No readings yet';
    if (latestButton) latestButton.disabled = true;
    if (olderButton) olderButton.disabled = true;
    timeline.classList.remove('is-history');
    timeline.classList.remove('is-loading');
    return;
  }
  let index = history.findIndex((reading) => reading.id === state.readingId);
  if (index < 0) index = history.length - 1;
  range.disabled = history.length < 2 || state.historyLoading;
  range.min = '0';
  range.max = String(Math.max(0, history.length - 1));
  range.value = String(index);
  if (start) start.textContent = formatDateTime(history[0].fetchedAt);
  if (end) end.textContent = formatDateTime(history[history.length - 1].fetchedAt);
  if (count) {
    count.textContent = `${formatCount(history.length)} / ${formatCount(
      Math.max(history.length, state.historyTotal)
    )} readings`;
  }
  const reading = history[index];
  const latest = state.data?.snapshot?.id === reading.id;
  if (current) {
    current.textContent = state.historyLoading
      ? 'Loading reading…'
      : `Reading ${index + 1} of ${history.length} · ${formatDateTime(reading.fetchedAt)}${
          latest ? ' · latest' : ''
        }`;
  }
  if (latestButton) latestButton.disabled = latest || state.historyLoading || !state.data?.snapshot;
  if (olderButton) {
    olderButton.disabled =
      state.historyLoading || history.length >= Math.max(history.length, state.historyTotal);
  }
  timeline.classList.toggle(
    'is-history',
    Boolean(
      state.data?.snapshot &&
        state.displaySnapshot &&
        state.displaySnapshot.id !== state.data.snapshot.id
    )
  );
  timeline.classList.toggle('is-loading', state.historyLoading);
}

function renderRanking({ preserveScroll = false } = {}) {
  const host = byId('wa-ranking-body');
  if (!host) return;
  const scrollTop = host.scrollTop;
  const derived = state.currentDerived;
  const tabs = document.querySelectorAll('[data-ranking-tab]');
  const owners = derived ? ownerRanking(state.data?.snapshot, state.data?.ownerCaptures) : [];
  const counts = {
    owners: owners.length,
    factions: derived?.factions.length || 0,
    castles: derived?.counts.castles || 0,
    activity: state.eventsTotal
  };
  tabs.forEach((tab) => {
    const id = tab.dataset.rankingTab;
    const active = id === state.rankingTab;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.textContent = `${RANKING_LABELS[id] || id}${counts[id] ? ` ${formatCount(counts[id])}` : ''}`;
  });
  if (!derived) {
    host.innerHTML =
      '<div class="wa-ranking-empty"><strong>No rankable readings yet</strong><p>The Worker needs at least one stored 5-minute reading.</p></div>';
    return;
  }
  if (state.rankingTab === 'owners') {
    host.innerHTML = rankingOwnersHtml(owners);
  } else if (state.rankingTab === 'factions') {
    host.innerHTML = rankingFactionsHtml(derived);
  } else if (state.rankingTab === 'castles') {
    host.innerHTML = rankingCastlesHtml(derived);
  } else {
    host.innerHTML = rankingActivityHtml(derived);
  }
  if (preserveScroll) host.scrollTop = scrollTop;
  else host.scrollTop = 0;
}

function rankingOwnersHtml(owners) {
  if (!owners.length) {
    return '<div class="wa-ranking-empty"><strong>No owners</strong><p>No castles were reported.</p></div>';
  }
  const rows = owners
    .map((owner, index) => {
      const mine = state.account.trim() && owner.account.toLowerCase() === state.account.trim().toLowerCase();
      return `<tr${mine ? ' class="is-mine"' : ''}>
        <td class="wa-num">${index + 1}</td>
        <td><span class="wa-owner-name">${esc(owner.account)}</span></td>
        <td><span class="wa-faction-inline">${factionBadge(owner.faction)}${esc(
          warFaction(owner.faction).label
        )}</span></td>
        <td class="wa-num">${formatCount(owner.holdings)}</td>
        <td class="wa-num">${formatCount(owner.commanders)}</td>
        <td class="wa-num">${formatStrengthWhole(owner.averageStrength)}</td>
        <td class="wa-num">${formatCount(owner.capturesSeen)}</td>
        <td>${esc(formatAgo(owner.oldestCaptured))}</td>
      </tr>`;
    })
    .join('');
  return `<div class="wa-ranking-head">
      <div><h2>Castle holders</h2><p>Ranked by current holdings, then commanders.</p></div>
    </div>
    <div class="wa-table-wrap"><table class="wa-table" aria-label="Castle holders ranking">
      <thead><tr><th>#</th><th>Player</th><th>Faction</th><th>Castles</th><th>Commanders</th><th>Avg strength</th><th>Captures seen</th><th>Oldest castle</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

function rankingFactionsHtml(derived) {
  const total = Math.max(1, derived.counts.castles);
  const rows = [...derived.factions]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map(
      (faction) => `<tr>
        <td><span class="wa-faction-inline">${factionBadge(faction.id)}${esc(faction.label)}</span></td>
        <td class="wa-num">${formatCount(faction.count)}</td>
        <td class="wa-num">${((faction.count / total) * 100).toFixed(1)}%</td>
        <td class="wa-num">${formatCount(faction.players)}</td>
        <td class="wa-num">${formatCount(faction.commanders)}</td>
        <td class="wa-num">${formatStrengthWhole(faction.averageStrength)}</td>
        <td class="wa-num">${formatCount(faction.frontline)}</td>
      </tr>`
    )
    .join('');
  const flags = [];
  if (derived.flagCounts.bloodMoon) flags.push(`${formatCount(derived.flagCounts.bloodMoon)} Blood Moon`);
  if (derived.flagCounts.underAttack) flags.push(`${formatCount(derived.flagCounts.underAttack)} Under attack`);
  return `<div class="wa-ranking-head">
      <div><h2>Factions</h2><p>Current ownership and war strength.</p></div>
      ${flags.length ? `<span class="wa-ranking-note">${esc(flags.join(' · '))}</span>` : ''}
    </div>
    <div class="wa-table-wrap"><table class="wa-table" aria-label="Faction ranking">
      <thead><tr><th>Faction</th><th>Castles</th><th>Territory</th><th>Players</th><th>Commanders</th><th>Avg strength</th><th>Frontline</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

function rankingCastlesHtml(derived) {
  const rows = castleRows(state.data?.snapshot, derived, state.data?.strengthChanges);
  const body = rows
    .map((castle) => {
      const flags = flagKeysOf(castle);
      const badges = [];
      if (castle.key) badges.push('<span class="wa-badge">Key</span>');
      for (const flag of flags) {
        badges.push(`<span class="wa-badge">${esc(flagLabel(flag))}</span>`);
      }
      return `<tr>
        <td><button type="button" class="wa-link-btn" data-castle-pick="${castle.index}" title="Show on the map">#${castle.index}</button></td>
        <td><span class="wa-faction-inline">${factionBadge(castle.faction)}${esc(
          warFaction(castle.faction).label
        )}</span></td>
        <td class="wa-owner-cell">${esc(castle.account || '—')}</td>
        <td class="wa-num">${formatCount(castle.block_x)}, ${formatCount(castle.block_y)}</td>
        <td title="${esc(formatDateTime(parseTimeSeconds(castle.captured)))}">${esc(
          formatAgo(parseTimeSeconds(castle.captured))
        )}</td>
        <td class="wa-num">${formatStrength(castle.relative_strength)}</td>
        <td class="wa-num">${formatChange(castle.change)}</td>
        <td class="wa-num">${formatCount(castle.commanders)}</td>
        <td class="wa-num">${formatCount(castle.rivals)} / ${formatCount(castle.links)}</td>
        <td>${badges.join(' ')}</td>
      </tr>`;
    })
    .join('');
  return `<div class="wa-ranking-head">
      <div><h2>Castles</h2><p>Current reading, newest captures first.</p></div>
    </div>
    <div class="wa-table-wrap"><table class="wa-table" aria-label="Castle rankings">
      <thead><tr><th>Castle</th><th>Faction</th><th>Account</th><th>Block</th><th>Captured</th><th>Strength</th><th>Change</th><th>Cmdrs</th><th>Rival / links</th><th>Status</th></tr></thead>
      <tbody>${body}</tbody>
    </table></div>`;
}

function rankingActivityHtml(derived) {
  const latestCaptures = [...derived.castles]
    .filter((castle) => parseTimeSeconds(castle.captured) !== null)
    .sort(
      (a, b) =>
        (parseTimeSeconds(b.captured) || 0) - (parseTimeSeconds(a.captured) || 0) || a.index - b.index
    )
    .slice(0, 8);
  const lastEventByCastle = new Map();
  for (const event of state.events) {
    if (event.type === 'captured' && !lastEventByCastle.has(event.castleIndex)) {
      lastEventByCastle.set(event.castleIndex, event);
    }
  }
  const capturesHtml = latestCaptures.length
    ? latestCaptures
        .map((castle) => {
          const event = lastEventByCastle.get(castle.index);
          const previous =
            event &&
            event.toAccount === castle.account &&
            event.capturedAt === castle.captured &&
            event.fromAccount
              ? `<span class="wa-activity-detail">from ${esc(event.fromAccount)}</span>`
              : '';
          return `<div class="wa-capture-row">
            <span class="wa-capture-main">${factionBadge(castle.faction)}<button type="button" class="wa-link-btn" data-castle-pick="${castle.index}">#${castle.index}</button> <span class="wa-owner-name">${esc(
              castle.account || '—'
            )}</span></span>
            ${previous}
            <span class="wa-activity-time">${esc(formatAgo(parseTimeSeconds(castle.captured)))}</span>
          </div>`;
        })
        .join('')
    : '<div class="wa-ranking-empty">No captures are recorded on this reading.</div>';

  const eventsHtml = state.events.length
    ? state.events
        .map((event) => {
          return `<div class="wa-activity-row">
            <span class="wa-activity-main">${factionBadge(
              event.toFaction || event.fromFaction || ''
            )}<button type="button" class="wa-link-btn" data-castle-pick="${event.castleIndex}">#${
              event.castleIndex
            }</button> <strong>${esc(eventTitle(event))}</strong></span>
            <span class="wa-activity-detail">${esc(eventDetail(event))}</span>
            <span class="wa-activity-time">${esc(formatAgo(event.occurredAt))}</span>
          </div>`;
        })
        .join('')
    : '<div class="wa-ranking-empty"><strong>No changes recorded yet</strong><p>Captures and flag changes observed by the collector will appear here.</p></div>';

  const more =
    state.eventsTotal > state.events.length
      ? `<div class="wa-ranking-foot"><button type="button" class="wa-btn wa-btn-small" data-load-events ${
          state.eventsLoading ? 'disabled' : ''
        }>${state.eventsLoading ? 'Loading…' : 'Load older activity'}</button></div>`
      : '';
  return `<div class="wa-ranking-head">
      <div><h2>Activity</h2><p>The latest reading plus changes observed by the collector.
      <span class="wa-ranking-note">Rankings use the latest reading.</span></p></div>
    </div>
    <section class="wa-activity-section">
      <h3>Latest captures</h3>
      <div class="wa-activity-list">${capturesHtml}</div>
    </section>
    <section class="wa-activity-section">
      <h3>Change feed</h3>
      <div class="wa-activity-list">${eventsHtml}</div>
      ${more}
    </section>`;
}

/* ---------------- event handling ---------------- */

function setViewTab(tab) {
  if (tab !== 'map' && tab !== 'ranking') return;
  state.viewTab = tab;
  state.hoveredIndex = null;
  hideTooltip();
  renderAll();
}

function setVariant(id) {
  if (!WAR_VARIANTS.some((variant) => variant.id === id) || id === state.variant) return;
  state.variant = id;
  writeStored(STORAGE.variant, id);
  state.data = null;
  state.displaySnapshot = null;
  state.history = [];
  state.historyTotal = 0;
  state.readingId = null;
  state.events = [];
  state.eventsTotal = 0;
  state.snapshotGen += 1;
  state.historyLoading = false;
  state.eventsLoading = false;
  state.selectedIndex = null;
  state.hoveredIndex = null;
  state.derivedCache.clear();
  state.search = '';
  state.situation = 'all';
  state.mapZoom = 1;
  state.mapPan = { x: 0, y: 0 };
  const search = byId('wa-search');
  if (search) search.value = '';
  renderAll();
  void loadView({ resetMap: true });
}

function updateTimelinePreview(index) {
  const reading = state.history[index];
  const current = byId('wa-timeline-current');
  if (!reading || !current) return;
  current.textContent = `Reading ${index + 1} of ${state.history.length} · ${formatDateTime(
    reading.fetchedAt
  )}${state.data?.snapshot?.id === reading.id ? ' · latest' : ''}`;
}

function svgScreenScale() {
  const map = byId('wa-map');
  if (!map) return 1;
  const rect = map.getBoundingClientRect();
  if (!rect.width || !rect.height) return 1;
  return (
    Math.min(rect.width / MAP_VIEWBOX.width, rect.height / MAP_VIEWBOX.height) || 1
  );
}

function startMapDrag(event) {
  if (event.button !== 0) return;
  if (event.target.closest?.('[data-node-index]')) return;
  if (!state.displayDerived) return;
  state.mapDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    panX: state.mapPan.x,
    panY: state.mapPan.y,
    moved: false
  };
  setHoveredNode(null);
  hideTooltip();
  event.preventDefault?.();
}

function moveMapDrag(event) {
  if (!state.mapDrag || event.pointerId !== state.mapDrag.pointerId) return;
  const dx = event.clientX - state.mapDrag.startX;
  const dy = event.clientY - state.mapDrag.startY;
  if (!state.mapDrag.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
  state.mapDrag.moved = true;
  const scale = svgScreenScale();
  state.mapPan.x = state.mapDrag.panX + dx / scale;
  state.mapPan.y = state.mapDrag.panY + dy / scale;
  applyMapTransform();
}

function endMapDrag(event) {
  if (!state.mapDrag) return;
  if (event && event.pointerId !== undefined && event.pointerId !== state.mapDrag.pointerId) return;
  state.mapDrag = null;
  state.suppressMapClick = true;
  setTimeout(() => {
    state.suppressMapClick = false;
  }, 0);
}

function showNodeFromEvent(event) {
  const node = event.target.closest?.('[data-node-index]');
  if (!node) return null;
  return Number(node.dataset.nodeIndex);
}

function onMapOver(event) {
  const index = showNodeFromEvent(event);
  if (!Number.isFinite(index)) return;
  setHoveredNode(index);
  showTooltip(index, event);
}

function onMapOut(event) {
  const node = event.target.closest?.('[data-node-index]');
  if (!node) return;
  const related = event.relatedTarget;
  if (related && node.contains(related)) return;
  const index = Number(node.dataset.nodeIndex);
  if (state.hoveredIndex === index) {
    setHoveredNode(null);
    hideTooltip();
  }
}

function onMapClick(event) {
  if (state.suppressMapClick) return;
  const index = showNodeFromEvent(event);
  if (!Number.isFinite(index)) return;
  selectNode(index);
}

function onMapKeydown(event) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const index = showNodeFromEvent(event);
  if (!Number.isFinite(index)) return;
  event.preventDefault();
  selectNode(index);
}

function onMapWheel(event) {
  if (!state.displayDerived) return;
  event.preventDefault();
  zoomMapBy(event.deltaY < 0 ? 1.12 : 0.9);
}

function bindEvents() {
  byId('wa-refresh')?.addEventListener('click', () => {
    void loadView({ resetMap: false });
  });
  byId('wa-close')?.addEventListener('click', () => {
    window.nyxih?.closeWarAtlas?.();
  });
  document.querySelectorAll('[data-view-tab]').forEach((button) => {
    button.addEventListener('click', () => setViewTab(button.dataset.viewTab));
  });
  document.querySelectorAll('[data-ranking-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      const tab = button.dataset.rankingTab;
      if (!RANKING_TABS.has(tab)) return;
      state.rankingTab = tab;
      renderRanking();
    });
  });
  byId('wa-variant-switch')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-variant]');
    if (button) setVariant(button.dataset.variant);
  });
  byId('wa-factions')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-faction-card]');
    if (!button) return;
    const faction = button.dataset.factionCard;
    state.myFaction = state.myFaction === faction ? '' : faction;
    writeStored(STORAGE.faction, state.myFaction);
    renderFactions();
    renderMap();
    renderSide();
  });
  byId('wa-filters')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    state.situation = button.dataset.filter || 'all';
    renderFilters();
    renderMap();
  });
  byId('wa-search')?.addEventListener('input', (event) => {
    state.search = String(event.target.value || '');
    renderMap();
  });
  byId('wa-layer')?.addEventListener('change', (event) => {
    const next = event.target.value;
    if (!LAYERS.has(next)) return;
    state.layer = next;
    writeStored(STORAGE.layer, next);
    renderChrome();
    renderMap();
  });
  byId('wa-labels')?.addEventListener('click', () => {
    state.labels = !state.labels;
    writeStored(STORAGE.labels, state.labels ? '1' : '0');
    renderChrome();
    renderMap();
  });
  byId('wa-account')?.addEventListener('input', (event) => {
    state.account = String(event.target.value || '');
    writeStored(STORAGE.account, state.account);
    renderMap();
    renderSide();
    if (state.viewTab === 'ranking') renderRanking();
  });
  byId('wa-banner')?.addEventListener('click', (event) => {
    if (!event.target.closest('[data-banner-action]')) return;
    void loadView({ resetMap: false });
  });
  byId('wa-side-content')?.addEventListener('click', (event) => {
    const sideNode = event.target.closest('[data-side-node]');
    if (sideNode) {
      selectNode(Number(sideNode.dataset.sideNode));
      return;
    }
    if (event.target.closest('[data-side-clear]')) {
      state.selectedIndex = null;
      renderMap();
      renderSide();
    }
  });
  byId('wa-ranking-body')?.addEventListener('click', (event) => {
    const pick = event.target.closest('[data-castle-pick]');
    if (pick) {
      showLatestOnMap(Number(pick.dataset.castlePick));
      return;
    }
    if (event.target.closest('[data-load-events]')) {
      void loadMoreEvents();
    }
  });
  const range = byId('wa-timeline-range');
  range?.addEventListener('input', (event) => {
    updateTimelinePreview(Number(event.target.value));
  });
  range?.addEventListener('change', (event) => {
    selectReadingByIndex(Number(event.target.value));
  });
  byId('wa-timeline-latest')?.addEventListener('click', () => {
    selectLatestReading();
  });
  byId('wa-timeline-older')?.addEventListener('click', () => {
    void loadOlderHistory();
  });
  document.querySelectorAll('[data-map-zoom]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.mapZoom === 'in') zoomMapBy(1.25);
      else if (button.dataset.mapZoom === 'out') zoomMapBy(0.8);
      else fitMap();
    });
  });
  const map = byId('wa-map');
  map?.addEventListener('click', onMapClick);
  map?.addEventListener('keydown', onMapKeydown);
  map?.addEventListener('mouseover', onMapOver);
  map?.addEventListener('mouseout', onMapOut);
  map?.addEventListener('mousemove', (event) => {
    if (state.hoveredIndex !== null) positionTooltip(event);
  });
  map?.addEventListener('pointerdown', startMapDrag);
  map?.addEventListener('wheel', onMapWheel, { passive: false });
  window.addEventListener('pointermove', moveMapDrag);
  window.addEventListener('pointerup', endMapDrag);
  window.addEventListener('pointercancel', endMapDrag);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const target = event.target;
    if (target && target.closest && target.closest('input, select, textarea')) return;
    window.nyxih?.closeWarAtlas?.();
  });
}

function ensureInit() {
  if (state.initialized) return;
  state.initialized = true;
  loadStateFromStorage();
  renderVariantButtons();
  const account = byId('wa-account');
  if (account) account.value = state.account;
  const layer = byId('wa-layer');
  if (layer) layer.value = state.layer;
  const labels = byId('wa-labels');
  if (labels) labels.setAttribute('aria-pressed', String(state.labels));
  bindEvents();
  renderAll();
}

ensureInit();
window.nyxih?.onWarAtlasOpen?.(() => {
  ensureInit();
  void loadView();
});
