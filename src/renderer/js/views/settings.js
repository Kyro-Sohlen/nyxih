import { esc, kbdHtml } from '../lib.js';

const LINKS = {
  repository: 'https://github.com/Kyro-Sohlen/nyxih',
  discord: 'https://discord.gg/CnsBF6vJnN',
  support: 'https://ko-fi.com/nyxih'
};

const THEMES = ['blue', 'brass', 'wraeclast', 'amethyst', 'graphite', 'custom'];
const CUSTOM_COLOR_DEFAULT = '#b79a68';

function normalizeCustomColor(value) {
  const text = String(value || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(text)) return text.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(text)) {
    return `#${text.slice(1).split('').map((char) => `${char}${char}`).join('')}`.toLowerCase();
  }
  return CUSTOM_COLOR_DEFAULT;
}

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
  const theme = THEMES.includes(settings.ui?.theme) ? settings.ui.theme : 'blue';
  const customColor = normalizeCustomColor(settings.ui?.customColor);
  const customTheme = theme === 'custom';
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
          <button class="seg" type="button" data-theme="blue" aria-selected="${theme === 'blue'}">Nyxih blue</button>
          <button class="seg" type="button" data-theme="brass" aria-selected="${theme === 'brass'}">Warm brass</button>
          <button class="seg" type="button" data-theme="wraeclast" aria-selected="${theme === 'wraeclast'}">Wraeclast</button>
          <button class="seg" type="button" data-theme="amethyst" aria-selected="${theme === 'amethyst'}">Amethyst</button>
          <button class="seg" type="button" data-theme="graphite" aria-selected="${theme === 'graphite'}">Graphite</button>
          <button class="seg" type="button" data-theme="custom" aria-selected="${customTheme}">Custom colour</button>
        </div>
        <div class="theme-custom-row" id="theme-custom-row"${customTheme ? '' : ' hidden'}>
          <label class="theme-custom-label" for="theme-custom-color">Colour</label>
          <input class="theme-custom-swatch" id="theme-custom-color" type="color" value="${esc(customColor)}" aria-label="Custom theme colour" />
          <span class="theme-custom-hex mono small" id="theme-custom-hex">${esc(customColor)}</span>
          <button class="btn btn-ghost theme-custom-reset" id="theme-custom-reset" type="button">Reset</button>
        </div>
        <p class="muted small" style="margin:8px 0 0">All themes are dark. Wraeclast uses near-black stone panels, olive-gold trim, parchment text and blood-red accents. Amethyst is deep violet dusk with a lilac accent. Graphite is neutral dark grey. Custom colour picks any colour — Nyxih builds a dark palette around it.</p>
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

  // Theme tiles + custom colour. State broadcasts apply the palette via
  // preload.applyTheme(); selecting custom shows the colour row immediately.
  const themeOptions = [...panel.querySelectorAll('[data-theme]')];
  const customRow = panel.querySelector('#theme-custom-row');
  const customColorInput = panel.querySelector('#theme-custom-color');
  const customColorHex = panel.querySelector('#theme-custom-hex');
  const customColorReset = panel.querySelector('#theme-custom-reset');

  const paintTheme = (ui = {}) => {
    const applied = THEMES.includes(ui.theme) ? ui.theme : 'blue';
    for (const option of themeOptions) {
      option.setAttribute('aria-selected', option.dataset.theme === applied ? 'true' : 'false');
    }
    if (customRow) customRow.hidden = applied !== 'custom';
    const color = normalizeCustomColor(ui.customColor);
    if (customColorInput && customColorInput.value !== color) customColorInput.value = color;
    if (customColorHex) customColorHex.textContent = color;
  };

  const saveCustomColor = async (value) => {
    const color = normalizeCustomColor(value);
    if (customColorHex) customColorHex.textContent = color;
    const next = await ctx.save({ ui: { theme: 'custom', customColor: color } });
    paintTheme(next?.settings?.ui || ctx.state?.settings?.ui || { theme: 'custom', customColor: color });
  };

  // The native colour picker can fire many input events while dragging. Coalesce
  // them and send saves one at a time so an older broadcast can never overwrite
  // the latest colour ("picker doesn't always follow the chosen colour").
  let colorSaveTimer = null;
  let pendingColor = null;
  let colorSaveChain = Promise.resolve();
  const enqueueCustomColor = (value, immediate = false) => {
    const color = normalizeCustomColor(value);
    pendingColor = color;
    if (customColorHex) customColorHex.textContent = color;
    clearTimeout(colorSaveTimer);
    const run = () => {
      const latest = pendingColor;
      pendingColor = null;
      if (!latest) return;
      colorSaveChain = colorSaveChain
        .then(() => saveCustomColor(latest))
        .catch(() => {});
    };
    if (immediate) run();
    else colorSaveTimer = setTimeout(run, 80);
  };

  themeOptions.forEach((button) => {
    button.addEventListener('click', async () => {
      // A queued colour save must never land after a theme switch and pull the
      // UI back to Custom.
      clearTimeout(colorSaveTimer);
      pendingColor = null;
      await colorSaveChain.catch(() => {});
      const theme = THEMES.includes(button.dataset.theme) ? button.dataset.theme : 'blue';
      const next = await ctx.save({ ui: { theme } });
      paintTheme(next?.settings?.ui || ctx.state?.settings?.ui || { theme });
    });
  });

  if (customColorInput) {
    customColorInput.addEventListener('input', () => enqueueCustomColor(customColorInput.value));
    customColorInput.addEventListener('change', () => enqueueCustomColor(customColorInput.value, true));
  }

  if (customColorReset) {
    customColorReset.addEventListener('click', async () => {
      if (customColorInput) customColorInput.value = CUSTOM_COLOR_DEFAULT;
      pendingColor = null;
      clearTimeout(colorSaveTimer);
      await saveCustomColor(CUSTOM_COLOR_DEFAULT);
    });
  }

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
