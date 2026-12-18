import { esc, toast } from '../lib.js';

/**
 * Central GGG account view.
 *
 * One place to log in with GGG (the login itself happens on GGG's own secure
 * page), refresh the alive/current-league character list, choose the active
 * character, and log out. Trade Search and Services only display this state or
 * open this view — they never run their own login.
 */

const state = {
  loaded: false,
  loading: false,
  error: '',
  message: '',
  waiting: false,
  busy: '',
  game: 'poe2',
  auth: { loggedIn: false, account: '', league: '', character: '', characters: [] },
  characters: [],
  active: '',
  logPath: ''
};

let activeCtx = null;
let pollTimer = null;
let pollStartedAt = 0;

function gameOf(ctx) {
  return ctx?.state?.settings?.gameProfile === 'poe1' ? 'poe1' : 'poe2';
}

function gameLabel(game) {
  return game === 'poe1' ? 'Path of Exile 1' : 'Path of Exile 2';
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function rerender() {
  if (activeCtx && activeCtx.view === 'account') activeCtx.renderActive?.();
}

function applySnapshot(ctx, snapshot) {
  const game = gameOf(ctx);
  const roster = (snapshot?.characters?.roster || []).filter(
    (entry) => entry.source === 'ggg' && entry.game === game
  );
  const activeSetting = String(ctx?.state?.settings?.services?.activeCharacter || '').trim();
  const active = roster.some((entry) => entry.name.toLowerCase() === activeSetting.toLowerCase())
    ? activeSetting
    : '';
  const latest = roster.find((entry) => entry.latest) || roster[0] || null;
  state.game = game;
  state.characters = roster;
  state.active = active;
  state.auth = {
    loggedIn: Boolean(snapshot?.login?.[game]?.loggedIn),
    account: String(snapshot?.account || ''),
    league: latest?.league || '',
    character: active || latest?.name || '',
    characters: roster
  };
  state.logPath = String(ctx?.state?.settings?.clientLogPath || '');
}

async function load(ctx) {
  if (state.loading) return;
  activeCtx = ctx;
  state.loading = true;
  state.error = '';
  try {
    const res = await window.nyxih.servicesCharacters?.({ refresh: true });
    if (!res || res.skipped) {
      const status = await window.nyxih.tradeSearchLoginStatus?.({ game: gameOf(ctx) });
      applySnapshot(ctx, { characters: null, login: { [gameOf(ctx)]: { loggedIn: Boolean(status?.loggedIn) } }, account: status?.account || '' });
    } else if (res.ok === false) {
      state.error = res.message || 'Could not load your GGG account.';
      applySnapshot(ctx, { characters: { roster: [] }, login: null });
    } else {
      applySnapshot(ctx, res);
      if (res.login?.[state.game]?.error) state.error = String(res.login[state.game].error);
    }
    state.loaded = true;
  } catch (error) {
    state.error = String(error?.message || error || 'Could not load your GGG account.');
    state.loaded = true;
  } finally {
    state.loading = false;
  }
  rerender();
}

async function startLogin(ctx) {
  const game = gameOf(ctx);
  state.error = '';
  state.message = '';
  state.waiting = true;
  state.busy = 'login';
  rerender();
  try {
    await window.nyxih.tradeSearchLogin?.({ game });
  } catch (error) {
    state.error = String(error?.message || error || 'Could not open the GGG login window.');
    state.waiting = false;
    state.busy = '';
    rerender();
    return;
  }
  state.message = 'Complete the GGG sign-in in the window that opened. Nyxih will pick it up automatically.';
  state.busy = '';
  rerender();
  stopPolling();
  pollStartedAt = Date.now();
  pollTimer = setInterval(async () => {
    if (!state.waiting) {
      stopPolling();
      return;
    }
    if (Date.now() - pollStartedAt > 120000) {
      stopPolling();
      state.waiting = false;
      state.message = '';
      state.error = 'Login was not completed. Try again.';
      rerender();
      return;
    }
    let status;
    try {
      status = await window.nyxih.tradeSearchLoginStatus?.({ game });
    } catch {
      return;
    }
    if (!status?.loggedIn) return;
    stopPolling();
    state.waiting = false;
    state.message = '';
    const snapshot = await window.nyxih.servicesCharacters?.({ refresh: true });
    if (snapshot && snapshot.ok !== false && !snapshot.skipped) applySnapshot(ctx, snapshot);
    else {
      state.auth = {
        ...state.auth,
        loggedIn: true,
        account: status.account || '',
        character: status.character || '',
        characters: status.characters || []
      };
      state.characters = status.characters || [];
    }
    state.loaded = true;
    toast('GGG login ready.', 'good');
    rerender();
  }, 1000);
}

async function cancelLogin() {
  stopPolling();
  state.waiting = false;
  state.message = '';
  state.error = '';
  try {
    await window.nyxih.tradeSearchLogout?.({});
  } catch {
    /* ignore */
  }
  state.auth = { loggedIn: false, account: '', league: '', character: '', characters: [] };
  state.characters = [];
  state.active = '';
  rerender();
}

async function logout() {
  if (state.busy) return;
  state.busy = 'logout';
  stopPolling();
  state.waiting = false;
  state.error = '';
  try {
    await window.nyxih.tradeSearchLogout?.({});
  } catch (error) {
    state.error = String(error?.message || error || 'Could not log out.');
  }
  state.auth = { loggedIn: false, account: '', league: '', character: '', characters: [] };
  state.characters = [];
  state.active = '';
  state.busy = '';
  state.loaded = true;
  toast('Logged out of GGG.', 'good');
  rerender();
}

async function selectCharacter(ctx, name) {
  if (state.busy) return;
  state.busy = 'character';
  state.error = '';
  const requested = String(name || '').trim();
  try {
    const res = await window.nyxih.servicesSelectCharacter?.({ name: requested || 'auto' });
    if (!res || res.ok === false) {
      state.error = res?.message || 'Could not select that character.';
    } else {
      state.active = requested;
      if (ctx?.state?.settings?.services) ctx.state.settings.services.activeCharacter = requested;
      const latest = state.characters.find((entry) => entry.latest) || state.characters[0] || null;
      state.auth.character = requested || latest?.name || '';
    }
  } catch (error) {
    state.error = String(error?.message || error || 'Could not select that character.');
  }
  state.busy = '';
  rerender();
}

async function locateLog(ctx) {
  try {
    const res = await window.nyxih.chooseClientLogPath?.();
    if (!res || res.canceled) return;
    if (res.ok === false) {
      state.error = res.message || 'Could not use that Client.txt file.';
    } else if (res.path) {
      state.logPath = String(res.path);
      if (ctx?.state?.settings) ctx.state.settings.clientLogPath = state.logPath;
      toast('Client.txt located.', 'good');
    }
  } catch (error) {
    state.error = String(error?.message || error || 'Could not open the file picker.');
  }
  rerender();
}

function rosterLabel(entry) {
  return `${entry.name} · L${entry.level}${entry.className ? ` · ${entry.className}` : ''}${entry.league ? ` · ${entry.league}` : ''}`;
}

function render(ctx) {
  activeCtx = ctx;
  const game = gameOf(ctx);
  state.game = game;
  if (!state.logPath) state.logPath = String(ctx?.state?.settings?.clientLogPath || '');
  const auth = state.auth;
  const loggedIn = Boolean(state.loaded && auth.loggedIn);
  const busy = state.busy;
  const latest = state.characters.find((entry) => entry.latest) || state.characters[0] || null;
  const selected = state.active || '';
  const loginBlock = state.waiting
    ? `<section class="account-card account-login">
        <div class="account-status-line"><span class="account-dot is-waiting"></span> Waiting for GGG login…</div>
        <p>${esc(state.message || 'Complete the sign-in in the GGG window that opened.')}</p>
        <div class="account-actions">
          <button class="btn" type="button" data-account-action="cancel-login">Cancel</button>
        </div>
      </section>`
    : `<section class="account-card account-login">
        <div class="account-status-line"><span class="account-dot"></span> Not logged in to GGG</div>
        <p>Log in with your GGG username and password in GGG's own secure window. Nyxih never sees or stores your password, and it clears old GGG sessions, cookies and cached pages before every login — a previous account is never reused.</p>
        <div class="account-actions">
          <button class="btn btn-brass" type="button" data-account-action="login" ${busy ? 'disabled' : ''}>Log in with GGG</button>
        </div>
      </section>`;
  const accountBlock = loggedIn
    ? `<section class="account-card">
        <div class="account-status-line"><span class="account-dot is-on"></span> Logged in${auth.account ? ` as <strong>${esc(auth.account)}</strong>` : ''} · ${esc(gameLabel(game))}${auth.league ? ` · ${esc(auth.league)}` : ''}</div>
        <div class="account-actions">
          <button class="btn" type="button" data-account-action="refresh" ${state.loading || busy ? 'disabled' : ''}>${state.loading ? 'Refreshing…' : 'Refresh characters'}</button>
      <button class="btn btn-ghost is-danger" type="button" data-account-action="logout" ${busy ? 'disabled' : ''}>${busy === 'logout' ? 'Logging out…' : 'Log out'}</button>
        </div>
        ${state.characters.length
          ? `<label class="account-field">
              <span class="account-field-label">Character shown to buyers</span>
              <select id="account-character" class="svc-select" data-account-character="1" ${busy === 'character' ? 'disabled' : ''}>
                <option value="" ${selected ? '' : 'selected'}>Auto — newest: ${esc(latest ? `${latest.name}${latest.level != null ? ` · L${latest.level}` : ''}` : '—')}</option>
                ${state.characters.map((entry) => `<option value="${esc(entry.name)}" ${selected === entry.name ? 'selected' : ''}>${esc(rosterLabel(entry))}</option>`).join('')}
              </select>
            </label>
            <p class="account-hint">Only alive characters in <strong>${esc(gameLabel(game))}${auth.league ? ` · ${esc(auth.league)}` : ''}</strong> from your GGG account are listed. Deleted, old-league and Client.txt characters are not used here.</p>`
          : `<p class="account-hint">No alive characters were returned for ${esc(gameLabel(game))}${auth.league ? ` · ${esc(auth.league)}` : ''}. Wait a moment and press Refresh; if it stays empty, check GGG is logged in to the right game/league.</p>`}
      </section>`
    : '';
  const loadingBlock = !state.loaded && state.loading
    ? `<section class="account-card"><div class="account-status-line"><span class="account-dot is-waiting"></span> Checking your GGG login…</div></section>`
    : '';
  return `<div class="account-view">
    <div class="account-intro">
      <span class="eyebrow">GGG account</span>
      <h2>One login for Trade Search, Live Search and Services</h2>
      <p>Log in once here with your GGG account. Trade Search and Services show your current character, and your character dropdown comes only from the live GGG account list for the game and league you are playing now.</p>
    </div>
    ${state.error ? `<div class="account-error" role="alert">${esc(state.error)}</div>` : ''}
    ${loadingBlock}
    ${state.loaded ? (loggedIn ? accountBlock : loginBlock) : ''}
    <section class="account-card account-log-card">
      <div class="account-status-line"><span class="account-dot ${state.logPath ? 'is-on' : ''}"></span> Game log (Client.txt)</div>
      <p class="account-log-path">${state.logPath ? `<code>${esc(state.logPath)}</code>` : 'Not found yet. Use Locate to point Nyxih at your Path of Exile 2 Client.txt.'}</p>
      <div class="account-actions">
        <button class="btn" type="button" data-account-action="locate">Locate Client.txt…</button>
      </div>
      <p class="account-hint">Client.txt is used for the campaign guide, map/area guidance and in-game Services presence only. It is never used for the character list above.</p>
    </section>
  </div>`;
}

function bind(root, ctx) {
  activeCtx = ctx;
  if (root.__gggAccountBound) return;
  root.__gggAccountBound = true;
  root.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-account-action]') : null;
    if (!button || !activeCtx) return;
    const action = button.dataset.accountAction;
    if (action === 'login') void startLogin(activeCtx);
    else if (action === 'cancel-login') void cancelLogin();
    else if (action === 'logout') void logout();
    else if (action === 'refresh') void load(activeCtx);
    else if (action === 'locate') void locateLog(activeCtx);
  });
  root.addEventListener('change', (event) => {
    const target = event.target;
    if (target && target.id === 'account-character' && activeCtx) {
      void selectCharacter(activeCtx, target.value);
    }
  });
}

function refresh(ctx) {
  activeCtx = ctx;
  if (state.waiting) return;
  void load(ctx);
}

function onAuthChanged(info, ctx) {
  if (!info?.auth || info.game !== gameOf(ctx)) return;
  activeCtx = ctx;
  state.loaded = true;
  const auth = info.auth;
  const wasLoggedIn = Boolean(state.auth.loggedIn);
  if (!auth.loggedIn) {
    stopPolling();
    state.waiting = false;
    state.auth = { loggedIn: false, account: '', league: '', character: '', characters: [] };
    state.characters = [];
    state.active = '';
  } else {
    stopPolling();
    state.waiting = false;
    const game = gameOf(ctx);
    const roster = (auth.characters || []).filter((entry) => entry.game === game);
    const activeSetting = String(ctx?.state?.settings?.services?.activeCharacter || '').trim();
    const active = roster.some((entry) => entry.name.toLowerCase() === activeSetting.toLowerCase()) ? activeSetting : '';
    state.auth = {
      loggedIn: true,
      account: auth.account || '',
      league: auth.league || '',
      character: active || auth.character || '',
      characters: roster
    };
    state.characters = roster;
    state.active = active;
    // A fresh login must also populate the stored GGG roster used by Services/
    // character selection; validated status alone does not save it.
    if (!wasLoggedIn) {
      if (ctx.view === 'account') rerender();
      void load(ctx);
      return;
    }
  }
  if (ctx.view === 'account') rerender();
}

export { render, bind, refresh, onAuthChanged };
