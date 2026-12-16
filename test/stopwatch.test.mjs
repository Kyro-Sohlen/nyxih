import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const miniModule = require('../src/main/mini.js');
const { MiniStore } = miniModule;

function withStore(seed, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-stopwatch-'));
  if (seed !== undefined) {
    fs.writeFileSync(path.join(dir, 'mini.json'), JSON.stringify(seed), 'utf8');
  }
  const store = new MiniStore();
  store.init(dir);
  try {
    return run(store, dir);
  } finally {
    store.shutdown();
  }
}

const PRESETS = [
  { id: 'maps', name: 'Map runs', createdAt: null, analytics: false, locked: false },
  { id: 'leveling', name: 'Leveling', createdAt: null, analytics: true, locked: true }
];

test('Create adds an idle timer; Play/Pause/Stop autosave a run and reset the card', () => {
  withStore(undefined, (store) => {
    assert.deepEqual(store.state().timers, []);
    const created = store.command({ action: 'create-timer', name: 'T16 map run', presetId: 'maps' });
    assert.equal(created.ok, true);
    const id = created.timerId;
    let state = store.state();
    assert.equal(state.timers.length, 1);
    assert.equal(state.timers[0].name, 'T16 map run');
    assert.equal(state.timers[0].status, 'idle');
    assert.equal(state.timers[0].elapsedMs, 0);
    assert.equal(created.state.timerOn, false);

    store.command({ action: 'play', id });
    state = store.state();
    assert.equal(state.timers[0].status, 'running');

    // Simulate 65 seconds elapsed, then Pause.
    const timer = store.data.timers.find((entry) => entry.id === id);
    timer.accumulatedMs = 65000;
    timer.startedAt = Date.now();
    store.command({ action: 'pause', id });
    state = store.state();
    assert.equal(state.timers[0].status, 'paused');
    assert.ok(state.timers[0].elapsedMs >= 65000 && state.timers[0].elapsedMs < 66000);

    // Play resumes; Stop saves the run, resets the card to ready and keeps it.
    store.command({ action: 'play', id });
    const stopped = store.command({ action: 'stop', id });
    assert.equal(stopped.saved, true);
    assert.ok(stopped.run.elapsedMs >= 65000);
    state = store.state();
    assert.equal(state.timers.length, 1);
    assert.equal(state.timers[0].status, 'idle');
    assert.equal(state.timers[0].elapsedMs, 0);
    assert.equal(state.runs.length, 1);
    assert.equal(state.runs[0].name, 'T16 map run');
    assert.equal(state.runs[0].presetName, 'Map runs');

    // Stop at 0 does not create an empty saved run.
    const emptyStop = store.command({ action: 'stop', id });
    assert.equal(emptyStop.saved, false);
    assert.equal(store.state().runs.length, 1);
  });
});

test('only one timer can be shown in the overlay panel, and removing it saves elapsed time', () => {
  withStore(undefined, (store) => {
    const first = store.command({ action: 'create-timer', name: 'Map', presetId: 'maps' }).timerId;
    const second = store.command({ action: 'create-timer', name: 'Boss', presetId: 'maps' }).timerId;
    assert.equal(store.state().timers[0].id, second, 'newest timer appears first');
    store.command({ action: 'show-panel', id: first, value: true });
    let state = store.state();
    assert.equal(state.timerOn, true);
    assert.equal(state.panelTimerId, first);
    assert.equal(state.timers.find((t) => t.id === first).showInPanel, true);
    assert.equal(state.timers.find((t) => t.id === second).showInPanel, false);

    store.command({ action: 'show-panel', id: second, value: true });
    state = store.state();
    assert.equal(state.panelTimerId, second);
    assert.equal(state.timers.find((t) => t.id === first).showInPanel, false);
    assert.equal(state.timers.find((t) => t.id === second).showInPanel, true);

    // Put time on the shown timer, then remove it: the run is saved first.
    const timer = store.data.timers.find((t) => t.id === second);
    timer.status = 'paused';
    timer.accumulatedMs = 45000;
    const removed = store.command({ action: 'remove-timer', id: second });
    assert.equal(removed.saved, true);
    assert.equal(removed.run.elapsedMs, 45000);
    state = store.state();
    assert.equal(state.timers.length, 1);
    assert.equal(state.panelTimerId, null);
    assert.equal(state.timerOn, false);
    assert.equal(state.runs.length, 1);

    // hide-panel is what the timer window's × does.
    store.command({ action: 'show-panel', id: first, value: true });
    store.command({ action: 'hide-panel' });
    assert.equal(store.state().timerOn, false);
  });
});

test('saved runs are unlimited and legacy v1 state migrates to one timer card', () => {
  const runs = Array.from({ length: 650 }, (_, index) => ({
    id: `run-${index}`,
    name: `Run ${index}`,
    presetId: 'maps',
    presetName: 'Map runs',
    elapsedMs: 1000 + index,
    savedAt: new Date(2026, 0, 1, 0, 0, index % 60).toISOString()
  }));
  const seed = {
    version: 1,
    guideOn: false,
    timerOn: true,
    tasksClickThrough: false,
    status: 'paused',
    accumulatedMs: 12345,
    startedAt: null,
    runName: 'Legacy run',
    runPresetId: 'maps',
    activePresetId: 'maps',
    presets: PRESETS,
    runs
  };
  withStore(seed, (store, dir) => {
    let state = store.state();
    assert.equal(state.runs.length, 650, 'old 500/100 caps must not truncate saved runs');
    assert.equal(state.timers.length, 1);
    const migrated = state.timers[0];
    assert.equal(migrated.name, 'Legacy run');
    assert.equal(migrated.elapsedMs, 12345);
    assert.equal(migrated.showInPanel, true);
    assert.equal(state.timerOn, true);
    assert.equal(state.guideOn, false);

    // Stopping adds one more run; still no cap.
    const stopped = store.command({ action: 'stop', id: migrated.id });
    assert.equal(stopped.saved, true);
    assert.equal(store.state().runs.length, 651);

    const disk = JSON.parse(fs.readFileSync(path.join(dir, 'mini.json'), 'utf8'));
    assert.equal(disk.version, 2);
    assert.ok(Array.isArray(disk.timers));
    assert.equal(disk.mapTimerAutoStart, undefined);
  });
});

test('running timers come back paused after a restart instead of counting offline time', () => {
  const seed = {
    version: 2,
    guideOn: true,
    tasksClickThrough: false,
    activePresetId: 'maps',
    panelTimerId: 't1',
    presets: PRESETS,
    timers: [
      {
        id: 't1',
        name: 'Map',
        presetId: 'maps',
        presetName: 'Map runs',
        accumulatedMs: 5000,
        startedAt: Date.now() - 3600000,
        status: 'running',
        showInPanel: true,
        createdAt: new Date().toISOString()
      }
    ],
    runs: []
  };
  withStore(seed, (store) => {
    const state = store.state();
    assert.equal(state.timers[0].status, 'paused');
    assert.equal(state.timers[0].elapsedMs, 5000);
    assert.equal(state.timerOn, true);
  });
});

test('deleting a category reassigns timers and renaming updates them', () => {
  withStore(undefined, (store) => {
    const created = store.command({ action: 'create-timer', name: 'Run', presetId: 'maps' });
    assert.equal(created.ok, true);
    const custom = store.command({ action: 'add-preset', name: 'Bossing' });
    assert.equal(custom.ok, true);
    const id = store.command({ action: 'create-timer', name: 'Boss run', presetId: custom.preset.id }).timerId;
    store.command({ action: 'rename-preset', id: custom.preset.id, name: 'Boss fights' });
    assert.equal(store.state().timers.find((t) => t.id === id).presetName, 'Boss fights');
    store.command({ action: 'delete-preset', id: custom.preset.id });
    assert.equal(store.state().timers.find((t) => t.id === id).presetId, 'maps');
  });
});

test('instant-timer creates, starts and shows a timer in the active/default category', () => {
  withStore(undefined, (store) => {
    const first = store.command({ action: 'instant-timer' });
    assert.equal(first.ok, true);
    const state = store.state();
    assert.equal(state.timers.length, 1);
    assert.equal(state.panelTimerId, first.timerId);
    assert.equal(state.timers[0].id, first.timerId);
    assert.equal(state.timers[0].status, 'running');
    assert.equal(state.timers[0].showInPanel, true);
    assert.equal(state.timers[0].presetId, 'maps');
    assert.equal(state.timerOn, true);
    assert.match(state.timers[0].name, /Map runs/);

    // Switch the current category; the next instant timer uses it and replaces
    // the panel choice (only one timer may be shown in the panel).
    store.command({ action: 'select-preset', id: 'leveling' });
    const second = store.command({ action: 'instant-timer' });
    const after = second.state;
    assert.equal(after.activePresetId, 'leveling');
    assert.equal(after.timers[0].id, second.timerId);
    assert.equal(after.timers[0].presetId, 'leveling');
    assert.equal(after.timers[0].status, 'running');
    assert.equal(after.timers[0].showInPanel, true);
    assert.equal(after.panelTimerId, second.timerId);
    assert.equal(after.timers.filter((timer) => timer.showInPanel).length, 1);
    assert.equal(after.timers.find((timer) => timer.id === first.timerId).showInPanel, false);
    // The earlier running timer is not paused or stopped by starting a new one.
    assert.equal(after.timers.find((timer) => timer.id === first.timerId).status, 'running');
  });
});

test('snapshot/restore leaves existing running and paused timers exactly as they were', () => {
  withStore(undefined, (store) => {
    const running = store.command({ action: 'create-timer', name: 'Running', presetId: 'maps' });
    store.command({ action: 'play', id: running.timerId });
    const paused = store.command({ action: 'create-timer', name: 'Paused', presetId: 'maps' });
    store.command({ action: 'play', id: paused.timerId });
    store.command({ action: 'pause', id: paused.timerId });
    store.command({ action: 'show-panel', id: paused.timerId, value: true });
    const snapshot = store.snapshot();
    const before = store.state();

    // Simulate smoke hotkey checks mutating the store.
    store.command({ action: 'instant-timer' });
    store.command({ action: 'pause', id: before.timers[0].id });
    store.restore(snapshot);
    const after = store.state();
    assert.equal(after.timers.find((timer) => timer.id === running.timerId).status, 'running');
    assert.equal(after.timers.find((timer) => timer.id === paused.timerId).status, 'paused');
    assert.equal(after.timers.find((timer) => timer.id === paused.timerId).showInPanel, true);
    assert.equal(after.timers.find((timer) => timer.id === running.timerId).showInPanel, false);
    assert.equal(after.panelTimerId, paused.timerId);
    assert.equal(after.timers.length, before.timers.length);
  });
});
