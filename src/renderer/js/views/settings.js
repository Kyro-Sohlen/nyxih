import { esc, kbdHtml } from '../lib.js';

const LINKS = {
  repository: 'https://github.com/Kyro-Sohlen/nyxih',
  discord: 'https://discord.gg/CnsBF6vJnN',
  support: 'https://ko-fi.com/nyxih'
};

const HOTKEY_LABELS = {
  toggleClickThrough: 'Toggle click-through',
  toggleVisibility: 'Show / hide overlay',
  refresh: 'Refresh log',
  priceCheck: 'Price check item',
  compareItems: 'Compare two items',
  screenCheck: 'Screen check (select area)',
  regexSearch: 'Regex palette',
  tradeSearch: 'Trade search',
  toggleGuide: 'Toggle Helper / area guide',
  timerInstant: 'Start instant timer (default category)',
  timerOpen: 'Open in-progress timers (paused too)'
};

let updateUnsubscribe = null;
let updateSnapshot = null;

function updateCard(state) {
  return `
    <section class="card" id="update-card">
      <div class="card-head">
        <span class="eyebrow">Updates</span>
        <span class="chip" id="update-version">v${esc(state.version)}</span>
      </div>
      <p class="small update-status" id="update-status" style="margin:0">Checking for updates…</p>
      <div class="row" style="margin-top:10px">
        <button class="btn" id="update-button" type="button">Check for updates</button>
      </div>
    </section>`;
}

function hotkeyRow(action, accelerator, failures, capturing) {
  const failure = failures.find((item) => item.action === action);
  const isCapturing = capturing === action;
  return `
    <div class="hotkey-row">
      <span>${esc(HOTKEY_LABELS[action] || action)}${failure ? ` <span class="chip chip-warn">${esc(failure.error)}</span>` : ''}</span>
      <span class="kbd-row">
        ${isCapturing ? `<span class="chip chip-brass">press keys…</span>` : kbdHtml(accelerator)}
        <button class="btn btn-ghost" data-rebind="${esc(action)}" title="Set a new shortcut">Change</button>
      </span>
    </div>`;
}

export function render(ctx) {
  const { state } = ctx;
  const settings = state.settings;
  const failures = state.hotkeyFailures || [];
  const autoProfile = settings.gameProfileAuto !== false;
  const watch = state.gameWatch || {};
  let detectText = 'No Path of Exile client detected.';
  if (watch.running) {
    if (watch.detected === 'poe2') detectText = 'Running game: Path of Exile 2.';
    else if (watch.detected === 'poe1') detectText = 'Running game: Path of Exile 1.';
    else detectText = 'A Path of Exile client is running, but its game could not be identified; choose a profile manually.';
  }

  const about = `
    <div class="about">
      <img class="about-banner" src="./assets/nyxih-banner.png" alt="Nyxih" />
      <span><strong>Nyxih</strong> v${esc(state.version)} · Electron ${esc(state.electron || '')} · GPL-3.0</span>
      <span>This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</span>
      <span>Nyxih reads Path of Exile's <strong>Client.txt</strong> automatically to track your current area, and your clipboard when you press the hotkey. It never reads game memory or game files, and it never sends input to the game.</span>
      <div class="about-community" id="about-community">
        <span class="about-community-title">Community &amp; support</span>
        <a id="about-kofi" class="about-kofi" data-action="open-link" data-url="${esc(LINKS.support)}" aria-label="Support me on Ko-fi"><img src="./assets/kofi-banner-dark.png" alt="Support me on Ko-fi" draggable="false" decoding="sync" /></a>
        <span class="about-community-links">
          <a data-action="open-link" data-url="${esc(LINKS.discord)}" id="about-discord">Join the Discord</a>
          <a data-action="open-link" data-url="${esc(LINKS.repository)}" id="about-repository">Repository</a>
        </span>
        <span class="about-community-note">Nyxih is free and GPL-3.0. Tips are optional and unlock nothing.</span>
      </div>
    </div>`;

  return `
    <div class="stack settings-group">
      ${updateCard(state)}
      <section class="card">
        <div class="card-head"><span class="eyebrow">Game profile</span></div>
        <div class="segmented" role="tablist" aria-label="Game profile">
          <button class="seg" role="tab" data-game="auto" aria-selected="${autoProfile}">Automatic</button>
          <button class="seg" role="tab" data-game="poe1" aria-selected="${!autoProfile && settings.gameProfile === 'poe1'}">Path of Exile 1</button>
          <button class="seg" role="tab" data-game="poe2" aria-selected="${!autoProfile && settings.gameProfile === 'poe2'}">Path of Exile 2</button>
        </div>
        <p class="small" id="game-detect" style="margin:9px 0 0">${esc(detectText)}</p>
        <p class="muted small" style="margin:8px 0 0">
          <strong>Automatic</strong> follows the running game's install folder, window title and Client.txt
          (PoE 2 uses <span class="mono">/api/trade2</span>). Choosing Path of Exile 1 or 2 switches to
          manual — Nyxih will not overwrite that choice. Choose <strong>Automatic</strong> to follow the
          running game again.
        </p>
      </section>

      <section class="card">
        <div class="card-head"><span class="eyebrow">Appearance</span></div>
        <div class="segmented theme-grid" role="group" aria-label="Window theme" style="margin-top:10px">
          <button class="seg" type="button" data-theme="blue" aria-selected="${(settings.ui?.theme || 'blue') === 'blue'}">Nyxih blue</button>
          <button class="seg" type="button" data-theme="brass" aria-selected="${settings.ui?.theme === 'brass'}">Warm brass</button>
          <button class="seg" type="button" data-theme="wraeclast" aria-selected="${settings.ui?.theme === 'wraeclast'}">Wraeclast</button>
          <button class="seg" type="button" data-theme="light" aria-selected="${settings.ui?.theme === 'light'}">Ivory</button>
          <button class="seg" type="button" data-theme="graphite" aria-selected="${settings.ui?.theme === 'graphite'}">Graphite</button>
        </div>
        <p class="muted small" style="margin:8px 0 0">Wraeclast uses the game's near-black stone panels, olive-gold trim, parchment text and blood-red accents. Ivory is off-white with red and black. Graphite is neutral dark grey.</p>
      </section>

      <section class="card">
        <div class="card-head">
          <span class="eyebrow">Price check</span>
        </div>
        <div class="row-between" style="margin-top:10px">
          <div>
            <div>Restore clipboard afterwards</div>
            <div class="muted small">Puts your previous clipboard text back once the item has been read.</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="restore-clipboard" ${settings.trade.restoreClipboard ? 'checked' : ''} />
            <span class="track"></span>
          </label>
        </div>
        <div class="row-between" style="margin-top:10px">
          <div>
            <div>Hide when you click away</div>
            <div class="muted small">On: the popup closes as soon as you click outside it. Off: it stays until you press X.</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="hide-on-blur" ${settings.trade.hideOnBlur !== false ? 'checked' : ''} />
            <span class="track"></span>
          </label>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <span class="eyebrow">Notes &amp; regex files</span>
          <span class="chip">plain files</span>
        </div>
        <div class="row-between" style="margin-top:9px;align-items:flex-start">
          <div style="min-width:0">
            <div>Save folder</div>
            <div class="muted small library-path-label" id="library-path">${esc(settings.libraryPath || 'Documents\\Nyxih')}</div>
          </div>
          <div class="row" style="flex:none;gap:4px">
            <button class="btn btn-ghost" type="button" id="library-choose">Change…</button>
            <button class="btn btn-ghost" type="button" id="library-default">Default</button>
          </div>
        </div>
        <p class="muted small" style="margin:8px 0 0">Notes and regex stay as ordinary files under Notes/ and Regex/. Changing the folder does not move existing files.</p>
      </section>

      <section class="card">
        <div class="card-head">
          <span class="eyebrow">Hotkeys</span>
          <span class="chip">global</span>
        </div>
        <div class="hotkey-list">
          ${Object.entries(settings.hotkeys).map(([action, accel]) => hotkeyRow(action, accel, failures, ctx.capturing)).join('')}
        </div>
        <p class="muted small" style="margin:8px 0 0">Press Change, then the keys. If a combo shows "already in use", another app owns it — pick another.</p>
      </section>

      <section class="card">
        <div class="card-head"><span class="eyebrow">About</span></div>
        ${about}
      </section>
    </div>`;
}

export function bind(panel, ctx) {
  const updateButton = panel.querySelector('#update-button');
  const updateStatus = panel.querySelector('#update-status');

  const drawUpdate = (update) => {
    updateSnapshot = update || updateSnapshot;
    if (!updateStatus || !updateButton || !updateSnapshot) return;
    const current = updateSnapshot;
    const version = current.availableVersion ? `v${current.availableVersion}` : '';
    const labels = {
      dev: ['Installed build only', 'Updates apply to the installed version.'],
      idle: ['Check for updates', 'Not checked yet.'],
      checking: ['Checking…', 'Checking for updates…'],
      available: ['Download update', `Update ${version} is available — download it when ready.`],
      downloading: [
        'Downloading…',
        `Downloading ${version}… ${current.percent || 0}%`
      ],
      downloaded: ['Restart & update', `Update ${version} is ready — restart to install.`],
      current: ['Check again', `You are up to date (v${current.currentVersion}).`],
      error: ['Try again', current.message || 'Update check failed.']
    };
    const [label, status] = labels[current.status] || ['Check for updates', current.message || ''];
    updateButton.textContent = label;
    updateButton.disabled = current.status === 'checking' || current.status === 'downloading' || current.status === 'dev';
    updateStatus.textContent = status;
  };

  if (updateUnsubscribe) updateUnsubscribe();
  updateUnsubscribe = window.nyxih.onUpdate(drawUpdate);
  if (updateSnapshot) drawUpdate(updateSnapshot);
  window.nyxih.updateState().then(drawUpdate).catch(() => {});

  if (updateButton) {
    updateButton.addEventListener('click', async () => {
      const current = updateSnapshot || {};
      if (current.status === 'downloaded') {
        await window.nyxih.updateInstall();
        return;
      }
      if (current.status === 'available') {
        try {
          drawUpdate(await window.nyxih.updateDownload());
        } catch (error) {
          drawUpdate({ ...current, status: 'error', message: error.message });
        }
        return;
      }
      if (current.status === 'checking' || current.status === 'downloading') return;
      try {
        drawUpdate(await window.nyxih.updateCheck());
      } catch (error) {
        drawUpdate({ ...current, status: 'error', message: error.message });
      }
    });
  }

  panel.querySelectorAll('[data-game]').forEach((button) => {
    button.addEventListener('click', () => ctx.setGame(button.dataset.game));
  });

  panel.querySelectorAll('[data-theme]').forEach((button) => {
    button.addEventListener('click', async () => {
      const allowed = ['blue', 'brass', 'wraeclast', 'light', 'graphite'];
      const theme = allowed.includes(button.dataset.theme) ? button.dataset.theme : 'blue';
      const next = await ctx.save({ ui: { theme } });
      const savedTheme = next?.settings?.ui?.theme;
      const applied = allowed.includes(savedTheme) ? savedTheme : 'blue';
      panel.querySelectorAll('[data-theme]').forEach((option) => {
        option.setAttribute('aria-selected', option.dataset.theme === applied);
      });
    });
  });

  panel.querySelectorAll('[data-action="open-link"]').forEach((link) => {
    link.addEventListener('click', () => ctx.openExternal(link.dataset.url));
  });

  panel.querySelectorAll('[data-rebind]').forEach((button) => {
    button.addEventListener('click', () => ctx.startCapture(button.dataset.rebind));
  });

  const restoreClipboard = panel.querySelector('#restore-clipboard');  if (restoreClipboard) {
    restoreClipboard.addEventListener('change', () =>
      ctx.save({ trade: { restoreClipboard: restoreClipboard.checked } })
    );
  }

  const hideOnBlur = panel.querySelector('#hide-on-blur');
  if (hideOnBlur) {
    hideOnBlur.addEventListener('change', () => ctx.save({ trade: { hideOnBlur: hideOnBlur.checked } }));
  }

  const libraryPath = panel.querySelector('#library-path');
  const libraryChoose = panel.querySelector('#library-choose');
  const libraryDefault = panel.querySelector('#library-default');
  const paintLibraryPath = async () => {
    if (!libraryPath || !window.nyxih.libraryRoot) return;
    try {
      const current = await window.nyxih.libraryRoot();
      if (current && current.path) libraryPath.textContent = current.path;
    } catch {
      /* leave the placeholder */
    }
  };
  void paintLibraryPath();
  if (libraryChoose) {
    libraryChoose.addEventListener('click', async () => {
      try {
        const chosen = await window.nyxih.libraryChoose();
        if (!chosen || !chosen.ok) return;
        await paintLibraryPath();
      } catch (error) {
        if (libraryPath) libraryPath.textContent = error.message;
      }
    });
  }
  if (libraryDefault) {
    libraryDefault.addEventListener('click', async () => {
      await ctx.save({ libraryPath: '' });
      await paintLibraryPath();
    });
  }
}
