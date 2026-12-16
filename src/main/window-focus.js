'use strict';

/**
 * Window focus policy — "non-activating" Nyxih panels.
 *
 * Why: clicking a normal Nyxih window activates it, which makes Windows drop
 * Path of Exile out of its foreground/fullscreen state (the game drops to
 * ~30 fps and mutes). Most Nyxih panels are read/click surfaces (Companion,
 * Services, Incoming popup, Price, Market, Compare, Favourites, Regex palette,
 * Helper/Tasks, Timer): they should never take the foreground just because a
 * button was clicked.
 *
 * Policy:
 *   - "non-activating" windows are created with `focusable: false` and accept
 *     mouse clicks/buttons/drags without activating. They become `focusable`
 *     only on demand:
 *       * the preload arms them when the pointer is over/clicking a text-like
 *         control (input/textarea/select/contenteditable/[data-nyxih-keyboard]);
 *       * a `focusin` on such a control that follows a trusted pointerdown
 *         asks main to activate the window (`setFocusable(true)` + focus) so
 *         the user can type naturally.
 *       * when focus leaves the controls (focusout / select change / hide /
 *         blur / close / explicit release) the window becomes non-focusable
 *         again; if it was still focused and the game is running, focus is
 *         handed back to the game.
 *   - "activating" windows are the typing-first editors (Trade Search, Note,
 *     Regex Builder, Trade Login). They stay focusable and behave like normal
 *     windows; the preload focus shim is disabled for them.
 *
 * Nothing here touches z-order: windows stay game-owned (showInactive +
 * ownership), with no alwaysOnTop/moveTop churn and no per-mousemove native
 * calls. State changes happen only on arm / activate / release / reset.
 *
 * This module is Electron-free so the policy and controller are unit-testable
 * with fake windows; window.js and main.js supply the BrowserWindow instances.
 */

const NON_ACTIVATING_KINDS = Object.freeze([
  'companion',
  'services',
  'incomingRequest',
  'price',
  'market',
  'compare',
  'marketFavorites',
  'regexPalette',
  'tasks',
  'timer',
  'icon',
  'livePopup'
]);

const ACTIVATING_KINDS = Object.freeze(['search', 'note', 'regexBuilder', 'tradeLogin']);

const WINDOW_FOCUS_POLICY = Object.freeze(
  Object.fromEntries([
    ...NON_ACTIVATING_KINDS.map((kind) => [
      kind,
      Object.freeze({ kind, policy: 'non-activating', nonActivating: true, focusable: false })
    ]),
    ...ACTIVATING_KINDS.map((kind) => [
      kind,
      Object.freeze({ kind, policy: 'activating', nonActivating: false, focusable: true })
    ])
  ])
);

/**
 * Text-like controls that need real keyboard focus. Mirrors the selector used
 * by the preload shim (the preload is sandboxed and cannot require this module).
 */
const FOCUSABLE_CONTROL_SELECTOR = [
  'input:not([type="button"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="submit"]):not([type="reset"]):not([type="color"]):not([type="hidden"]):not([type="image"])',
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable="false"])',
  '[data-nyxih-keyboard]'
].join(', ');

/** How long after a trusted pointerdown a focusin still counts as click-driven. */
const RECENT_POINTER_MS = 900;

const DEFAULT_KIND = 'unknown';

function focusPolicyFor(kind) {
  const entry = WINDOW_FOCUS_POLICY[kind];
  if (entry) return entry;
  // Unknown/new windows keep the historical activating behaviour unless they are
  // explicitly added to the non-activating list.
  return Object.freeze({ kind: kind || DEFAULT_KIND, policy: 'activating', nonActivating: false, focusable: true });
}

function isNonActivatingKind(kind) {
  return focusPolicyFor(kind).nonActivating;
}

function createWindowFocusController({
  getWindowFromWebContents = () => null,
  getGameRunning = () => false,
  returnFocusToGame = null,
  log = () => {},
  now = () => Date.now()
} = {}) {
  /** @type {Map<object, object>} window object -> runtime state */
  const states = new Map();
  let lastEvent = null;

  function safeLog(entry) {
    try {
      log({ ...entry, at: now() });
    } catch {
      /* diagnostics must never affect focus handling */
    }
  }

  function alive(win) {
    if (!win || typeof win !== 'object') return false;
    try {
      return typeof win.isDestroyed === 'function' ? !win.isDestroyed() : true;
    } catch {
      return false;
    }
  }

  function windowFrom(input) {
    if (!input || typeof input !== 'object') return null;
    // ipcMain event object → sender webContents → owning BrowserWindow.
    if (input.sender && typeof getWindowFromWebContents === 'function') {
      try {
        return getWindowFromWebContents(input.sender) || null;
      } catch {
        return null;
      }
    }
    if (typeof input.setFocusable === 'function' || typeof input.isFocused === 'function') return input;
    return null;
  }

  function resolve(input) {
    if (!input) return null;
    if (typeof input === 'string') {
      for (const state of states.values()) {
        if (state.kind === input && alive(state.win)) return state.win;
      }
      return null;
    }
    return windowFrom(input);
  }

  function stateOf(input) {
    const win = resolve(input);
    if (!win) return null;
    return states.get(win) || null;
  }

  function isWindowFocusable(win, state) {
    if (!alive(win)) return false;
    try {
      if (typeof win.isFocusable === 'function') return Boolean(win.isFocusable());
    } catch {
      /* fall through to tracked state */
    }
    return Boolean(state && state.focusable);
  }

  function describe(win) {
    const state = states.get(win);
    if (!state) return null;
    const live = alive(win);
    let focused = false;
    let visible = false;
    let focusable = state.focusable;
    if (live) {
      try {
        focused = typeof win.isFocused === 'function' ? Boolean(win.isFocused()) : false;
        visible = typeof win.isVisible === 'function' ? Boolean(win.isVisible()) : false;
      } catch {
        /* treating as hidden */
      }
      focusable = isWindowFocusable(win, state);
    }
    return {
      kind: state.kind,
      policy: state.policy,
      nonActivating: state.nonActivating,
      focusable,
      armed: state.armed,
      keyboardActive: state.keyboardActive,
      focused,
      visible,
      destroyed: !live
    };
  }

  function setFocusable(win, state, value, reason) {
    const desired = Boolean(value);
    if (!alive(win)) return false;
    // Read the live native state rather than trusting the cached flag: something
    // else (a factory option, a platform quirk) may have changed focusability, and
    // release must then still restore non-focusable.
    let current = state.focusable;
    try {
      if (typeof win.isFocusable === 'function') current = Boolean(win.isFocusable());
    } catch {
      /* keep cached state */
    }
    if (current === desired) {
      state.focusable = desired;
      return false;
    }
    try {
      win.setFocusable(desired);
    } catch {
      safeLog({ action: 'set-focusable-failed', kind: state.kind, desired, reason });
      return false;
    }
    state.focusable = desired;
    safeLog({ action: desired ? 'focusable-on' : 'focusable-off', kind: state.kind, reason });
    return true;
  }

  function clearPendingRelease(state) {
    if (!state.releaseTimer) return;
    try {
      clearTimeout(state.releaseTimer);
    } catch {
      /* already cleared */
    }
    state.releaseTimer = null;
  }

  async function handBackToGame(state, wasFocused, reason) {
    if (!wasFocused || state.returningFocus) return false;
    let running = false;
    try {
      running = Boolean(getGameRunning());
    } catch {
      running = false;
    }
    if (!running || typeof returnFocusToGame !== 'function') return false;
    state.returningFocus = true;
    try {
      await returnFocusToGame();
      safeLog({ action: 'return-focus-game', kind: state.kind, reason });
      return true;
    } catch {
      return false;
    } finally {
      state.returningFocus = false;
    }
  }

  function clearState(state, reason) {
    clearPendingRelease(state);
    state.armed = false;
    state.keyboardActive = false;
    state.pointerDownAt = 0;
    safeLog({ action: 'reset', kind: state.kind, reason });
  }

  function attach(win, kind = null) {
    if (!alive(win)) return null;
    if (states.has(win)) return states.get(win);
    const resolvedKind = kind || win.__nyxihWindowKind || DEFAULT_KIND;
    const policy = focusPolicyFor(resolvedKind);
    const state = {
      win,
      kind: resolvedKind,
      policy: policy.policy,
      nonActivating: policy.nonActivating,
      focusable: policy.nonActivating ? false : true,
      armed: false,
      keyboardActive: false,
      returningFocus: false,
      releaseTimer: null,
      pointerDownAt: 0,
      attachedAt: now()
    };
    states.set(win, state);
    // The factory already passes focusable:false for non-activating windows; set
    // it again here so a hand-created window (or a factory change) cannot miss it.
    if (policy.nonActivating) {
      try {
        win.setFocusable(false);
      } catch {
        /* closing */
      }
      state.focusable = false;
    }
    win.on('blur', () => {
      // The user deliberately moved to the game/another app: drop the armed
      // state and never pull focus back (that would steal it from where they went).
      if (!alive(win)) return;
      if (state.nonActivating) {
        clearState(state, 'blur');
        setFocusable(win, state, false, 'blur');
      }
      lastEvent = { action: 'blur', kind: state.kind, at: now() };
    });
    win.on('hide', () => {
      if (!alive(win)) return;
      let wasFocused = false;
      try {
        wasFocused = typeof win.isFocused === 'function' && win.isFocused();
      } catch {
        wasFocused = false;
      }
      if (state.nonActivating) {
        clearState(state, 'hide');
        setFocusable(win, state, false, 'hide');
      }
      lastEvent = { action: 'hide', kind: state.kind, at: now() };
      if (wasFocused && state.nonActivating) void handBackToGame(state, true, 'hide');
    });
    win.on('closed', () => {
      if (state.nonActivating) clearState(state, 'closed');
      states.delete(win);
      lastEvent = { action: 'closed', kind: state.kind, at: now() };
    });
    safeLog({ action: 'attach', kind: state.kind, policy: state.policy });
    return state;
  }

  /** Preload asks what policy its window has (enables the focus shim only for passive windows). */
  function policyFor(input) {
    const state = stateOf(input);
    if (!state) return { ok: false, nonActivating: false, kind: null, policy: null, focusable: false };
    return {
      ok: true,
      kind: state.kind,
      policy: state.policy,
      nonActivating: state.nonActivating,
      focusable: isWindowFocusable(state.win, state)
    };
  }

  /**
   * Hover/pointerdown on a text control: make the window focusable WITHOUT
   * activating it, so the click that follows activates naturally and focuses the
   * control. No show/focus/z-order call happens here.
   */
  function arm(input) {
    const state = stateOf(input);
    if (!state) return { ok: false, reason: 'unknown_window' };
    if (!state.nonActivating) return { ok: false, reason: 'activating' };
    if (!alive(state.win)) return { ok: false, reason: 'destroyed' };
    try {
      if (typeof state.win.isVisible === 'function' && !state.win.isVisible()) {
        return { ok: false, reason: 'hidden' };
      }
    } catch {
      /* visibility check is best effort */
    }
    clearPendingRelease(state);
    setFocusable(state.win, state, true, 'arm');
    state.armed = true;
    lastEvent = { action: 'arm', kind: state.kind, at: now() };
    return { ok: true, kind: state.kind, armed: true, focusable: isWindowFocusable(state.win, state) };
  }

  /**
   * Click-driven focusin on a control (or an explicit smoke/typing request):
   * make the window focusable and give it foreground focus. Only ever called
   * from the preload's trusted pointerdown→focusin path, never on window open.
   */
  function activate(input) {
    const state = stateOf(input);
    if (!state) return { ok: false, reason: 'unknown_window' };
    if (!state.nonActivating) return { ok: false, reason: 'activating' };
    if (!alive(state.win)) return { ok: false, reason: 'destroyed' };
    try {
      if (typeof state.win.isVisible === 'function' && !state.win.isVisible()) {
        return { ok: false, reason: 'hidden' };
      }
    } catch {
      /* visibility check is best effort */
    }
    clearPendingRelease(state);
    setFocusable(state.win, state, true, 'activate');
    state.armed = true;
    state.keyboardActive = true;
    try {
      state.win.focus();
    } catch {
      /* focus is best effort */
    }
    let focused = false;
    try {
      focused = typeof state.win.isFocused === 'function' ? Boolean(state.win.isFocused()) : false;
    } catch {
      focused = false;
    }
    lastEvent = { action: 'activate', kind: state.kind, focused, at: now() };
    safeLog({ action: 'activate', kind: state.kind, focused });
    return { ok: true, kind: state.kind, focusable: isWindowFocusable(state.win, state), focused };
  }

  /**
   * Focus left the keyboard controls (or the renderer explicitly released after
   * hotkey capture / select change): become non-focusable again, and return
   * focus to the game only if this window still owns focus and the game is running.
   */
  async function release(input, { returnFocus = true, reason = 'release' } = {}) {
    const state = stateOf(input);
    if (!state) return { ok: false, reason: 'unknown_window' };
    if (!state.nonActivating) return { ok: true, ignored: true, reason: 'activating' };
    let wasFocused = false;
    if (alive(state.win)) {
      try {
        wasFocused = typeof state.win.isFocused === 'function' && state.win.isFocused();
      } catch {
        wasFocused = false;
      }
    }
    clearState(state, reason);
    setFocusable(state.win, state, false, reason);
    lastEvent = { action: 'release', kind: state.kind, wasFocused, at: now() };
    const returnedFocus = returnFocus ? await handBackToGame(state, wasFocused, reason) : false;
    return { ok: true, kind: state.kind, returnedFocus, focusable: false };
  }

  /** Reset without focus return (blur path; also used for defensive cleanup). */
  async function reset(input, { returnFocus = false, reason = 'reset' } = {}) {
    const state = stateOf(input);
    if (!state) return { ok: false, reason: 'unknown_window' };
    if (!state.nonActivating) {
      clearState(state, reason);
      return { ok: true, ignored: true, reason: 'activating' };
    }
    let wasFocused = false;
    if (alive(state.win)) {
      try {
        wasFocused = typeof state.win.isFocused === 'function' && state.win.isFocused();
      } catch {
        wasFocused = false;
      }
    }
    clearState(state, reason);
    setFocusable(state.win, state, false, reason);
    lastEvent = { action: 'reset', kind: state.kind, wasFocused, at: now() };
    const returnedFocus = returnFocus ? await handBackToGame(state, wasFocused, reason) : false;
    return { ok: true, kind: state.kind, returnedFocus, focusable: false };
  }

  function detach(input) {
    const win = resolve(input);
    if (!win) return false;
    const state = states.get(win);
    if (state) clearState(state, 'detach');
    states.delete(win);
    return true;
  }

  function debugState(input) {
    if (input === undefined || input === null) {
      return {
        policy: WINDOW_FOCUS_POLICY,
        selector: FOCUSABLE_CONTROL_SELECTOR,
        windows: [...states.keys()].map(describe).filter(Boolean),
        lastEvent
      };
    }
    const win = resolve(input);
    if (!win) return null;
    return describe(win);
  }

  function destroy() {
    for (const state of states.values()) clearPendingRelease(state);
    states.clear();
  }

  return {
    attach,
    detach,
    resolve,
    policyFor,
    arm,
    activate,
    release,
    reset,
    stateOf,
    describe,
    debugState,
    destroy,
    count: () => states.size,
    lastEvent: () => lastEvent
  };
}

module.exports = {
  NON_ACTIVATING_KINDS,
  ACTIVATING_KINDS,
  WINDOW_FOCUS_POLICY,
  FOCUSABLE_CONTROL_SELECTOR,
  RECENT_POINTER_MS,
  focusPolicyFor,
  isNonActivatingKind,
  createWindowFocusController
};
