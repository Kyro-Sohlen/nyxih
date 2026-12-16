'use strict';

/**
 * Nyxih Mini state: area-guide switch, stopwatch timers, categories and saved runs.
 *
 * Timers are persistent cards created from the Stopwatch page: Play/Pause/Stop
 * each one, and pick at most one to show in the overlay Stopwatch panel. Every
 * change is written to %APPDATA%/Nyxih/mini.json. Stop (and removing a timer
 * with time on it) autosaves a run to Saved timers; saved runs are unlimited
 * because a run record is tiny.
 *
 * Legacy v1 single-timer files (root status/runName/timerOn) are migrated on
 * load into one timer card. Running timers are persisted with a short heartbeat
 * and come back paused after a restart instead of counting offline time.
 */

const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');

const VERSION = 2;
const DEFAULT_PRESETS = [
  { id: 'maps', name: 'Map runs', createdAt: null, analytics: false, locked: false },
  { id: 'leveling', name: 'Leveling', createdAt: null, analytics: true, locked: true }
];

const DEFAULTS = {
  version: VERSION,
  guideOn: true,
  tasksClickThrough: false,
  activePresetId: 'maps',
  panelTimerId: null,
  presets: DEFAULT_PRESETS.map((preset) => ({ ...preset })),
  timers: [],
  runs: []
};

function now() {
  return Date.now();
}

function isoNow() {
  return new Date().toISOString();
}

function uid(prefix) {
  return `${prefix}-${now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function cleanPresets(raw) {
  let presets = Array.isArray(raw)
    ? raw
        .filter((preset) => preset && typeof preset.name === 'string')
        .map((preset) => ({
          id: typeof preset.id === 'string' && preset.id ? preset.id : uid('preset'),
          name: preset.name.trim().slice(0, 80) || 'Preset',
          createdAt: preset.createdAt || null,
          analytics: preset.id === 'leveling' || Boolean(preset.analytics),
          locked: preset.id === 'leveling'
        }))
    : [];
  if (!presets.some((preset) => preset.id === 'leveling')) {
    presets.unshift({
      id: 'leveling',
      name: 'Leveling',
      createdAt: null,
      analytics: true,
      locked: true
    });
  }
  if (!presets.length) presets = DEFAULT_PRESETS.map((preset) => ({ ...preset }));
  return presets;
}

function cleanRuns(raw) {
  if (!Array.isArray(raw)) return [];
  // Unlimited history: each run is a small JSON record. Older builds capped at
  // 500 (and the user asked about 100 vs unlimited); stopping a timer now keeps
  // every run. The Saved timers view is the only place that enumerates them.
  return raw
    .filter((run) => run && typeof run.name === 'string' && number(run.elapsedMs) > 0)
    .map((run) => ({
      id: typeof run.id === 'string' && run.id ? run.id : uid('run'),
      name: run.name.trim().slice(0, 120) || 'Run',
      presetId: typeof run.presetId === 'string' ? run.presetId : null,
      presetName: typeof run.presetName === 'string' ? run.presetName : '',
      elapsedMs: Math.max(0, Math.round(number(run.elapsedMs))),
      savedAt: run.savedAt || isoNow()
    }));
}

function cleanTimer(raw, presets, fallbackPresetId) {
  if (!raw || typeof raw !== 'object') return null;
  const preset = presets.find((entry) => entry.id === raw.presetId);
  const fallback = presets.some((entry) => entry.id === fallbackPresetId)
    ? fallbackPresetId
    : presets[0]?.id || null;
  const status = ['running', 'paused'].includes(raw.status) ? raw.status : 'idle';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid('timer'),
    name: (typeof raw.name === 'string' ? raw.name.trim() : '').slice(0, 120) || 'Timer',
    presetId: preset ? preset.id : fallback,
    presetName: preset ? preset.name : (typeof raw.presetName === 'string' ? raw.presetName : ''),
    accumulatedMs: Math.max(0, Math.round(number(raw.accumulatedMs))),
    startedAt: null,
    // Loading always comes back paused: never count the time the PC was off.
    status: status === 'running' ? 'paused' : status,
    showInPanel: Boolean(raw.showInPanel),
    createdAt: raw.createdAt || isoNow()
  };
}

function clampState(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const presets = cleanPresets(source.presets);
  const activePresetId = presets.some((preset) => preset.id === source.activePresetId)
    ? source.activePresetId
    : presets[0].id;
  const seenIds = new Set();
  let timers = [];
  if (Array.isArray(source.timers)) {
    timers = source.timers
      .map((entry) => cleanTimer(entry, presets, activePresetId))
      .filter((timer) => {
        if (!timer) return false;
        if (seenIds.has(timer.id)) timer.id = uid('timer');
        seenIds.add(timer.id);
        return true;
      });
  } else {
    // v1 migration: the single root timer becomes one timer card.
    const legacyStatus = ['running', 'paused'].includes(source.status) ? source.status : 'idle';
    const legacyElapsed = Math.max(0, number(source.accumulatedMs));
    const hasLegacyTimer =
      legacyStatus !== 'idle' ||
      legacyElapsed > 0 ||
      Boolean(source.runName) ||
      Boolean(source.timerOn);
    if (hasLegacyTimer) {
      const migrated = cleanTimer(
        {
          id: 'legacy-timer',
          name: source.runName || 'Timer',
          presetId: source.runPresetId || activePresetId,
          accumulatedMs: legacyElapsed,
          status: legacyStatus,
          showInPanel: Boolean(source.timerOn),
          createdAt: isoNow()
        },
        presets,
        activePresetId
      );
      if (migrated) timers = [migrated];
    }
  }

  // Only one timer may be shown in the overlay panel at a time.
  let panelTimerId = null;
  const requested = timers.find(
    (timer) => timer.id === source.panelTimerId && timer.showInPanel
  );
  if (requested) panelTimerId = requested.id;
  else {
    const shown = timers.find((timer) => timer.showInPanel);
    panelTimerId = shown ? shown.id : null;
  }
  for (const timer of timers) timer.showInPanel = timer.id === panelTimerId;

  return {
    version: VERSION,
    guideOn: source.guideOn === undefined ? true : Boolean(source.guideOn),
    tasksClickThrough: Boolean(source.tasksClickThrough),
    activePresetId,
    panelTimerId,
    presets,
    timers,
    runs: cleanRuns(source.runs)
  };
}

class MiniStore extends EventEmitter {
  constructor() {
    super();
    this.file = null;
    this.data = clampState(DEFAULTS);
    this.interval = null;
    this.heartbeatAt = 0;
    this.lastTickKey = '';
  }

  init(userDataDir) {
    this.file = path.join(userDataDir, 'mini.json');
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = clampState(raw);
    } catch {
      this.data = clampState(DEFAULTS);
    }
    // Persist the migrated/normalized shape (and pause anything that was running).
    this.write();
    this.startClock();
    this.emit('change', this.state());
    return this.state();
  }

  timerElapsed(timer) {
    const base = Math.max(0, number(timer?.accumulatedMs));
    if (!timer || timer.status !== 'running' || !timer.startedAt) return base;
    return base + Math.max(0, now() - timer.startedAt);
  }

  startClock() {
    if (this.interval) return;
    this.interval = setInterval(() => {
      const running = this.data.timers.filter(
        (timer) => timer.status === 'running' && timer.startedAt
      );
      if (!running.length) return;
      const key = running
        .map((timer) => `${timer.id}:${Math.floor(this.timerElapsed(timer) / 1000)}`)
        .join('|');
      if (key === this.lastTickKey) return;
      this.lastTickKey = key;
      if (now() - this.heartbeatAt > 5000) {
        this.heartbeatAt = now();
        for (const timer of running) {
          timer.accumulatedMs = Math.round(this.timerElapsed(timer));
          timer.startedAt = now();
        }
        this.write();
      }
      this.emit('tick', this.state());
    }, 250);
  }

  currentPreset() {
    return this.data.presets.find((preset) => preset.id === this.data.activePresetId) || null;
  }

  targetTimer(id) {
    if (id) return this.data.timers.find((timer) => timer.id === id) || null;
    return (
      this.data.timers.find((timer) => timer.id === this.data.panelTimerId) ||
      this.data.timers.find((timer) => timer.status === 'running') ||
      this.data.timers[0] ||
      null
    );
  }

  state() {
    const presets = this.data.presets;
    const selected = this.data.timers.find((timer) => timer.id === this.data.panelTimerId) || null;
    const activePreset = this.currentPreset();
    const timers = this.data.timers.map((timer) => {
      const preset = presets.find((entry) => entry.id === timer.presetId);
      return {
        ...timer,
        presetName: preset ? preset.name : timer.presetName || '',
        elapsedMs: Math.round(this.timerElapsed(timer))
      };
    });
    const selectedPublic = selected ? timers.find((timer) => timer.id === selected.id) || null : null;
    return {
      guideOn: Boolean(this.data.guideOn),
      tasksClickThrough: Boolean(this.data.tasksClickThrough),
      timerOn: timers.some((timer) => timer.showInPanel),
      timerId: selectedPublic ? selectedPublic.id : null,
      status: selectedPublic ? selectedPublic.status : 'idle',
      elapsedMs: selectedPublic ? selectedPublic.elapsedMs : 0,
      runName: selectedPublic ? selectedPublic.name : '',
      runPresetId: selectedPublic ? selectedPublic.presetId : null,
      runPresetName: selectedPublic ? selectedPublic.presetName : '',
      panelTimerId: this.data.panelTimerId,
      activePresetId: activePreset ? activePreset.id : null,
      activePresetName: activePreset ? activePreset.name : '',
      presets: presets.map((preset) => ({ ...preset })),
      timers,
      runs: this.data.runs.map((run) => ({ ...run }))
    };
  }

  write() {
    if (!this.file) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const timers = this.data.timers.map((timer) => ({
        ...timer,
        accumulatedMs: Math.round(this.timerElapsed(timer)),
        startedAt: timer.status === 'running' ? now() : null
      }));
      const disk = {
        version: VERSION,
        guideOn: Boolean(this.data.guideOn),
        tasksClickThrough: Boolean(this.data.tasksClickThrough),
        activePresetId: this.data.activePresetId,
        panelTimerId: this.data.panelTimerId,
        presets: this.data.presets,
        timers,
        runs: this.data.runs
      };
      const temp = `${this.file}.tmp`;
      fs.writeFileSync(temp, JSON.stringify(disk), 'utf8');
      fs.renameSync(temp, this.file);
    } catch {
      /* state persistence is best effort */
    }
  }

  changed() {
    this.write();
    const state = this.state();
    this.emit('change', state);
    return state;
  }

  setGuide(value) {
    this.data.guideOn = Boolean(value);
    return this.changed();
  }

  setTasksClickThrough(value) {
    this.data.tasksClickThrough = Boolean(value);
    return this.changed();
  }

  createTimer({ name, presetId } = {}) {
    const preset =
      this.data.presets.find((entry) => entry.id === presetId) || this.currentPreset();
    const fallbackName = `${preset ? preset.name : 'Timer'} ${new Date().toLocaleString()}`;
    const timer = {
      id: uid('timer'),
      name: (String(name || '').trim() || fallbackName).slice(0, 120),
      presetId: preset ? preset.id : null,
      presetName: preset ? preset.name : '',
      accumulatedMs: 0,
      startedAt: null,
      status: 'idle',
      showInPanel: false,
      createdAt: isoNow()
    };
    // Newest first so a newly created timer appears directly under Create.
    this.data.timers.unshift(timer);
    if (preset) this.data.activePresetId = preset.id;
    const state = this.changed();
    return { ok: true, state, timerId: timer.id };
  }

  /**
   * One-press "instant timer": create a new timer in the current/default
   * category, start it immediately, and make it the panel timer.
   */
  instantTimer({ name, presetId } = {}) {
    const preset =
      this.data.presets.find((entry) => entry.id === presetId) || this.currentPreset();
    const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const timer = {
      id: uid('timer'),
      name: (String(name || '').trim() || `${preset ? preset.name : 'Timer'} ${stamp}`).slice(0, 120),
      presetId: preset ? preset.id : null,
      presetName: preset ? preset.name : '',
      accumulatedMs: 0,
      startedAt: now(),
      status: 'running',
      showInPanel: true,
      createdAt: isoNow()
    };
    for (const entry of this.data.timers) entry.showInPanel = false;
    this.data.timers.unshift(timer);
    this.data.panelTimerId = timer.id;
    if (preset) this.data.activePresetId = preset.id;
    this.lastTickKey = '';
    return { ok: true, state: this.changed(), timerId: timer.id };
  }

  /** Exact in-memory snapshot for the startup smoke check (restored verbatim). */
  snapshot() {
    return JSON.parse(JSON.stringify(this.data));
  }

  restore(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return this.state();
    this.data = JSON.parse(JSON.stringify(snapshot));
    this.lastTickKey = '';
    return this.changed();
  }

  playTimer(id) {
    const timer = this.targetTimer(id);
    if (!timer) return { ok: false, reason: 'missing', state: this.state() };
    if (timer.status === 'running') return { ok: true, state: this.state() };
    if (timer.status === 'paused') {
      timer.startedAt = now();
      timer.status = 'running';
    } else {
      timer.accumulatedMs = 0;
      timer.startedAt = now();
      timer.status = 'running';
    }
    this.lastTickKey = '';
    return { ok: true, state: this.changed() };
  }

  pauseTimer(id) {
    const timer = this.targetTimer(id);
    if (!timer || timer.status !== 'running') return { ok: true, state: this.state() };
    timer.accumulatedMs = Math.round(this.timerElapsed(timer));
    timer.startedAt = null;
    timer.status = 'paused';
    this.lastTickKey = '';
    return { ok: true, state: this.changed() };
  }

  recordRun(timer, elapsed) {
    const preset = this.data.presets.find((entry) => entry.id === timer.presetId);
    const run = {
      id: uid('run'),
      name: timer.name,
      presetId: preset ? preset.id : timer.presetId || null,
      presetName: preset ? preset.name : timer.presetName || '',
      elapsedMs: Math.max(1, Math.round(elapsed)),
      savedAt: isoNow()
    };
    this.data.runs.push(run);
    return run;
  }

  stopTimer(id) {
    const timer = this.targetTimer(id);
    if (!timer) return { ok: false, reason: 'missing', state: this.state() };
    const elapsed = Math.round(this.timerElapsed(timer));
    const run = elapsed > 0 ? this.recordRun(timer, elapsed) : null;
    timer.accumulatedMs = 0;
    timer.startedAt = null;
    timer.status = 'idle';
    this.lastTickKey = '';
    const state = this.changed();
    return { ok: true, state, saved: Boolean(run), run };
  }

  removeTimer(id) {
    const timer = this.targetTimer(id);
    if (!timer) return { ok: false, reason: 'missing', state: this.state() };
    const elapsed = Math.round(this.timerElapsed(timer));
    const run = elapsed > 0 ? this.recordRun(timer, elapsed) : null;
    this.data.timers = this.data.timers.filter((entry) => entry.id !== timer.id);
    if (this.data.panelTimerId === timer.id) {
      const nextShown = this.data.timers.find((entry) => entry.showInPanel);
      this.data.panelTimerId = nextShown ? nextShown.id : null;
    }
    const state = this.changed();
    return { ok: true, state, saved: Boolean(run), run };
  }

  showTimerInPanel(id, value) {
    const timer = this.targetTimer(id);
    if (!timer) return { ok: false, reason: 'missing', state: this.state() };
    if (value) {
      for (const entry of this.data.timers) entry.showInPanel = false;
      timer.showInPanel = true;
      this.data.panelTimerId = timer.id;
    } else {
      timer.showInPanel = false;
      if (this.data.panelTimerId === timer.id) this.data.panelTimerId = null;
    }
    return { ok: true, state: this.changed() };
  }

  hidePanel() {
    for (const timer of this.data.timers) timer.showInPanel = false;
    this.data.panelTimerId = null;
    return this.changed();
  }

  addPreset(name) {
    const value = String(name || '').trim().slice(0, 80);
    if (!value) return { ok: false, reason: 'empty', state: this.state() };
    if (this.data.presets.some((preset) => preset.name.toLowerCase() === value.toLowerCase())) {
      return { ok: false, reason: 'duplicate', state: this.state() };
    }
    const preset = { id: uid('preset'), name: value, createdAt: isoNow(), analytics: false, locked: false };
    this.data.presets.push(preset);
    this.data.activePresetId = preset.id;
    return { ok: true, state: this.changed(), preset };
  }

  deletePreset(id) {
    const preset = this.data.presets.find((item) => item.id === id);
    if (!preset || preset.locked || preset.id === 'leveling') return this.state();
    if (this.data.presets.length <= 1) return this.state();
    this.data.presets = this.data.presets.filter((item) => item.id !== id);
    if (this.data.activePresetId === id) this.data.activePresetId = this.data.presets[0].id;
    const fallback = this.data.presets[0];
    for (const timer of this.data.timers) {
      if (timer.presetId === id) {
        timer.presetId = fallback.id;
        timer.presetName = fallback.name;
      }
    }
    return this.changed();
  }

  renamePreset(id, name) {
    const preset = this.data.presets.find((item) => item.id === id);
    const value = String(name || '').trim().slice(0, 80);
    if (!preset || !value) return this.state();
    if (this.data.presets.some((item) => item.id !== id && item.name.toLowerCase() === value.toLowerCase())) {
      return this.state();
    }
    preset.name = value;
    for (const timer of this.data.timers) {
      if (timer.presetId === id) timer.presetName = value;
    }
    return this.changed();
  }

  selectPreset(id) {
    if (!this.data.presets.some((preset) => preset.id === id)) return this.state();
    this.data.activePresetId = id;
    return this.changed();
  }

  deleteRun(id) {
    this.data.runs = this.data.runs.filter((run) => run.id !== id);
    return this.changed();
  }

  command(payload = {}) {
    const action = String(payload.action || '');
    switch (action) {
      case 'guide':
        return { ok: true, state: this.setGuide(payload.value) };
      case 'tasks-click-through':
        return { ok: true, state: this.setTasksClickThrough(payload.value) };
      case 'create-timer':
        return this.createTimer(payload);
      case 'instant-timer':
        return this.instantTimer(payload);
      case 'play':
      case 'start':
      case 'resume':
        return this.playTimer(payload.id);
      case 'pause':
        return this.pauseTimer(payload.id);
      case 'stop':
        return this.stopTimer(payload.id);
      case 'remove-timer':
        return this.removeTimer(payload.id);
      case 'show-panel':
        return this.showTimerInPanel(payload.id, payload.value);
      case 'hide-panel':
        return { ok: true, state: this.hidePanel() };
      case 'timer': {
        // Compatibility: value=false hides the panel; value=true shows the
        // selected (or first) timer.
        if (!payload.value) return { ok: true, state: this.hidePanel() };
        const timer = this.targetTimer(payload.id);
        if (!timer) return { ok: false, reason: 'missing', state: this.state() };
        return this.showTimerInPanel(timer.id, true);
      }
      case 'add-preset':
        return this.addPreset(payload.name);
      case 'rename-preset':
        return { ok: true, state: this.renamePreset(payload.id, payload.name) };
      case 'delete-preset':
        return { ok: true, state: this.deletePreset(payload.id) };
      case 'select-preset':
        return { ok: true, state: this.selectPreset(payload.id) };
      case 'delete-run':
        return { ok: true, state: this.deleteRun(payload.id) };
      default:
        return { ok: false, reason: 'unknown-action', state: this.state() };
    }
  }

  shutdown() {
    for (const timer of this.data.timers) {
      if (timer.status === 'running') {
        timer.accumulatedMs = Math.round(this.timerElapsed(timer));
        timer.startedAt = null;
        timer.status = 'paused';
      }
    }
    this.write();
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
  }
}

const mini = new MiniStore();
mini.MiniStore = MiniStore;
module.exports = mini;
