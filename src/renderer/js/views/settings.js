import { esc, kbdHtml } from '../lib.js';

const ThemeKit = globalThis.NyxihThemes;

const LINKS = {
  repository: 'https://github.com/Kyro-Sohlen/nyxih',
  discord: 'https://discord.gg/CnsBF6vJnN',
  support: 'https://ko-fi.com/nyxih'
};

const HOTKEY_LABELS = {
  toggleClickThrough: 'Toggle click-through',
  toggleVisibility: 'Open / hide Companion',
  refresh: 'Refresh log',
  priceCheck: 'Price check item',
  compareItems: 'Compare two items',
  screenCheck: 'Screen check (select area)',
  regexSearch: 'Regex palette',
  tradeSearch: 'Trade search',
  openBuilds: 'Open / hide Builds',
  openAtlas: 'Open Atlas Tree editor',
  atlasViewer: 'Open / hide Atlas Quick Viewer',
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
  const keyHtml = accelerator ? kbdHtml(accelerator) : '<span class="faint small">Not set</span>';
  return `
    <div class="hotkey-row">
      <span>${esc(HOTKEY_LABELS[action] || action)}${failure ? ` <span class="chip chip-warn">${esc(failure.error)}</span>` : ''}</span>
      <span class="kbd-row">
        ${isCapturing ? `<span class="chip chip-brass">press keys…</span>` : keyHtml}
        <button class="btn btn-ghost" data-rebind="${esc(action)}" title="Set a new shortcut">Change</button>
      </span>
    </div>`;
}

function themeCardHtml(theme, selected) {
  return `
    <button class="theme-card" type="button" data-theme="${esc(theme.id)}" aria-selected="${selected}" title="${esc(theme.description)}">
      <span class="theme-card-swatch" aria-hidden="true">${theme.swatch.map((color) => `<i style="background:${esc(color)}"></i>`).join('')}</span>
      <span class="theme-card-copy"><strong>${esc(theme.label)}</strong><em>${esc(theme.description)}</em></span>
    </button>`;
}

function themeGroupHtml(label, themes, selectedId) {
  return `
    <div class="theme-group-label">${esc(label)}</div>
    <div class="theme-grid" role="group" aria-label="${esc(label)} themes">
      ${themes.map((theme) => themeCardHtml(theme, theme.id === selectedId)).join('')}
    </div>`;
}

function themeRoleRowHtml(role, theme, overrides) {
  const override = overrides[role.key];
  const defaultColor = theme.roles[role.key];
  const effective = override
    ? ThemeKit.mixHex(defaultColor, override.color, override.intensity / 100)
    : defaultColor;
  const swatches = ThemeKit.paletteFor(theme.mode)
    .map((entry) => {
      const selected = Boolean(override && override.color === entry.hex);
      return `<button class="theme-swatch-btn${selected ? ' is-selected' : ''}" type="button" data-role-color="${esc(role.key)}" data-color="${esc(entry.hex)}" title="${esc(entry.name)}" aria-label="${esc(entry.name)}" aria-pressed="${selected}"><i style="background:${esc(entry.hex)}"></i></button>`;
    })
    .join('');
  return `
    <div class="theme-role" data-role="${esc(role.key)}">
      <div class="theme-role-head">
        <div class="theme-role-title"><strong>${esc(role.label)}</strong><span class="muted small">${esc(role.hint)}</span></div>
        <div class="theme-role-actions">
          <span class="theme-role-chip"><i data-role-effective style="background:${esc(effective)}"></i><span data-role-value>${override ? esc(override.color) : 'Theme default'}</span></span>
          <button class="btn btn-ghost btn-small" type="button" data-role-reset="${esc(role.key)}" ${override ? '' : 'disabled'}>Reset</button>
        </div>
      </div>
      <div class="theme-role-body">
        <div class="theme-palette" role="group" aria-label="${esc(role.label)} colour">
          <button class="theme-swatch-btn theme-default-swatch${override ? '' : ' is-selected'}" type="button" data-role-default="${esc(role.key)}" title="Theme default" aria-label="Theme default colour" aria-pressed="${!override}"><i style="background:${esc(defaultColor)}"></i></button>
          ${swatches}
        </div>
        <label class="theme-intensity"><span>Intensity</span><input type="range" min="0" max="100" step="1" value="${override ? override.intensity : 100}" data-role-intensity="${esc(role.key)}" aria-label="${esc(role.label)} intensity" ${override ? '' : 'disabled'} /><output data-role-output="${esc(role.key)}">${override ? override.intensity : 100}%</output></label>
      </div>
    </div>`;
}

function appearanceHtml(themeId, overrides, open = false) {
  const theme = ThemeKit.THEMES.find((entry) => entry.id === themeId) || ThemeKit.THEMES[0];
  const overridesCount = Object.keys(overrides || {}).length;
  const summaryText = overridesCount
    ? `${overridesCount} custom role${overridesCount === 1 ? '' : 's'} · matte palette + intensity`
    : 'Matte palette + intensity for titles, text, buttons and highlights';
  return `
    <details class="appearance-disclosure" id="appearance-disclosure"${open ? ' open' : ''}>
      <summary class="appearance-summary">
        <span class="appearance-summary-copy">
          <span class="eyebrow">Appearance</span>
          <span class="muted small appearance-summary-hint">16 premade matte themes · optional colour controls</span>
        </span>
        <span class="appearance-summary-meta">
          <span class="chip chip-brass" id="theme-current">${esc(theme.label)}</span>
          <svg class="appearance-chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
        </span>
      </summary>
      <div class="appearance-body">
        <p class="muted small appearance-intro">16 premade matte themes. Pick one, then optionally tune titles, text, buttons and highlights with the matte palette and intensity.</p>
        <details class="theme-customizer" id="theme-customizer"${overridesCount ? ' open' : ''}>
          <summary class="theme-customizer-head">
            <span class="theme-customizer-copy">
              <strong>Customise colours</strong>
              <span class="muted small" data-theme-customizer-summary>${esc(summaryText)}</span>
            </span>
            <svg class="theme-customizer-chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
          </summary>
          <div class="theme-customizer-body">
            <div class="theme-customizer-actions">
              <span class="muted small">Intensity blends toward the theme default; switching themes resets these colours.</span>
              <button class="btn btn-ghost btn-small" id="theme-roles-reset" type="button" ${overridesCount ? '' : 'disabled'}>Reset all</button>
            </div>
            ${ThemeKit.ROLES.map((role) => themeRoleRowHtml(role, theme, overrides)).join('')}
          </div>
        </details>
        ${themeGroupHtml('Light & paper', ThemeKit.THEMES.filter((entry) => entry.mode === 'light'), theme.id)}
        ${themeGroupHtml('Dark & ink', ThemeKit.THEMES.filter((entry) => entry.mode === 'dark'), theme.id)}
      </div>
    </details>`;
}

export function render(ctx) {
  const { state } = ctx;
  const settings = state.settings;
  const failures = state.hotkeyFailures || [];
  const autoProfile = settings.gameProfileAuto !== false;
  const theme = ThemeKit.normalizeThemeId(settings.ui?.theme);
  const themeRoles = ThemeKit.normalizeThemeRoles(settings.ui?.themeRoles, theme);
  const appearanceOpen = Boolean(ctx.appearanceOpen);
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
      <span><strong>Nyxih</strong> v${esc(state.version)} · Electron ${esc(state.electron || '')} · GPL-3.0-only</span>
      <span>This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</span>
      <span>Nyxih reads Path of Exile's <strong>Client.txt</strong> automatically for area, character and Services presence tracking, and your clipboard only when you press the price-check hotkey. Game input is limited to actions you trigger (copy item, custom chat commands, Trade Search travel/whisper, Services commands, Regex Ctrl+F/Ctrl+V); it never reads game memory or modifies game files. See the Privacy and TOS notes for details.</span>
      <div class="about-community" id="about-community">
        <span class="about-community-title">Community &amp; support</span>
        <a id="about-kofi" class="about-kofi" data-action="open-link" data-url="${esc(LINKS.support)}" aria-label="Support me on Ko-fi"><img src="./assets/kofi-banner-dark.png" alt="Support me on Ko-fi" draggable="false" decoding="sync" /></a>
        <span class="about-community-links">
          <a data-action="open-link" data-url="${esc(LINKS.discord)}" id="about-discord">Join the Discord</a>
          <a data-action="open-link" data-url="${esc(LINKS.repository)}" id="about-repository">Repository</a>
        </span>
        <span class="about-community-note">Nyxih is free and GPL-3.0-only. Tips are optional and unlock nothing.</span>
      </div>
      <span class="about-legal">Licence: GPL-3.0-only · <a data-action="open-link" data-url="${esc(LINKS.repository)}/blob/main/NOTICE.md" id="about-notices">Credits &amp; third-party notices</a> · <a data-action="open-link" data-url="${esc(LINKS.repository)}/blob/main/PRIVACY.md" id="about-privacy">Privacy</a></span>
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

      <section class="card appearance-card" id="appearance-card">
        ${appearanceHtml(theme, themeRoles, appearanceOpen)}
      </section>

      <section class="card" id="companion-card">
        <div class="card-head"><span class="eyebrow">Companion</span></div>
        <label class="check-row" for="show-lens" style="display:flex;align-items:center;gap:8px">
          <input type="checkbox" id="show-lens" ${settings.ui?.showLens !== false ? 'checked' : ''} />
          <span>Show the floating N icon</span>
        </label>
        <p class="muted small" style="margin:8px 0 0">
          Hide the N lens when you want a clean game screen. Use the
          <strong>Open / hide Companion</strong> hotkey${settings.hotkeys?.toggleVisibility ? ` (${esc(settings.hotkeys.toggleVisibility)})` : ''}
          or the tray icon to bring Companion back.
        </p>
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
        <div class="row-between" style="margin-top:10px">
          <div>
            <div>Select all stats by default</div>
            <div class="muted small">Tick every resolved stat filter when a price check opens, including rare and magic items (Exiled Exchange's defaultAllSelected behaviour).</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="default-all-selected" ${settings.trade.defaultAllSelected ? 'checked' : ''} />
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
        <p class="muted small" style="margin:8px 0 0">Press Change, then the keys. Home, End, PageUp, PageDown, Insert, Delete and arrow keys work without a modifier. If another Nyxih action already uses the combo, you will be asked to confirm; that action will be left "Not set". If another app owns it, it shows "already in use" — pick another.</p>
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
      installing: ['Installing…', 'Installing the update — Nyxih will start shortly.'],
      current: ['Check again', `You are up to date (v${current.currentVersion}).`],
      error: ['Try again', current.message || 'Update check failed.']
    };
    const [label, status] = labels[current.status] || ['Check for updates', current.message || ''];
    updateButton.textContent = label;
    updateButton.disabled = ['checking', 'downloading', 'installing', 'dev'].includes(current.status);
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

  // Theme cards + matte role customisation. The preload applies the resolved
  // variables on every state broadcast; the role controls keep a local draft
  // so the palette, slider and preview stay in step while saves are coalesced.
  const appearanceDetails = panel.querySelector('#appearance-disclosure');
  if (appearanceDetails) {
    appearanceDetails.addEventListener('toggle', () => {
      ctx.appearanceOpen = appearanceDetails.open;
    });
  }
  const activeThemeId = () => ThemeKit.normalizeThemeId(ctx.state?.settings?.ui?.theme);
  let roleThemeId = activeThemeId();
  let roleDraft = ThemeKit.normalizeThemeRoles(ctx.state?.settings?.ui?.themeRoles, roleThemeId);
  let roleSaveTimer = null;
  let pendingRoles = null;
  let roleSaveChain = Promise.resolve();

  const previewRoles = () => {
    const theme = ThemeKit.THEMES.find((entry) => entry.id === activeThemeId());
    if (!theme) return;
    const resolved = ThemeKit.resolveTheme(theme.id, roleDraft);
    for (const [name, value] of Object.entries(resolved.vars)) {
      document.documentElement.style.setProperty(name, value);
    }
  };

  const updateResetAll = () => {
    const button = panel.querySelector('#theme-roles-reset');
    const count = Object.keys(roleDraft).length;
    if (button) button.disabled = !count;
    const summary = panel.querySelector('[data-theme-customizer-summary]');
    if (summary) {
      summary.textContent = count
        ? `${count} custom role${count === 1 ? '' : 's'} · matte palette + intensity`
        : 'Matte palette + intensity for titles, text, buttons and highlights';
    }
  };

  const updateRoleRow = (key) => {
    const row = panel.querySelector(`.theme-role[data-role="${key}"]`);
    const theme = ThemeKit.THEMES.find((entry) => entry.id === roleThemeId);
    if (!row || !theme) return;
    const override = roleDraft[key];
    const defaultColor = theme.roles[key];
    const effective = override
      ? ThemeKit.mixHex(defaultColor, override.color, override.intensity / 100)
      : defaultColor;
    const chip = row.querySelector('[data-role-effective]');
    if (chip) chip.style.background = effective;
    const value = row.querySelector('[data-role-value]');
    if (value) value.textContent = override ? override.color : 'Theme default';
    const reset = row.querySelector('[data-role-reset]');
    if (reset) reset.disabled = !override;
    row.querySelectorAll('[data-role-color]').forEach((button) => {
      const selected = Boolean(override && override.color === button.dataset.color);
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    const defaultButton = row.querySelector('[data-role-default]');
    if (defaultButton) {
      defaultButton.classList.toggle('is-selected', !override);
      defaultButton.setAttribute('aria-pressed', String(!override));
    }
    const slider = row.querySelector('[data-role-intensity]');
    if (slider) {
      slider.disabled = !override;
      slider.value = String(override ? override.intensity : 100);
    }
    const output = row.querySelector('[data-role-output]');
    if (output) output.textContent = `${override ? override.intensity : 100}%`;
  };

  const saveRoles = async (roles) => {
    await ctx.save({ ui: { themeRoles: roles } });
  };

  const queueRoleSave = (immediate = false) => {
    pendingRoles = roleDraft;
    previewRoles();
    clearTimeout(roleSaveTimer);
    const run = () => {
      const latest = pendingRoles;
      pendingRoles = null;
      if (!latest) return;
      roleSaveChain = roleSaveChain
        .then(() => saveRoles(latest))
        .catch(() => {
          previewRoles();
        });
    };
    if (immediate) run();
    else roleSaveTimer = setTimeout(run, 80);
  };

  panel.querySelectorAll('[data-theme]').forEach((button) => {
    button.addEventListener('click', async () => {
      const nextTheme = ThemeKit.normalizeThemeId(button.dataset.theme);
      if (nextTheme === activeThemeId()) return;
      clearTimeout(roleSaveTimer);
      pendingRoles = null;
      await roleSaveChain.catch(() => {});
      await ctx.save({ ui: { theme: nextTheme, themeRoles: {} } });
      roleThemeId = nextTheme;
      roleDraft = {};
      ctx.render?.();
    });
  });

  panel.querySelectorAll('[data-role-color]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.roleColor;
      const color = button.dataset.color;
      const current = roleDraft[key];
      if (current && current.color === color) {
        delete roleDraft[key];
      } else {
        roleDraft = { ...roleDraft, [key]: { color, intensity: current ? current.intensity : 100 } };
      }
      updateRoleRow(key);
      updateResetAll();
      queueRoleSave(true);
    });
  });

  panel.querySelectorAll('[data-role-default]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.roleDefault;
      delete roleDraft[key];
      updateRoleRow(key);
      updateResetAll();
      queueRoleSave(true);
    });
  });

  panel.querySelectorAll('[data-role-reset]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.roleReset;
      delete roleDraft[key];
      updateRoleRow(key);
      updateResetAll();
      queueRoleSave(true);
    });
  });

  panel.querySelectorAll('[data-role-intensity]').forEach((input) => {
    input.addEventListener('input', () => {
      const key = input.dataset.roleIntensity;
      const current = roleDraft[key];
      if (!current) return;
      const intensity = Math.round(Math.max(0, Math.min(100, Number(input.value) || 0)));
      roleDraft = { ...roleDraft, [key]: { ...current, intensity } };
      updateRoleRow(key);
      updateResetAll();
      queueRoleSave(false);
    });
  });

  panel.querySelector('#theme-roles-reset')?.addEventListener('click', () => {
    roleDraft = {};
    ThemeKit.ROLES.forEach((role) => updateRoleRow(role.key));
    updateResetAll();
    queueRoleSave(true);
    const customizer = panel.querySelector('#theme-customizer');
    if (customizer) customizer.open = false;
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

  const defaultAllSelected = panel.querySelector('#default-all-selected');
  if (defaultAllSelected) {
    defaultAllSelected.addEventListener('change', () =>
      ctx.save({ trade: { defaultAllSelected: defaultAllSelected.checked } })
    );
  }

  const showLens = panel.querySelector('#show-lens');
  if (showLens) {
    showLens.addEventListener('change', () => ctx.save({ ui: { showLens: showLens.checked } }));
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
