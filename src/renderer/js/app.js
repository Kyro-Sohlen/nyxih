import { esc, toast, debounce } from './lib.js';
import { enhanceSelects } from './select-menu.js';
import * as feedView from './views/feed.js';
import * as settingsView from './views/settings.js';
import * as customHotkeysView from './views/custom-hotkeys.js';
import * as marketView from './views/market.js';
import * as servicesView from './views/services.js';
import * as accountView from './views/account.js';
import { regexView, notesView } from './views/library.js';
import { render as renderMini, bind as bindMini } from './views/mini.js';
import {
  render as renderStopwatch,
  bind as bindStopwatch,
  renderRuns as renderMiniRuns,
  bindRuns as bindMiniRuns,
  renderCategories as renderMiniCategories,
  bindCategories as bindMiniCategories,
  patchClock as patchMiniClock
} from './views/stopwatch.js';

const VIEWS = {
  feed: feedView,
  regex: regexView,
  notes: notesView,
  mini: { render: renderMini, bind: bindMini },
  planning: { render: renderPlanning, bind: bindPlanning },
  stopwatch: { render: renderStopwatch, bind: bindStopwatch },
  'mini-categories': { render: renderMiniCategories, bind: bindMiniCategories },
  'mini-runs': { render: renderMiniRuns, bind: bindMiniRuns },
  market: marketView,
  services: servicesView,
  account: accountView,
  'custom-hotkeys': customHotkeysView,
  settings: settingsView
};
const TITLES = {
  feed: 'Companion',
  regex: 'Regex',
  notes: 'Notes',
  mini: 'Companion',
  planning: 'Planning',
  stopwatch: 'Stopwatch',
  'mini-categories': 'Timer categories',
  'mini-runs': 'Saved timers',
  market: 'Market',
  services: 'Services',
  account: 'GGG account',
  'custom-hotkeys': 'Custom hotkeys',
  settings: 'Settings'
};
const HOTKEY_NAMES = {
  toggleClickThrough: 'click-through',
    toggleVisibility: 'open / hide Companion',
  refresh: 'refresh',
  priceCheck: 'price check',
  screenCheck: 'screen check',
  regexSearch: 'regex palette',
  openBuilds: 'Builds',
  openAtlas: 'Atlas Tree',
  atlasViewer: 'Atlas Quick Viewer',
  toggleGuide: 'Helper / area guide',
  timerInstant: 'instant timer',
  timerOpen: 'open timers'
};

const panels = {
  feed: document.getElementById('view-feed'),
  regex: document.getElementById('view-regex'),
  notes: document.getElementById('view-notes'),
  mini: document.getElementById('view-mini'),
  planning: document.getElementById('view-planning'),
  stopwatch: document.getElementById('view-stopwatch'),
  'mini-categories': document.getElementById('view-mini-categories'),
  'mini-runs': document.getElementById('view-mini-runs'),
  market: document.getElementById('view-market'),
  services: document.getElementById('view-services'),
  'custom-hotkeys': document.getElementById('view-custom-hotkeys'),
  settings: document.getElementById('view-settings'),
  account: document.getElementById('view-account')
};

const ctx = {
  state: null,
  mini: null,
  campaign: null,
  tracker: null,
  log: null,
  view: 'mini',
  campaignNew: false,
  campaignDraft: '',
  campaignDeleteArm: false,
  catchUpArm: false,
  render: renderActive,
  toast,
  save,
  refresh,
  setGame,
  toggleQuest,
  setCampaignCharacter,
  createCampaignCharacter,
  deleteCampaignCharacter,
  completeEarlier,
  togglePinned,
  toggleObjective,
  refreshCampaign,
  openExternal,
  capturing: null,
  startCapture,
  customCapturing: null,
  startCustomCapture,
  onNotesChanged,
  debouncedSaveNotes
};

/* ---------- state plumbing ---------- */

function renderChrome() {
  if (!ctx.state) return;
  const settings = ctx.state.settings;

  document.getElementById('game-label').textContent =
    settings.gameProfile === 'poe1' ? 'Path of Exile 1' : 'Path of Exile 2';
  document.getElementById('view-title').textContent = TITLES[ctx.view] || 'Nyxih';
  const pinned = ctx.view === 'mini';
  const pinButton = document.getElementById('btn-pin');
  if (pinButton) {
    pinButton.classList.toggle('is-on', pinned);
    pinButton.setAttribute('aria-pressed', String(pinned));
    pinButton.title = 'Open Companion';
  }
  document.getElementById('status-version').textContent = `v${ctx.state.version}`;

  if (document.getElementById('btn-clickthrough')) {
    document.getElementById('btn-clickthrough').classList.toggle('is-on', Boolean(ctx.state.clickThrough));
  }

  // Stopwatch, timer categories/saved timers and the legacy feed view are all
  // sub-views of Companion; the rail keeps Companion highlighted.
  const railView = ['stopwatch', 'mini-categories', 'mini-runs', 'feed'].includes(ctx.view)
    ? 'mini'
    : ctx.view;
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.view === railView);
  });

  for (const [name, panel] of Object.entries(panels)) {
    panel.hidden = name !== ctx.view;
  }
}

function renderActive() {
  const panel = panels[ctx.view];
  if (!panel) return;

  const active = document.activeElement;
  const focusId = active && active.id && panel.contains(active) ? active.id : null;
  const selectionStart = focusId && typeof active.selectionStart === 'number' ? active.selectionStart : null;
  const selectionEnd = focusId && typeof active.selectionEnd === 'number' ? active.selectionEnd : null;
  const scrollTop = panel.scrollTop;

  panel.innerHTML = VIEWS[ctx.view].render(ctx);
  VIEWS[ctx.view].bind(panel, ctx);
  enhanceSelects(panel);
  panel.scrollTop = scrollTop;

  if (focusId) {
    const restored = panel.querySelector(`#${CSS.escape(focusId)}`);
    if (restored) {
      restored.focus();
      if (selectionStart !== null && typeof restored.setSelectionRange === 'function') {
        restored.setSelectionRange(selectionStart, selectionEnd);
      }
    }
  }
}

function applyState(next, { renderView = false } = {}) {
  const previousGame = ctx.state && ctx.state.settings.gameProfile;
  ctx.state = next;
  if (next.mini) ctx.mini = next.mini;
  renderChrome();
  if (renderView || previousGame !== next.settings.gameProfile) renderActive();
}

function setView(name, { persist = true, force = false } = {}) {
  if (ctx.capturing) stopCapture();
  if (ctx.customCapturing) stopCustomCapture();
  if (!panels[name]) name = 'mini';
  if (!force && ctx.view === name && panels[name].innerHTML.trim()) {
    // Duplicate click/replay of the current tab: refresh data, don't rebuild DOM.
    VIEWS[name]?.refresh?.(ctx);
    return;
  }
  ctx.view = name;
  ctx.campaignDeleteArm = false;
  // Appearance starts collapsed each time Settings is opened; selecting a
  // theme re-renders the view in place and keeps it open via ctx.appearanceOpen.
  if (name === 'settings') ctx.appearanceOpen = false;
  renderChrome();
  renderActive();
  if (name === 'mini' || name === 'stopwatch') miniLastSignature = miniSignature(ctx.mini || {});

  if (persist && ctx.state && ctx.state.settings.ui.lastView !== name) {
    window.nyxih.updateSettings({ ui: { lastView: name } }).catch(() => {});
  }

  // Re-read the folder when opening the tab, so edits made outside Nyxih show up.
  VIEWS[name]?.refresh?.(ctx);
}

/* ---------- campaign tracking ---------- */

async function loadTracker() {
  try {
    ctx.tracker = await window.nyxih.campaignState();
  } catch {
    ctx.tracker = { ok: false, reason: 'error' };
  }
}

async function setCampaignCharacter(id) {
  ctx.tracker = await window.nyxih.campaignSetCharacter(id);
  ctx.campaignDeleteArm = false;
  ctx.catchUpArm = false;
  renderActive();
}

async function createCampaignCharacter(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) {
    toast('Enter a character name.', 'error');
    return;
  }
  const next = await window.nyxih.campaignCreateCharacter(trimmed);
  if (next.created === false) {
    toast(next.reason === 'too-long' ? 'That name is too long.' : 'Could not add that character.', 'error');
    return;
  }
  ctx.tracker = next;
  ctx.campaignNew = false;
  ctx.campaignDraft = '';
  renderActive();
}

async function togglePinned() {
  const pinned = Boolean(ctx.state.settings.companion && ctx.state.settings.companion.tasksPinned);
  ctx.state = await window.nyxih.pinTasks(!pinned);
  renderChrome();
  renderActive();
}

async function completeEarlier() {
  if (!ctx.catchUpArm) {
    ctx.catchUpArm = true;
    renderActive();
    return;
  }
  ctx.catchUpArm = false;
  const before = ctx.tracker && ctx.tracker.earlierUndone ? ctx.tracker.earlierUndone : 0;
  ctx.tracker = await window.nyxih.campaignCompleteBefore();
  renderActive();
  toast(before ? `Marked ${before} earlier objectives done` : 'Nothing to catch up');
}

async function deleteCampaignCharacter() {
  if (!ctx.campaignDeleteArm) {
    ctx.campaignDeleteArm = true;
    renderActive();
    return;
  }
  ctx.campaignDeleteArm = false;
  if (!ctx.tracker || !ctx.tracker.activeId) return;
  ctx.tracker = await window.nyxih.campaignDeleteCharacter(ctx.tracker.activeId);
  renderActive();
  toast('Character removed');
}

async function toggleObjective(id, done) {
  if (!id) return;
  ctx.tracker = await window.nyxih.campaignToggle({ objectiveId: id, done });
  renderActive();
}

async function refreshCampaign() {
  ctx.tracker = await window.nyxih.campaignRefresh();
  renderActive();
  toast('Reconnected to Client.txt');
}

async function save(patch) {
  try {
    const next = await window.nyxih.updateSettings(patch);
    ctx.state = next;
    renderChrome();
    return next;
  } catch (error) {
    toast('Could not save settings.', 'error');
    return ctx.state;
  }
}

/* ---------- actions ---------- */

async function refresh() {
  const button = document.getElementById('btn-refresh');
  if (button) button.disabled = true;
  try {
    const result = await window.nyxih.inspectLog();
    ctx.log = result;

    if (result.ok) {
      if (result.lastZone) toast(`Zone: ${result.lastZone}`, 'good');
      else toast('Log read — no zone line in the tail.', 'info');
    } else {
      const reason = {
        'no-path': 'Nyxih could not find Client.txt automatically.',
        missing: 'Client.txt is no longer at the detected path.',
        denied: 'Windows denied access to Client.txt.',
        'not-a-file': 'The detected Client.txt path points at a folder.'
      }[result.reason] || 'Could not read Client.txt.';
      toast(reason, 'error');
    }
    renderActive();
  } finally {
    if (button) button.disabled = false;
  }
}

async function setGame(game) {
  if (game === 'auto') {
    await save({ gameProfileAuto: true });
    await loadTracker();
    ctx.log = null;
    renderActive();
    toast('Automatic game detection');
    return;
  }
  if (game !== 'poe1' && game !== 'poe2') return;
  const settings = ctx.state.settings || {};
  if (game === settings.gameProfile && settings.gameProfileAuto === false) return;
  await save({ gameProfile: game, gameProfileAuto: false });
  ctx.campaign = await window.nyxih.getCampaign(game);
  await loadTracker();
  // The previous game's log read must not be shown as if it were this game's.
  ctx.log = null;
  renderActive();
  toast(game === 'poe1' ? 'PoE 1 profile (manual)' : 'PoE 2 profile (manual)');
}

function toggleQuest(questId) {
  const game = ctx.state.settings.gameProfile;
  const progress = ctx.state.settings.progress || { poe1: {}, poe2: {} };
  const current = progress[game] || {};
  const next = { ...current, [questId]: !current[questId] };

  // Optimistic: repaint immediately, persist behind it.
  ctx.state.settings.progress = { ...progress, [game]: next };
  renderActive();
  save({ progress: { [game]: next } });
}

function openExternal(url) {
  if (!url) return;
  window.nyxih.openExternal(url);
}

const notesSaver = debounce(async (value) => {
  await save({ ui: { notes: value } });
  const status = document.getElementById('notes-status');
  if (status) status.textContent = 'saved';
}, 500);

function debouncedSaveNotes() {
  return notesSaver;
}

function onNotesChanged() {
  const status = document.getElementById('notes-status');
  if (status) status.textContent = 'saving…';
}

/* ---------- hotkey rebinding ---------- */

function acceleratorFromEvent(event) {
  if (!event.key || ['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return null;
  if (event.key === 'Escape') return null;

  const parts = [];
  if (event.ctrlKey) parts.push('Control');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  if (event.metaKey) parts.push('Super');

  const key = event.key;
  if (key === ' ') parts.push('Space');
  else if (key.length === 1) parts.push(key.toUpperCase());
  else if (/^(Arrow|F\d)/.test(key)) parts.push(key);
  else parts.push(key.charAt(0).toUpperCase() + key.slice(1));

  return parts.join('+');
}

function startCapture(action) {
  ctx.capturing = action;
  ctx.customCapturing = null;
  // Capture on the global input hook, not DOM focus. The overlay is deliberately
  // non-activating, so it cannot be relied on to receive keydown events.
  window.nyxih.beginHotkeyCapture?.({ kind: 'builtin', action });
  renderActive();
  toast('Press the new key combination');
}

function stopCapture() {
  ctx.capturing = null;
  window.nyxih.endHotkeyCapture?.();
  renderActive();
}

function startCustomCapture(id) {
  ctx.customCapturing = id;
  ctx.capturing = null;
  window.nyxih.beginHotkeyCapture?.({ kind: 'custom', id });
  renderActive();
  toast('Press the custom hotkey combination');
}

function stopCustomCapture() {
  ctx.customCapturing = null;
  window.nyxih.endHotkeyCapture?.();
  renderActive();
}

document.addEventListener('keydown', async (event) => {
  // Main-process capture via uiohook owns the recording; ignore DOM key events
  // so one keypress cannot be handled twice.
  if (ctx.capturing || ctx.customCapturing) return;
  if (ctx.customCapturing) {
    if (event.key === 'Escape') {
      event.preventDefault();
      stopCustomCapture();
      return;
    }
    const accelerator = acceleratorFromEvent(event);
    if (!accelerator) return;
    if (!event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
      toast('Use at least one modifier key.', 'error');
      return;
    }
    if (
      event.shiftKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey &&
      (event.key.length === 1 || event.key === ' ')
    ) {
      toast('Shift + a letter/number is a typing shortcut — add Ctrl or Alt.', 'error');
      return;
    }
    const entries = ctx.state.settings.customHotkeys || [];
    const entry = entries.find((item) => item.id === ctx.customCapturing);
    if (!entry) {
      stopCustomCapture();
      return;
    }
    const builtInConflict = Object.entries(ctx.state.settings.hotkeys || {}).find(
      ([name, value]) => value === accelerator
    );
    const customConflict = entries.find(
      (item) => item.id !== entry.id && item.accelerator === accelerator
    );
    if (builtInConflict || customConflict) {
      stopCustomCapture();
      toast(
        `${accelerator} is already used by ${
          builtInConflict ? HOTKEY_NAMES[builtInConflict[0]] || builtInConflict[0] : customConflict.name
        }.`,
        'error'
      );
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    ctx.customCapturing = null;
    renderActive();
    const next = entries.map((item) =>
      item.id === entry.id ? { ...item, accelerator } : item
    );
    await save({ customHotkeys: next });
    window.nyxih.endHotkeyCapture?.();
    window.nyxih.releaseTextFocus?.();
    toast(`${accelerator} saved for ${entry.name}`);
    renderActive();
    return;
  }
  if (!ctx.capturing) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    stopCapture();
    return;
  }

  const accelerator = acceleratorFromEvent(event);
  if (!accelerator) return;
  if (!event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
    toast('Use at least one modifier key.', 'error');
    return;
  }
  // Shift + a printable key is how people type capitals/punctuation. A global
  // shortcut on that combination fires everywhere, including text fields.
  if (
    event.shiftKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey &&
    (event.key.length === 1 || event.key === ' ')
  ) {
    toast('Shift + a letter/number is a typing shortcut — add Ctrl or Alt.', 'error');
    return;
  }

  const action = ctx.capturing;
  const conflict = Object.entries(ctx.state.settings.hotkeys || {}).find(
    ([name, value]) => name !== action && value === accelerator
  );
  const customConflict = (ctx.state.settings.customHotkeys || []).find(
    (entry) => entry.accelerator === accelerator
  );
  if (conflict || customConflict) {
    stopCapture();
    toast(
      `${accelerator} is already used by ${
        conflict ? HOTKEY_NAMES[conflict[0]] || conflict[0] : customConflict.name
      }.`,
      'error'
    );
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  ctx.capturing = null;
  // Paint the chosen combination immediately; waiting for the IPC round-trip
  // left the row stuck on "press keys…" even after the setting was saved.
  renderActive();
  await save({ hotkeys: { [action]: accelerator } });
  window.nyxih.endHotkeyCapture?.();
  window.nyxih.releaseTextFocus?.();

  const failure = (ctx.state.hotkeyFailures || []).find((item) => item.action === action);
  toast(
    failure ? `${accelerator} is already in use` : `${accelerator} saved`,
    failure ? 'error' : 'good'
  );
  renderActive();
});

/* Central GGG account — one top-bar entry point that opens the account view. */

function gggAccountGame() {
  return ctx.state?.settings?.gameProfile === 'poe1' ? 'poe1' : 'poe2';
}

function renderGggAccountButton(status = null) {
  const button = document.getElementById('ggg-account-btn');
  if (!button) return;
  const current = status || ctx.gggLogin || { loggedIn: false };
  const label = String(current.character || current.account || '').trim();
  button.textContent = current.loggedIn ? `GGG: ${label || 'Logged in'}` : 'GGG Login';
  button.title = current.loggedIn
    ? `GGG account: ${label || 'logged in'} — open the GGG account view`
    : 'Log in to GGG for Trade Search, Live Search and Services';
  button.classList.toggle('is-logged-in', Boolean(current.loggedIn));
}

async function refreshGggAccount() {
  try {
    const status = await window.nyxih.tradeSearchLoginStatus?.({ game: gggAccountGame() });
    if (status) {
      ctx.gggLogin = status;
      renderGggAccountButton(status);
    }
  } catch {
    /* best effort; account view shows any login errors */
  }
}

function bindGggAccount() {
  document.getElementById('ggg-account-btn')?.addEventListener('click', () => {
    setView('account', { force: true });
  });
  window.nyxih.onAuthChanged?.((info) => {
    if (!info?.auth || !info.game) return;
    if (info.game !== gggAccountGame()) return;
    ctx.gggLogin = info.auth;
    renderGggAccountButton(info.auth);
    accountView.onAuthChanged?.(info, ctx);
  });
  window.nyxih.onCompanionView?.((payload) => {
    if (payload?.view) setView(payload.view, { force: true });
  });
  void refreshGggAccount();
}

/* ---------- boot ---------- */

function renderPlanning() {
  return `<section class="services-menu-view planning-hub">
    <div class="services-menu-head">
      <div class="services-menu-head-row"><div>
        <span class="eyebrow">Planning</span>
        <h2>Plan your builds and Atlas strategy</h2>
      </div></div>
      <p class="muted small">Builds and Atlas strategies are separate plans. Open the full Path of Building viewer, or design an Atlas tree and save the Waystone and Tablet setup alongside it.</p>
    </div>
    <button class="services-open-card" type="button" data-planning-open="atlas">
      <span class="services-open-icon"><svg class="icon"><use href="#i-atlas" /></svg></span>
      <span class="services-open-copy"><strong>Open Atlas Tree</strong><span>Edit the current Atlas, choose bonuses and save farming strategies.</span></span>
      <span class="services-open-arrow">›</span>
    </button>
    <div class="services-menu-grid">
      <button class="services-menu-card" type="button" data-planning-open="builds">
        <span class="services-menu-card-icon"><svg class="icon"><use href="#i-build" /></svg></span>
        <span class="services-menu-card-copy"><strong>Open Builds</strong><span>Browse characters, gear, gems and calculations.</span></span>
      </button>
      <button class="services-menu-card" type="button" data-planning-open="viewer">
        <span class="services-menu-card-icon"><svg class="icon"><use href="#i-atlas" /></svg></span>
        <span class="services-menu-card-copy"><strong>Quick Viewer</strong><span>Read-only view of your saved Atlas strategies.</span></span>
      </button>
      <div class="services-menu-card services-menu-card-wide planning-info-tile">
        <span class="services-menu-card-icon"><svg class="icon"><use href="#i-notes" /></svg></span>
        <span class="services-menu-card-copy"><strong>Separate plans</strong><span>Atlas allocations and farming setups stay independent of character builds. The Quick Viewer reuses your saved strategies without changing them.</span></span>
      </div>
    </div>
    <p class="services-menu-help">Atlas editor: <kbd>Alt+A</kbd> · Quick Viewer: <kbd>Alt+Shift+A</kbd></p>
  </section>`;
}
function bindPlanning(panel) {
  panel.querySelector('[data-planning-open="builds"]')?.addEventListener('click', () => window.nyxih.openBuilds?.());
  panel.querySelector('[data-planning-open="atlas"]')?.addEventListener('click', () => window.nyxih.openAtlas?.());
  panel.querySelector('[data-planning-open="viewer"]')?.addEventListener('click', () => window.nyxih.atlasViewerOpen?.());
}

function bindChrome() {
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.addEventListener('click', () => setView(button.dataset.view));
  });
  document.getElementById('rail-war-atlas')?.addEventListener('click', () => {
    window.nyxih.openWarAtlas?.();
  });
  document.getElementById('rail-builds')?.addEventListener('click', () => {
    setView('planning');
  });

  const clickThroughButton = document.getElementById('btn-clickthrough');
  clickThroughButton?.addEventListener('click', async () => {
    const next = await window.nyxih.setClickThrough(!ctx.state.clickThrough);
    applyState({ ...ctx.state, clickThrough: next });
  });

  document.getElementById('btn-hide')?.addEventListener('click', () => window.nyxih.hideWindow());
  document.getElementById('btn-close-companion')?.addEventListener('click', () => window.nyxih.hideWindow());
  document.getElementById('btn-refresh')?.addEventListener('click', () => refresh());

  // Community & support links (topbar icon buttons, Services menu footer).
  // Delegated so re-rendered views keep working; explicit clicks only.
  document.addEventListener('click', (event) => {
    const trigger = event.target instanceof Element ? event.target.closest('[data-open-url]') : null;
    if (!trigger) return;
    event.preventDefault();
    openExternal(trigger.dataset.openUrl);
  });

  // Escape is the panic hatch: whatever state you are in, hand the mouse back.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.activeElement === document.body) {
      // Esc closes the panel like any other window. Turning click-through on here
      // left a visible but unclickable panel and a hidden lens — it looked like the
      // app had vanished.
      window.nyxih.hideWindow();
    }
  });
}

async function boot() {
  ctx.state = await window.nyxih.getState();
  ctx.mini = ctx.state.mini;
  ctx.setView = setView;
  ctx.renderActive = renderActive;
  ctx.miniRunId = null;
  ctx.miniRunPreset = 'all';
  // Closed by default; the campaign guide expands from its Companion bar.
  ctx.companionGuideOpen = false;

  bindChrome();
  bindGggAccount();
  setView('mini', { persist: false, force: true });
  renderChrome();

  // Campaign data is only needed by the feed. Never block navigation on it.
  Promise.allSettled([
    window.nyxih.getCampaign(ctx.state.settings.gameProfile),
    loadTracker()
  ]).then(([campaign]) => {
    if (campaign.status === 'fulfilled') ctx.campaign = campaign.value;
    if (ctx.view === 'feed' || ctx.view === 'mini') renderActive();
  });

  // Do not toast startup hotkey conflicts: the previous Nyxih instance can still
  // own a shortcut for a moment and the retry clears it. Persistent conflicts
  // are shown next to the offending hotkey in Settings.
}

window.addEventListener('error', (event) => {
  window.nyxih.reportError({
    type: 'window',
    message: event.message,
    source: event.filename,
    line: event.lineno,
    stack: event.error && event.error.stack
  });
});

window.addEventListener('unhandledrejection', (event) => {
  window.nyxih.reportError({
    type: 'promise',
    message: String((event.reason && event.reason.message) || event.reason)
  });
});

window.nyxih.onState((next) => {
  const previousWatch = ctx.state?.gameWatch || {};
  const nextWatch = next.gameWatch || {};
  const watchChanged = JSON.stringify(previousWatch) !== JSON.stringify(nextWatch);
  const gameChanged = !ctx.state || ctx.state.settings.gameProfile !== next.settings.gameProfile;
  applyState(next, { renderView: gameChanged });
  if (gameChanged) {
    void refreshGggAccount();
    loadTracker().then(() => {
      renderActive();
    });
  } else if (watchChanged && ctx.view === 'settings') {
    renderActive();
  }
});

window.nyxih.onHotkeyCaptured((result) => {
  if (!result) return;
  const wasCapturing = Boolean(ctx.capturing || ctx.customCapturing);
  ctx.capturing = null;
  ctx.customCapturing = null;
  if (!wasCapturing) return;
  renderActive();
  if (result.canceled) {
    toast('Hotkey capture canceled');
  } else if (!result.ok) {
    toast(result.message || 'Could not set that hotkey.', 'error');
  } else if (Array.isArray(result.reassigned) && result.reassigned.length) {
    const cleared = result.reassigned.join(', ');
    toast(
      `${result.accelerator} saved. ${cleared} ${result.reassigned.length === 1 ? 'is' : 'are'} now not set.`,
      'good'
    );
  } else {
    toast(`${result.accelerator} saved`, 'good');
  }
});

let miniLastSignature = null;
function miniSignature(state) {
  return JSON.stringify({
    status: state.status,
    timerId: state.timerId,
    runName: state.runName,
    activePresetId: state.activePresetId,
    runPresetId: state.runPresetId,
    panelTimerId: state.panelTimerId,
    timers: (state.timers || []).map((item) => ({
      id: item.id,
      name: item.name,
      status: item.status,
      presetId: item.presetId,
      presetName: item.presetName,
      showInPanel: item.showInPanel
    })),
    presets: (state.presets || []).map((item) => item.id),
    runs: (state.runs || []).map((item) => item.id),
    guideOn: state.guideOn,
    timerOn: state.timerOn,
    tasksClickThrough: state.tasksClickThrough,
    miniError: state.miniError || ''
  });
}

window.nyxih.onMiniState((next) => {
  ctx.mini = next;
  // Do not rebuild the Start-new dialog under the player's cursor.
  if ((ctx.view === 'stopwatch' || ctx.view === 'mini') && ctx.miniDialogOpen) return;
  if (ctx.view === 'mini' || ctx.view === 'stopwatch') {
    const signature = miniSignature(next);
    // The running clock ticks once a second. Patch only the digits; replacing
    // the whole panel detaches buttons under the pointer and loses clicks.
    if (signature === miniLastSignature) {
      if (ctx.view === 'stopwatch') patchMiniClock(ctx);
      return;
    }
    miniLastSignature = signature;
    renderActive();
    return;
  }
  if (ctx.view === 'mini-runs' || ctx.view === 'mini-categories') {
    const signature = miniSignature(next);
    if (signature === miniLastSignature) return;
    miniLastSignature = signature;
    renderActive();
  }
});

window.nyxih.onMiniOpen(() => setView('stopwatch'));

window.nyxih.onRefresh(() => refresh());

window.nyxih.onLibraryChanged(({ kind } = {}) => {
  const view = VIEWS[kind];
  if (!view) return;
  if (ctx.view === kind) view.refresh?.(ctx);
  else view.markStale?.();
});

// Opening the lens always lands on the Companion, even if another tab was left open.
window.nyxih.onHome(() => {
  if (ctx.view !== 'mini') setView('mini');
});

window.nyxih.onCampaign((next) => {
  ctx.tracker = next;
  // Do not rebuild the view under the user's fingers while they are naming a character.
  const focused = document.activeElement;
  if (ctx.campaignNew && focused && focused.id === 'campaign-new-name') return;
  if (ctx.view === 'feed' || ctx.view === 'mini' || ctx.view === 'campaign') renderActive();
});

boot().catch((error) => {
  document.body.innerHTML = `<div style="padding:24px;color:#d97070;font:13px system-ui">Nyxih failed to start: ${esc(error.message)}</div>`;
  window.nyxih.reportError({ type: 'boot', message: error.message, stack: error.stack });
});
