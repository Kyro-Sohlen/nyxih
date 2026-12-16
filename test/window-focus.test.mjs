import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  NON_ACTIVATING_KINDS,
  ACTIVATING_KINDS,
  WINDOW_FOCUS_POLICY,
  FOCUSABLE_CONTROL_SELECTOR,
  focusPolicyFor,
  isNonActivatingKind,
  createWindowFocusController
} = require('../src/main/window-focus.js');

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let nextWindowId = 1;

/** Minimal BrowserWindow stand-in: focusable/focused/visible + event emitter. */
class FakeWindow {
  constructor(kind = '') {
    this.id = nextWindowId++;
    this.kind = kind;
    this._focusable = true;
    this._focused = false;
    this._visible = false;
    this._destroyed = false;
    this.listeners = new Map();
    this.calls = [];
  }

  on(event, handler) {
    const list = this.listeners.get(event) || [];
    list.push(handler);
    this.listeners.set(event, list);
    return this;
  }

  emit(event, ...args) {
    for (const handler of this.listeners.get(event) || []) handler(...args);
  }

  isDestroyed() {
    return this._destroyed;
  }

  isVisible() {
    return this._visible;
  }

  isFocused() {
    return this._focused;
  }

  isFocusable() {
    return this._focusable;
  }

  setFocusable(value) {
    this.calls.push(['setFocusable', Boolean(value)]);
    this._focusable = Boolean(value);
    // Losing focusability on Windows also gives up foreground focus.
    if (!this._focusable && this._focused) this._focused = false;
  }

  focus() {
    this.calls.push(['focus']);
    this._focused = true;
  }

  showInactive() {
    this.calls.push(['showInactive']);
    this._visible = true;
  }

  show() {
    this.calls.push(['show']);
    this._visible = true;
    this._focused = true;
  }

  hide() {
    this.calls.push(['hide']);
    const wasFocused = this._focused;
    this._visible = false;
    // Electron emits hide while the window may still be focused, then blur.
    this.emit('hide');
    this._focused = false;
    if (wasFocused) this.emit('blur');
  }

  blur() {
    this.calls.push(['blur']);
    this._focused = false;
    this.emit('blur');
  }

  close() {
    this.calls.push(['close']);
    this._destroyed = true;
    this.emit('closed');
  }
}

function createFocusHarness({ gameRunning = true } = {}) {
  let running = gameRunning;
  const focusReturns = [];
  const logs = [];
  const webContentsMap = new Map();
  const controller = createWindowFocusController({
    getWindowFromWebContents: (wc) => webContentsMap.get(wc) || null,
    getGameRunning: () => running,
    returnFocusToGame: async () => {
      focusReturns.push(Date.now());
    },
    log: (entry) => logs.push(entry)
  });
  function open(kind, { visible = true } = {}) {
    const win = new FakeWindow(kind);
    win._visible = visible;
    const wc = { id: win.id, send() {} };
    webContentsMap.set(wc, win);
    controller.attach(win, kind);
    return { win, wc, event: { sender: wc } };
  }
  return {
    controller,
    open,
    focusReturns,
    logs,
    setRunning: (value) => {
      running = Boolean(value);
    }
  };
}

const focusableWrites = (win) =>
  win.calls.filter(([name, value]) => name === 'setFocusable' && value === true).length;
const nonFocusableWrites = (win) =>
  win.calls.filter(([name, value]) => name === 'setFocusable' && value === false).length;
const focusCalls = (win) => win.calls.filter(([name]) => name === 'focus').length;

/* ======================= policy table ======================= */

test('focus policy: passive panels vs typing-first editors', () => {
  for (const kind of [
    'companion',
    'services',
    'incomingRequest',
    'price',
    'market',
    'compare',
    'marketFavorites',
    'regexPalette',
    'tasks',
    'timer'
  ]) {
    assert.ok(NON_ACTIVATING_KINDS.includes(kind), `${kind} is non-activating`);
    const policy = focusPolicyFor(kind);
    assert.equal(policy.policy, 'non-activating');
    assert.equal(policy.nonActivating, true);
    assert.equal(policy.focusable, false);
    assert.equal(isNonActivatingKind(kind), true);
  }
  // Already non-activating before this change.
  assert.equal(focusPolicyFor('icon').nonActivating, true);
  assert.equal(focusPolicyFor('livePopup').nonActivating, true);
  for (const kind of ['search', 'note', 'regexBuilder', 'tradeLogin']) {
    assert.ok(ACTIVATING_KINDS.includes(kind), `${kind} stays activating`);
    const policy = focusPolicyFor(kind);
    assert.equal(policy.policy, 'activating');
    assert.equal(policy.nonActivating, false);
    assert.equal(policy.focusable, true);
  }
  // Unknown/new windows keep the historical activating behaviour.
  assert.equal(focusPolicyFor('mystery').policy, 'activating');
  assert.equal(focusPolicyFor('').policy, 'activating');
  assert.equal(Object.keys(WINDOW_FOCUS_POLICY).length, NON_ACTIVATING_KINDS.length + ACTIVATING_KINDS.length);
  // Text-like selector covers inputs/textareas/selects/contenteditable/keyboard targets.
  for (const token of ['textarea', 'select', '[contenteditable]', '[data-nyxih-keyboard]', 'input:not([type="button"])']) {
    assert.ok(FOCUSABLE_CONTROL_SELECTOR.includes(token), `selector includes ${token}`);
  }
  assert.ok(FOCUSABLE_CONTROL_SELECTOR.includes('not([type="checkbox"])'));
  assert.ok(FOCUSABLE_CONTROL_SELECTOR.includes('not([type="radio"])'));
});

/* ======================= controller: attach / arm / activate ======================= */

test('attach: passive windows start non-focusable, activating windows keep focus; nothing is shown or focused', () => {
  const h = createFocusHarness();
  const companion = h.open('companion');
  assert.equal(companion.win.isFocusable(), false);
  assert.equal(companion.win.isFocused(), false);
  assert.equal(companion.win.isVisible(), true);
  assert.deepEqual(
    companion.win.calls,
    [['setFocusable', false]],
    'attach only applies focusable:false; no show/focus/move/z-order calls'
  );
  const search = h.open('search');
  assert.equal(search.win.isFocusable(), true);
  assert.equal(search.win.isFocused(), false);
  assert.equal(focusCalls(search.win), 0, 'attaching never focuses even activating windows');
  assert.equal(h.controller.count(), 2);

  const policies = Object.fromEntries(h.controller.debugState().windows.map((entry) => [entry.kind, entry]));
  assert.equal(policies.companion.policy, 'non-activating');
  assert.equal(policies.companion.focusable, false);
  assert.equal(policies.search.policy, 'activating');
  assert.equal(policies.search.focusable, true);
});

test('arm makes a passive window focusable without activating it, idempotently', () => {
  const h = createFocusHarness();
  const { win, event } = h.open('services');
  win.calls.length = 0;

  const armed = h.controller.arm(event);
  assert.equal(armed.ok, true);
  assert.equal(armed.armed, true);
  assert.equal(armed.focusable, true);
  assert.equal(win.isFocusable(), true);
  assert.equal(win.isFocused(), false, 'arming must not activate the window');
  assert.equal(focusCalls(win), 0, 'arming never calls win.focus()');
  assert.deepEqual(win.calls, [['setFocusable', true]]);

  // Re-arming the same window is a no-op (no per-hover native churn).
  h.controller.arm(event);
  h.controller.arm(event);
  assert.equal(focusableWrites(win), 1);
  assert.deepEqual(win.calls, [['setFocusable', true]]);
  assert.equal(win.isFocused(), false);
});

test('arm/activate are refused for activating, hidden or destroyed windows', () => {
  const h = createFocusHarness();
  const activating = h.open('note');
  activating.win.calls.length = 0;
  assert.deepEqual(h.controller.arm(activating.event), { ok: false, reason: 'activating' });
  assert.deepEqual(h.controller.activate(activating.event), { ok: false, reason: 'activating' });
  assert.equal(activating.win.isFocusable(), true, 'activating windows are never toggled by the shim');
  assert.deepEqual(activating.win.calls, []);

  const hidden = h.open('price', { visible: false });
  hidden.win.calls.length = 0;
  assert.deepEqual(h.controller.arm(hidden.event), { ok: false, reason: 'hidden' });
  assert.deepEqual(h.controller.activate(hidden.event), { ok: false, reason: 'hidden' });
  assert.equal(hidden.win.isFocusable(), false);
  assert.deepEqual(hidden.win.calls, [], 'a hidden window is never made focusable');

  const gone = h.open('timer');
  gone.win.close();
  assert.deepEqual(h.controller.arm(gone.event), { ok: false, reason: 'unknown_window' });
  assert.deepEqual(h.controller.activate(gone.event), { ok: false, reason: 'unknown_window' });
  assert.equal(h.controller.arm({ sender: { id: 9999 } }).reason, 'unknown_window');
});

test('activate focuses an armed/clicked window and marks keyboard activity', () => {
  const h = createFocusHarness();
  const { win, event } = h.open('companion');
  win.calls.length = 0;

  const result = h.controller.activate(event);
  assert.equal(result.ok, true);
  assert.equal(result.kind, 'companion');
  assert.equal(result.focusable, true);
  assert.equal(result.focused, true);
  assert.equal(win.isFocusable(), true);
  assert.equal(win.isFocused(), true);
  assert.equal(focusCalls(win), 1);
  const entry = h.controller.debugState('companion');
  assert.equal(entry.armed, true);
  assert.equal(entry.keyboardActive, true);
  assert.equal(entry.focused, true);
  assert.equal(entry.focusable, true);
  // Activating a second time while focused does not change focusable again.
  h.controller.activate(event);
  assert.equal(focusableWrites(win), 1);
});

/* ======================= controller: release / return focus ======================= */

test('release: unfocusable again; returns focus to the game only if the window still owns focus and the game is running', async () => {
  const h = createFocusHarness({ gameRunning: true });
  const { win, event } = h.open('services');
  h.controller.activate(event);
  assert.equal(win.isFocused(), true);

  const released = await h.controller.release(event);
  assert.equal(released.ok, true);
  assert.equal(released.returnedFocus, true);
  assert.equal(win.isFocusable(), false);
  assert.equal(win.isFocused(), false);
  assert.equal(h.focusReturns.length, 1, 'focus was handed back to the game once');
  const entry = h.controller.debugState('services');
  assert.equal(entry.armed, false);
  assert.equal(entry.keyboardActive, false);
  assert.equal(entry.focusable, false);

  // A second release does nothing and never re-focuses the game.
  const again = await h.controller.release(event);
  assert.equal(again.returnedFocus, false);
  assert.equal(h.focusReturns.length, 1);

  // Release when the window was only armed (never focused) -> no focus change.
  const armed = h.open('price');
  h.controller.arm(armed.event);
  const releasedArmed = await h.controller.release(armed.event);
  assert.equal(releasedArmed.returnedFocus, false);
  assert.equal(armed.win.isFocusable(), false);
  assert.equal(h.focusReturns.length, 1);

  // Focus left the window already (blur) -> never steal focus from where the user went.
  const blurred = h.open('timer');
  h.controller.activate(blurred.event);
  blurred.win.blur();
  assert.equal(blurred.win.isFocusable(), false);
  const releasedBlurred = await h.controller.release(blurred.event);
  assert.equal(releasedBlurred.returnedFocus, false);
  assert.equal(h.focusReturns.length, 1);

  // Game not running -> release leaves focus where it is.
  const noGame = createFocusHarness({ gameRunning: false });
  const market = noGame.open('market');
  noGame.controller.activate(market.event);
  const releasedNoGame = await noGame.controller.release(market.event);
  assert.equal(releasedNoGame.returnedFocus, false);
  assert.equal(market.win.isFocusable(), false);
  assert.equal(noGame.focusReturns.length, 0);
});

test('release reconciles native focusability if it changed outside the controller', async () => {
  const h = createFocusHarness({ gameRunning: true });
  const { win, event } = h.open('compare');
  // Something (a platform quirk/factory/manual call) made the passive window
  // focusable and focused without going through arm/activate.
  win.setFocusable(true);
  win.focus();
  assert.equal(win.isFocusable(), true);
  assert.equal(win.isFocused(), true);
  const released = await h.controller.release(event);
  assert.equal(released.returnedFocus, true, 'release still sees the native focused state');
  assert.equal(win.isFocusable(), false, 'release restores non-focusable from the live native state');
  assert.equal(h.focusReturns.length, 1);
});

test('blur/hide/close reset the window: blur never returns focus, hide returns it only when focused', async () => {
  const h = createFocusHarness({ gameRunning: true });

  // blur while merely armed: reset, no focus return.
  const armed = h.open('companion');
  h.controller.arm(armed.event);
  assert.equal(armed.win.isFocusable(), true);
  armed.win.blur();
  assert.equal(armed.win.isFocusable(), false);
  assert.equal(h.controller.debugState('companion').armed, false);
  assert.equal(h.focusReturns.length, 0);

  // blur while focused (user alt-tabbed/clicked the game): reset, no focus pull.
  const focused = h.open('services');
  h.controller.activate(focused.event);
  focused.win.blur();
  assert.equal(focused.win.isFocusable(), false);
  assert.equal(h.controller.debugState('services').keyboardActive, false);
  assert.equal(h.focusReturns.length, 0);

  // hide while focused -> focus returns to the game; hide while only armed -> not.
  const focusedHide = h.open('tasks');
  h.controller.activate(focusedHide.event);
  focusedHide.win.hide();
  assert.equal(focusedHide.win.isFocusable(), false);
  assert.equal(focusedHide.win.isVisible(), false);
  assert.equal(h.focusReturns.length, 1);
  assert.equal(h.controller.debugState('tasks').keyboardActive, false);

  const armedHide = h.open('timer');
  h.controller.arm(armedHide.event);
  armedHide.win.hide();
  assert.equal(armedHide.win.isFocusable(), false);
  assert.equal(h.focusReturns.length, 1);

  // close removes the state; an activating window is unaffected by blur/hide.
  const note = h.open('note');
  note.win.blur();
  assert.equal(note.win.isFocusable(), true);
  note.win.close();
  assert.equal(h.controller.debugState('note'), null);
  const closing = h.open('compare');
  h.controller.arm(closing.event);
  closing.win.close();
  assert.equal(h.controller.debugState('compare'), null);
  assert.equal(h.controller.count(), 4, 'only the remaining windows are tracked');
});

test('policy lookup and debug snapshot expose the contracted fields', () => {
  const h = createFocusHarness();
  const companion = h.open('companion');
  const services = h.open('services');
  h.controller.arm(services.event);

  const policy = h.controller.policyFor(companion.event);
  assert.deepEqual(policy, {
    ok: true,
    kind: 'companion',
    policy: 'non-activating',
    nonActivating: true,
    focusable: false
  });
  const activating = h.open('search');
  assert.deepEqual(h.controller.policyFor(activating.event), {
    ok: true,
    kind: 'search',
    policy: 'activating',
    nonActivating: false,
    focusable: true
  });
  assert.deepEqual(h.controller.policyFor({ sender: { unknown: true } }), {
    ok: false,
    nonActivating: false,
    kind: null,
    policy: null,
    focusable: false
  });

  const snapshot = h.controller.debugState();
  assert.equal(typeof snapshot.policy, 'object');
  assert.equal(snapshot.policy.companion.policy, 'non-activating');
  assert.equal(snapshot.policy.search.policy, 'activating');
  assert.equal(snapshot.windows.length, 3);
  for (const entry of snapshot.windows) {
    for (const key of ['kind', 'policy', 'nonActivating', 'focusable', 'armed', 'keyboardActive', 'focused', 'visible', 'destroyed']) {
      assert.ok(key in entry, `debug entry has ${key}`);
    }
  }
  const servicesEntry = snapshot.windows.find((entry) => entry.kind === 'services');
  assert.equal(servicesEntry.focusable, true);
  assert.equal(servicesEntry.armed, true);
  assert.equal(snapshot.windows.find((entry) => entry.kind === 'companion').focusable, false);
  assert.equal(h.controller.debugState('services').kind, 'services');
  assert.equal(h.controller.debugState('nope'), null);
});

test('controller only touches focusable/focus: no show/hide, z-order or per-mousemove native churn', async () => {
  const h = createFocusHarness();
  const { win, event } = h.open('companion');
  win.calls.length = 0;
  h.controller.arm(event);
  h.controller.activate(event);
  await h.controller.release(event);
  h.controller.arm(event);
  h.controller.arm(event);
  await h.controller.release(event);
  const allowed = new Set(['setFocusable', 'focus']);
  for (const [name] of win.calls) {
    assert.ok(allowed.has(name), `controller must not call ${name}`);
  }
  assert.equal(focusCalls(win), 1, 'focus is only requested by activate');
  // The module itself must not reference z-order/show APIs.
  const source = read('src/main/window-focus.js')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  for (const forbidden of ['setAlwaysOnTop', 'moveTop', 'showInactive', '.show(', 'setBounds', 'setPosition', 'mousemove']) {
    assert.equal(source.includes(forbidden), false, `window-focus.js must not use ${forbidden}`);
  }
});

/* ======================= preload focus shim (VM) ======================= */

/** Load preload.js in a VM with DOM/IPC stubs and return event helpers. */
function loadPreload({ nonActivating = true, policyNonActivating = nonActivating } = {}) {
  const docListeners = new Map();
  const winListeners = new Map();
  const sends = [];
  const invokes = [];
  let exposed = null;

  const doc = {
    addEventListener(type, fn, capture) {
      const list = docListeners.get(type) || [];
      list.push({ fn, capture });
      docListeners.set(type, list);
    },
    activeElement: null,
    documentElement: { dataset: {} },
    body: { classList: { toggle() {} } },
    readyState: 'complete'
  };
  const win = {
    addEventListener(type, fn) {
      const list = winListeners.get(type) || [];
      list.push(fn);
      winListeners.set(type, list);
    },
    removeEventListener() {}
  };
  const ipcRenderer = {
    invoke(channel, ...args) {
      invokes.push({ channel, args });
      if (channel === 'nyxih:window:focus-policy') {
        return Promise.resolve({
          ok: true,
          kind: nonActivating ? 'companion' : 'search',
          policy: policyNonActivating ? 'non-activating' : 'activating',
          nonActivating: policyNonActivating,
          focusable: !policyNonActivating
        });
      }
      if (channel === 'nyxih:window:activate-input') return Promise.resolve({ ok: true, focused: true });
      if (channel === 'nyxih:get-state') return Promise.resolve({ settings: { ui: { theme: 'blue' } } });
      return Promise.resolve({ ok: true });
    },
    send(channel, ...args) {
      sends.push({ channel, args });
    },
    on() {},
    removeListener() {}
  };
  const contextBridge = {
    exposeInMainWorld(name, api) {
      assert.equal(name, 'nyxih');
      exposed = api;
    }
  };
  const sandbox = {
    require(name) {
      if (name === 'electron') return { contextBridge, ipcRenderer };
      throw new Error(`unexpected preload require: ${name}`);
    },
    process: {
      argv: nonActivating ? ['electron', '.', '--smoke', '--nyxih-non-activating'] : ['electron', '.'],
      platform: 'win32'
    },
    document: doc,
    window: win,
    console,
    setTimeout,
    clearTimeout,
    Promise,
    Date
  };
  vm.createContext(sandbox);
  vm.runInContext(read('src/preload/preload.js'), sandbox, { filename: 'preload.js' });

  function fireDoc(type, event) {
    for (const { fn } of docListeners.get(type) || []) fn(event);
  }
  function fireWindow(type, event) {
    for (const fn of winListeners.get(type) || []) fn(event);
  }
  function control(kind = 'text') {
    const isControl = ['text', 'textarea', 'select', 'contenteditable', 'keyboard'].includes(kind);
    const el = {
      kind,
      nodeType: 1,
      focus() {
        doc.activeElement = el;
      },
      matches(selector) {
        return kind === 'select' && selector === 'select';
      },
      closest(selector) {
        // Mirrors the preload selector for text-like controls only.
        return isControl && selector.includes('input:not([type="button"])') ? el : null;
      }
    };
    return el;
  }
  return {
    exposed,
    doc,
    docListeners,
    winListeners,
    sends,
    invokes,
    fireDoc,
    fireWindow,
    control,
    sent: (channel) => sends.filter((entry) => entry.channel === channel),
    invoked: (channel) => invokes.filter((entry) => entry.channel === channel)
  };
}

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await sleep(0);
};

test('preload: pointerover/pointerdown arm text controls only (trusted, no checkbox/radio/button)', async () => {
  const p = loadPreload({ nonActivating: true });
  await flush();
  const text = p.control('text');
  const checkbox = p.control('checkbox');
  const button = p.control('button');
  const keyboard = p.control('keyboard');
  const select = p.control('select');

  p.fireDoc('pointerover', { isTrusted: false, target: text });
  assert.equal(p.sent('nyxih:window:arm-input').length, 0, 'untrusted events are ignored');

  p.fireDoc('pointerover', { isTrusted: true, target: checkbox });
  p.fireDoc('pointerover', { isTrusted: true, target: button });
  assert.equal(p.sent('nyxih:window:arm-input').length, 0, 'buttons/checkboxes never arm focus');

  p.fireDoc('pointerover', { isTrusted: true, target: text });
  assert.equal(p.sent('nyxih:window:arm-input').length, 1);
  p.fireDoc('pointerover', { isTrusted: true, target: text });
  assert.equal(p.sent('nyxih:window:arm-input').length, 1, 'already armed: no duplicate IPC');
  // The shim never calls preventDefault/focus on the window itself.
  assert.equal(typeof p.exposed.armWindowInputFocus, 'function');
  assert.equal(typeof p.exposed.activateWindowInputFocus, 'function');
  assert.equal(typeof p.exposed.releaseWindowInputFocus, 'function');

  // Suppress the unused binding warning in strict-ish linters.
  assert.ok(keyboard && select);
});

test('preload: hovering then leaving a text control releases the arm; clicking a button stays non-activating', async () => {
  const p = loadPreload({ nonActivating: true });
  await flush();
  const text = p.control('text');
  const button = p.control('button');
  p.fireDoc('pointerover', { isTrusted: true, target: text });
  assert.equal(p.sent('nyxih:window:arm-input').length, 1);
  p.fireDoc('pointerout', { isTrusted: true, target: text, relatedTarget: button });
  assert.equal(p.sent('nyxih:window:release-input').length, 1);
  // Move from one text control to another: stay armed (no release churn).
  const text2 = p.control('textarea');
  p.fireDoc('pointerover', { isTrusted: true, target: text2 });
  p.fireDoc('pointerout', { isTrusted: true, target: text2, relatedTarget: p.control('select') });
  assert.equal(p.sent('nyxih:window:release-input').length, 1);
});

test('preload: click-driven focusin activates; programmatic autofocus never does; focusout releases', async () => {
  const p = loadPreload({ nonActivating: true });
  await flush();
  const input = p.control('text');

  // Programmatic focus on open: focusin with no trusted pointerdown and not armed.
  p.doc.activeElement = input;
  p.fireDoc('focusin', { isTrusted: true, target: input });
  await flush();
  assert.equal(p.invoked('nyxih:window:activate-input').length, 0, 'autofocus must not activate the window');
  assert.equal(p.sent('nyxih:window:arm-input').length, 0);

  // Real click: pointerdown then focusin -> activate.
  p.doc.activeElement = null;
  p.fireDoc('pointerdown', { isTrusted: true, target: input });
  await flush();
  assert.equal(
    p.invoked('nyxih:window:activate-input').length,
    1,
    'trusted pointerdown activates directly (DOM focusin can be deferred while inactive)'
  );
  p.doc.activeElement = input;
  p.fireDoc('focusin', { isTrusted: true, target: input });
  await flush();
  assert.equal(p.sent('nyxih:window:arm-input').length, 1);
  assert.equal(p.invoked('nyxih:window:activate-input').length, 1, 'focusin right after pointerdown does not double-activate');

  // Focus leaves to a button -> release after the focusout tick.
  const button = p.control('button');
  p.doc.activeElement = button;
  p.fireDoc('focusout', { isTrusted: true, target: input, relatedTarget: button });
  await sleep(20);
  assert.equal(p.sent('nyxih:window:release-input').length, 1);
});

test('preload: button-to-text flow activates when a text focusin follows a recent trusted pointerdown', async () => {
  const p = loadPreload({ nonActivating: true });
  await flush();
  const button = p.control('button');
  const input = p.control('text');
  // User clicks a button (e.g. Manual mode); the handler renders/focuses an input.
  p.fireDoc('pointerdown', { isTrusted: true, target: button });
  await flush();
  assert.equal(
    p.invoked('nyxih:window:activate-input').length,
    0,
    'clicking a plain button does not activate the window'
  );
  p.doc.activeElement = input;
  p.fireDoc('focusin', { isTrusted: true, target: input });
  await flush();
  assert.equal(p.invoked('nyxih:window:activate-input').length, 1);
  assert.equal(p.sent('nyxih:window:arm-input').length, 1);

  // A stale pointerdown (older than the window) does not activate on programmatic focus.
  const p2 = loadPreload({ nonActivating: true });
  await flush();
  p2.fireDoc('pointerdown', { isTrusted: true, target: button });
  await sleep(950);
  const input2 = p2.control('text');
  p2.doc.activeElement = input2;
  p2.fireDoc('focusin', { isTrusted: true, target: input2 });
  await flush();
  assert.equal(p2.invoked('nyxih:window:activate-input').length, 0, 'stale pointer focus is treated as autofocus');
});

test('preload: [data-nyxih-keyboard] targets activate for hotkey capture; select change and explicit release release', async () => {
  const p = loadPreload({ nonActivating: true });
  await flush();
  const rebind = p.control('keyboard');
  p.fireDoc('pointerdown', { isTrusted: true, target: rebind });
  p.doc.activeElement = rebind;
  p.fireDoc('focusin', { isTrusted: true, target: rebind });
  await flush();
  assert.equal(p.invoked('nyxih:window:activate-input').length, 1);
  assert.equal(p.sent('nyxih:window:arm-input').length, 1);

  // Capture end: the renderer calls releaseWindowInputFocus().
  p.exposed.releaseWindowInputFocus();
  assert.equal(p.sent('nyxih:window:release-input').length, 1);

  // Select: click activates, choosing a value releases shortly afterwards.
  const select = p.control('select');
  p.fireDoc('pointerdown', { isTrusted: true, target: select });
  p.doc.activeElement = select;
  p.fireDoc('focusin', { isTrusted: true, target: select });
  await flush();
  assert.equal(p.invoked('nyxih:window:activate-input').length, 2);
  p.fireDoc('change', { isTrusted: true, target: select });
  assert.equal(p.sent('nyxih:window:release-input').length, 1, 'release waits for the change to settle');
  await sleep(220);
  assert.equal(p.sent('nyxih:window:release-input').length, 2);

  // Explicit smoke hooks send regardless of the DOM event stream.
  p.exposed.armWindowInputFocus();
  await p.exposed.activateWindowInputFocus();
  assert.equal(p.sent('nyxih:window:arm-input').length >= 2, true);
  assert.equal(p.invoked('nyxih:window:activate-input').length, 3);
});

test('preload: activating windows never auto-arm or auto-activate', async () => {
  const p = loadPreload({ nonActivating: false, policyNonActivating: false });
  await flush();
  const input = p.control('text');
  p.fireDoc('pointerover', { isTrusted: true, target: input });
  p.fireDoc('pointerdown', { isTrusted: true, target: input });
  p.doc.activeElement = input;
  p.fireDoc('focusin', { isTrusted: true, target: input });
  await flush();
  assert.equal(p.sent('nyxih:window:arm-input').length, 0);
  assert.equal(p.sent('nyxih:window:release-input').length, 0);
  assert.equal(p.invoked('nyxih:window:activate-input').length, 0);
  assert.equal(p.exposed.isNonActivating ? p.exposed.isNonActivating() : false, false);
});

test('preload: policy lookup enables the shim when argv is unavailable (sandbox fallback)', async () => {
  const p = loadPreload({ nonActivating: false, policyNonActivating: true });
  await flush();
  const input = p.control('text');
  p.fireDoc('pointerover', { isTrusted: true, target: input });
  assert.equal(p.sent('nyxih:window:arm-input').length, 1, 'enabled from the focus-policy IPC lookup');
});

/* ======================= source wiring ======================= */

test('window.js gives every factory its focus kind and sets focusable from the policy', () => {
  const source = read('src/main/window.js');
  assert.match(source, /focusPolicyFor/);
  assert.match(source, /setWindowFocusRegistrar/);
  assert.match(source, /windowFocusRegistrar\(win, kind\)/);
  assert.match(source, /focusable: policy\.focusable/);
  assert.match(source, /additionalArguments/);
  assert.match(source, /--nyxih-non-activating/);
  const expected = [
    ['createCompanionWindow', 'companion'],
    ['createIconWindow', 'icon'],
    ['createTasksWindow', 'tasks'],
    ['createTimerWindow', 'timer'],
    ['createNoteWindow', 'note'],
    ['createPriceWindow', 'price'],
    ['createRegexPaletteWindow', 'regexPalette'],
    ['createSearchWindow', 'search'],
    ['createLivePopupWindow', 'livePopup'],
    ['createMarketWindow', 'market'],
    ['createServicesWindow', 'services'],
    ['createIncomingRequestWindow', 'incomingRequest'],
    ['createMarketFavoritesWindow', 'marketFavorites'],
    ['createRegexBuilderWindow', 'regexBuilder'],
    ['createCompareWindow', 'compare']
  ];
  for (const [fn, kind] of expected) {
    assert.match(source, new RegExp(`}, '${kind}'\\);`), `${fn} passes its kind (${kind})`);
  }
  // Passive factories no longer hard-code focusable:true.
  assert.equal(/focusable:\s*true/.test(source), false, 'no native factory is hard-coded focusable:true');
  assert.equal(focusPolicyFor('tasks').nonActivating, true);
  assert.equal(focusPolicyFor('timer').nonActivating, true);
  assert.equal(focusPolicyFor('incomingRequest').nonActivating, true);
  // revealWindow can never activate a non-activating panel programmatically.
  assert.match(source, /const canActivate = !win\.__nyxihNonActivating/);
  assert.match(source, /if \(focus && canActivate\) win\.show\(\)/);
});

test('main/preload/ipc wire the focus controller, hooks and debug state', () => {
  const main = read('src/main/main.js');
  const ipc = read('src/main/ipc.js');
  const preload = read('src/preload/preload.js');

  assert.match(main, /createWindowFocusController/);
  assert.match(main, /setWindowFocusRegistrar\(/);
  assert.match(main, /function windowFocusState\(/);
  assert.match(main, /windowFocusController\.attach\(tradeLoginWindow, 'tradeLogin'\)/);
  assert.match(main, /windowFocusPolicy: \(event\) => windowFocusController\.policyFor\(event\)/);
  assert.match(main, /windowFocusArm: \(event\) => windowFocusController\.arm\(event\)/);
  assert.match(main, /windowFocusActivate: \(event\) => windowFocusController\.activate\(event\)/);
  assert.match(main, /windowFocusRelease: \(event\) => windowFocusController\.release\(event\)/);
  // Companion is no longer focused programmatically (non-activating).
  assert.equal(/companionWindow\.focus\(\)/.test(main), false, 'main never calls companionWindow.focus()');

  for (const channel of ['nyxih:window:focus-policy', 'nyxih:window:arm-input', 'nyxih:window:activate-input', 'nyxih:window:release-input']) {
    assert.ok(ipc.includes(channel), `ipc handles ${channel}`);
  }
  for (const method of ['armWindowInputFocus', 'activateWindowInputFocus', 'releaseWindowInputFocus']) {
    assert.ok(preload.includes(`${method}:`), `preload exposes ${method}`);
  }
  assert.match(preload, /initWindowKeyboardFocus/);
  assert.match(preload, /--nyxih-non-activating/);
  assert.match(preload, /nyxih:window:focus-policy/);
  // No per-mousemove or game-input logic in the focus shim.
  assert.doesNotMatch(preload, /addEventListener\('mousemove'/);
  assert.doesNotMatch(preload, /sendChatCommand|sendCtrlV|executeJavaScript/);
  // The preload listener set is exactly the focus shim's events.
  for (const event of ['pointerover', 'pointerdown', 'pointerout', 'focusin', 'focusout', 'change']) {
    assert.match(preload, new RegExp(`document\\.addEventListener\\('${event}'`));
  }
  // The sandboxed preload cannot require local modules: its selector mirrors window-focus.js.
  for (const token of ['[data-nyxih-keyboard]', 'textarea', 'select', '[contenteditable]', 'input:not([type="button"])']) {
    assert.ok(preload.includes(token), `preload selector includes ${token}`);
    assert.ok(FOCUSABLE_CONTROL_SELECTOR.includes(token));
  }
});

test('preload shim stays sandbox-safe: only electron is required, no Node APIs', () => {
  const preload = read('src/preload/preload.js');
  assert.equal(/require\(['"]node:/.test(preload), false, 'preload cannot require node builtins (sandbox:true)');
  assert.equal(/require\(['"]\.\//.test(preload), false, 'preload cannot require local modules');
  const requires = [...preload.matchAll(/require\(['"]([^'"]+)['"]\)/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(requires)], ['electron']);
});
