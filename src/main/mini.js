'use strict';

/**
 * Nyxih Mini state: always-on area guide switch, stopwatch, presets and saved runs.
 *
 * Lives in %APPDATA%/Nyxih/mini.json. A running stopwatch is persisted with a
 * short heartbeat; on the next Nyxih start it comes back paused instead of
 * counting the time the PC was off.
 */

const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = {
  version: 1,
  guideOn: true,
  timerOn: false,
  mapTimer: true,
  mapTimerAutoStart: true,
  tasksClickThrough: false,
  status: 'idle',
  accumulatedMs: 0,
  startedAt: null,
  runName: '',
  runPresetId: null,
  activePresetId: 'maps',
  presets: [
    { id: 'maps', name: 'Map runs', createdAt: null, analytics: false, locked: false },
    { id: 'leveling', name: 'Leveling', createdAt: null, analytics: true, locked: true }
  ],
  runs: []
};

const MAX_RUNS = 500;

function now() {
  return Date.now();
}

function uid(prefix) {
  return `${prefix}-${now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clampState(raw) {
  const state = { ...DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) };
  state.version = 1;
  state.guideOn = Boolean(state.guideOn);
  state.timerOn = Boolean(state.timerOn);
  state.mapTimer = state.mapTimer !== false;
  state.mapTimerAutoStart = state.mapTimerAutoStart !== false;
  state.tasksClickThrough = Boolean(state.tasksClickThrough);
  state.status = ['running', 'paused'].includes(state.status) ? state.status : 'idle';
  state.accumulatedMs = Math.max(0, number(state.accumulatedMs));
  state.startedAt = state.status === 'running' ? number(state.startedAt, null) : null;
  if (state.status === 'running' && !state.startedAt) {
    state.status = 'paused';
    state.startedAt = null;
  }
  state.presets = Array.isArray(state.presets)
    ? state.presets
        .filter((preset) => preset && typeof preset.name === 'string')
        .map((preset) => ({
          id: typeof preset.id === 'string' ? preset.id : uid('preset'),
          name: preset.name.trim().slice(0, 80) || 'Preset',
          createdAt: preset.createdAt || null,
          analytics: preset.id === 'leveling' || Boolean(preset.analytics),
          locked: preset.id === 'leveling'
        }))
    : [];
  if (!state.presets.some((preset) => preset.id === 'leveling')) {
    state.presets.unshift({
      id: 'leveling',
      name: 'Leveling',
      createdAt: null,
      analytics: true,
      locked: true
    });
  }
  if (!state.presets.length) {
    state.presets = DEFAULTS.presets.map((preset) => ({ ...preset }));
  }
  if (!state.presets.some((preset) => preset.id === state.activePresetId)) {
    state.activePresetId = state.presets[0].id;
  }
  state.runName = typeof state.runName === 'string' ? state.runName.slice(0, 120) : '';
  state.runPresetId = state.presets.some((preset) => preset.id === state.runPresetId)
    ? state.runPresetId
    : null;
  state.runs = Array.isArray(state.runs)
    ? state.runs
        .filter((run) => run && typeof run.name === 'string' && number(run.elapsedMs) > 0)
        .slice(-MAX_RUNS)
        .map((run) => ({
          id: typeof run.id === 'string' ? run.id : uid('run'),
          name: run.name.trim().slice(0, 120) || 'Run',
          presetId: typeof run.presetId === 'string' ? run.presetId : null,
          presetName: typeof run.presetName === 'string' ? run.presetName : '',
          elapsedMs: Math.max(0, Math.round(number(run.elapsedMs))),
          savedAt: run.savedAt || new Date().toISOString()
        }))
    : [];
  return state;
}

class MiniStore extends EventEmitter {
  constructor() {
    super();
    this.file = null;
    this.data = clampState(DEFAULTS);
    this.interval = null;
    this.heartbeatAt = 0;
    this.lastTickSecond = -1;
  }

  init(userDataDir) {
    this.file = path.join(userDataDir, 'mini.json');
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = clampState(raw);
      // Early map-timer builds could save phantom sub-second "Map Run" entries
      // when a campaign-profile restart briefly looked like a map entry.
      const beforeRuns = this.data.runs.length;
      this.data.runs = this.data.runs.filter(
        (run) => !(run.elapsedMs < 1000 && /^Map Run /i.test(run.name))
      );
      if (this.data.runs.length !== beforeRuns) this.write();
      if (this.data.status === 'running') {
        // The app was closed while running. Do not count offline time.
        this.data.status = 'paused';
        this.data.startedAt = null;
        this.write();
      }
    } catch {
      this.data = clampState(DEFAULTS);
      this.write();
    }
    this.startClock();
    this.emit('change', this.state());
    return this.state();
  }

  startClock() {
    if (this.interval) return;
    this.interval = setInterval(() => {
      if (this.data.status !== 'running') return;
      const second = Math.floor(this.elapsedMs() / 1000);
      if (second === this.lastTickSecond) return;
      this.lastTickSecond = second;
      if (now() - this.heartbeatAt > 5000) {
        this.heartbeatAt = now();
        this.data.accumulatedMs = this.elapsedMs();
        this.data.startedAt = now();
        this.write();
      }
      this.emit('tick', this.state());
    }, 250);
  }

  elapsedMs() {
    const base = Math.max(0, number(this.data.accumulatedMs));
    if (this.data.status !== 'running' || !this.data.startedAt) return base;
    return base + Math.max(0, now() - this.data.startedAt);
  }

  currentPreset() {
    return this.data.presets.find((preset) => preset.id === this.data.activePresetId) || null;
  }

  runPreset() {
    return this.data.presets.find((preset) => preset.id === this.data.runPresetId) ||
      this.currentPreset();
  }

  state() {
    const preset = this.currentPreset();
    const runPreset = this.runPreset();
    return {
      guideOn: Boolean(this.data.guideOn),
      timerOn: Boolean(this.data.timerOn),
      status: this.data.status,
      elapsedMs: Math.round(this.elapsedMs()),
      runName: this.data.runName,
      runPresetId: runPreset ? runPreset.id : null,
      runPresetName: runPreset ? runPreset.name : '',
      activePresetId: preset ? preset.id : null,
      activePresetName: preset ? preset.name : '',
      mapTimer: this.data.mapTimer,
      mapTimerAutoStart: this.data.mapTimerAutoStart,
      tasksClickThrough: this.data.tasksClickThrough,
      presets: this.data.presets.map((item) => ({ ...item })),
      runs: this.data.runs.map((run) => ({ ...run }))
    };
  }

  write() {
    if (!this.file) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const temp = `${this.file}.tmp`;
      const disk = {
        ...this.data,
        accumulatedMs: Math.round(this.elapsedMs()),
        startedAt: this.data.status === 'running' ? now() : null
      };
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

  setTimer(value) {
    this.data.timerOn = Boolean(value);
    return this.changed();
  }

  setMapTimer(value) {
    this.data.mapTimer = Boolean(value);
    return this.changed();
  }

  setMapTimerAutoStart(value) {
    this.data.mapTimerAutoStart = Boolean(value);
    return this.changed();
  }

  setTasksClickThrough(value) {
    this.data.tasksClickThrough = Boolean(value);
    return this.changed();
  }

  start() {
    if (this.data.status === 'paused') return this.resume();
    if (this.data.status === 'running') return this.state();
    this.data.accumulatedMs = 0;
    this.data.startedAt = now();
    this.data.status = 'running';
    this.data.runName = this.data.runName || 'Untitled run';
    this.data.runPresetId = this.data.runPresetId || this.data.activePresetId;
    this.lastTickSecond = -1;
    return this.changed();
  }

  startNew({ name, presetId, panel = false } = {}) {
    const preset = this.data.presets.find((item) => item.id === presetId) || this.currentPreset();
    this.data.status = 'idle';
    this.data.accumulatedMs = 0;
    this.data.startedAt = null;
    this.data.runName = '';
    this.data.runPresetId = null;
    this.lastTickSecond = -1;
    this.data.runName = String(name || '').trim().slice(0, 120) ||
      `${preset ? preset.name : 'Run'} ${new Date().toLocaleString()}`;
    this.data.runPresetId = preset ? preset.id : null;
    if (preset) this.data.activePresetId = preset.id;
    this.data.timerOn = Boolean(panel);
    return this.start();
  }

  pause() {
    if (this.data.status !== 'running') return this.state();
    this.data.accumulatedMs = this.elapsedMs();
    this.data.startedAt = null;
    this.data.status = 'paused';
    return this.changed();
  }

  resume() {
    if (this.data.status !== 'paused') return this.start();
    this.data.startedAt = now();
    this.data.status = 'running';
    this.lastTickSecond = -1;
    return this.changed();
  }

  stop() {
    if (this.data.status === 'running') this.data.accumulatedMs = this.elapsedMs();
    this.data.status = 'idle';
    this.data.accumulatedMs = 0;
    this.data.startedAt = null;
    this.data.runName = '';
    this.data.runPresetId = null;
    this.lastTickSecond = -1;
    return this.changed();
  }

  saveRun(name) {
    const elapsed = Math.round(this.elapsedMs());
    if (elapsed <= 0) return { ok: false, reason: 'empty', state: this.state() };
    if (this.data.status === 'running') {
      this.data.accumulatedMs = elapsed;
      this.data.startedAt = null;
    }
    const preset = this.runPreset();
    const runName = String(name || this.data.runName || '').trim().slice(0, 120) ||
      `${preset ? preset.name : 'Run'} ${new Date().toLocaleString()}`;
    this.data.runs.push({
      id: uid('run'),
      name: runName,
      presetId: preset ? preset.id : null,
      presetName: preset ? preset.name : '',
      elapsedMs: elapsed,
      savedAt: new Date().toISOString()
    });
    if (this.data.runs.length > MAX_RUNS) this.data.runs = this.data.runs.slice(-MAX_RUNS);
    this.data.status = 'idle';
    this.data.accumulatedMs = 0;
    this.data.startedAt = null;
    this.data.runName = '';
    this.data.runPresetId = null;
    this.lastTickSecond = -1;
    this.write();
    const state = this.state();
    this.emit('change', state);
    return { ok: true, state, run: state.runs[state.runs.length - 1] };
  }

  addPreset(name) {
    const value = String(name || '').trim().slice(0, 80);
    if (!value) return { ok: false, reason: 'empty', state: this.state() };
    if (this.data.presets.some((preset) => preset.name.toLowerCase() === value.toLowerCase())) {
      return { ok: false, reason: 'duplicate', state: this.state() };
    }
    const preset = { id: uid('preset'), name: value, createdAt: new Date().toISOString(), analytics: false, locked: false };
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
    if (this.data.runPresetId === id) this.data.runPresetId = this.data.presets[0].id;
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
      case 'timer':
        return { ok: true, state: this.setTimer(payload.value) };
      case 'map-timer':
        return { ok: true, state: this.setMapTimer(payload.value) };
      case 'map-timer-autostart':
        return { ok: true, state: this.setMapTimerAutoStart(payload.value) };
      case 'tasks-click-through':
        return { ok: true, state: this.setTasksClickThrough(payload.value) };
      case 'start':
        return { ok: true, state: this.start() };
      case 'start-new':
        return { ok: true, state: this.startNew(payload) };
      case 'pause':
        return { ok: true, state: this.pause() };
      case 'resume':
        return { ok: true, state: this.resume() };
      case 'stop':
        return { ok: true, state: this.stop() };
      case 'save':
        return this.saveRun(payload.name);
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
    if (this.data.status === 'running') {
      this.data.accumulatedMs = this.elapsedMs();
      this.data.startedAt = null;
      this.data.status = 'paused';
    }
    this.write();
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
  }
}

module.exports = new MiniStore();
