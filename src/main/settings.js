'use strict';

/**
 * Settings store.
 *
 * Lives in %APPDATA%/Nyxih/settings.json — never next to the executable, because
 * Program Files is read-only and the app may be packed into an asar archive.
 * Writes are atomic (tmp file + rename) so a crash mid-write cannot corrupt the
 * user's configuration.
 */

const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { defaultGameProfileForLogs } = require('./game/identity');
const { normalizeCharacterEntry } = require('./game/character-roster');
const ThemeKit = require('../shared/themes.js');

const DEFAULTS = {
  gameProfile: 'poe1',
  // Automatic profile follows the running game; choosing PoE 1/PoE 2 in
  // Settings turns this off so the user's choice is never overwritten.
  gameProfileAuto: true,
  clientLogPath: '',
  libraryPath: '',
  hotkeys: {
    toggleClickThrough: 'Control+Shift+Space',
    toggleVisibility: 'Control+Shift+H',
    refresh: 'Control+Shift+R',
    priceCheck: 'Alt+Q',
    compareItems: 'Alt+E',
    screenCheck: 'Alt+S',
    regexSearch: 'Alt+G',
  tradeSearch: 'Control+Shift+F',
  toggleGuide: 'Control+Shift+G',
  timerInstant: 'Alt+T',
  timerOpen: 'Control+Shift+T',
  openBuilds: 'Alt+B',
  openAtlas: 'Alt+A',
  atlasViewer: 'Alt+Shift+A'
  },
  // User-defined global hotkeys that send a chat command to the game.
  // Seeded examples: users can edit or remove them, and add their own.
  customHotkeys: [
    { id: 'default-hideout', name: 'Hideout', command: '/hideout', accelerator: 'Alt+H' },
    { id: 'default-remaining', name: 'Remaining monsters', command: '/remaining', accelerator: 'Alt+R' },
    { id: 'default-played', name: 'Time played', command: '/played', accelerator: 'Alt+P' }
  ],
  // Companion panel behaviour. closeOnClickAway: clicking in the game hides it.
  companion: { closeOnClickAway: true, tasksPinned: false },
  // Pinned mini task panel position (per machine).
  tasks: { x: null, y: null },
  // Standalone Nyxih Mini timer window position.
  miniTimer: { x: null, y: null },
  // Native trade-search window position.
  searchWindow: { x: null, y: null, width: 1400, height: 900 },
  rapidBuy: { x: null, y: null, width: 500, height: null },
  marketWindow: { x: null, y: null, width: 1060, height: 760 },
  servicesWindow: { x: null, y: null, width: 1180, height: 820 },
  warAtlasWindow: { x: null, y: null, width: 1280, height: 860 },
  buildsWindow: { x: null, y: null, width: 1180, height: 800 },
  atlasWindow: { x: null, y: null, width: 1360, height: 880 },
  atlasViewerWindow: { x: null, y: null, width: 430, height: 560 },
  marketFavorites: { x: null, y: null, width: 250, height: 260 },
  regexBuilder: { x: null, y: null, width: 980, height: 700 },
  compare: { x: null, y: null, width: 940, height: 760 },
  // Price popup, note editor and regex palette remember their last screen position.
  price: { x: null, y: null },
  regexPalette: { x: null, y: null, width: 440, height: 440 },
  note: { x: null, y: null, width: 680, height: 620 },
  window: { width: 420, height: 780, x: null, y: null },
  // Where the always-visible lens button sits. Per-machine, per-user.
  icon: { x: null, y: null },
  // Compact Live Search popup position and its two switches.
  livePopup: { x: null, y: null },
  liveSearch: { sound: true, popup: true },
  // Services identity (token lives encrypted in services-token.bin, never here).
  // `profile` mirrors the backend user plus the local-only level.
  services: {
    baseUrl: '',
    // Characters saved from Client.txt level-ups and manual first-link entry.
    // `activeCharacter` is '' for Auto (latest Client.txt level-up).
    characters: [],
    activeCharacter: '',
    profile: {
      displayName: '',
      poeCharacter: '',
      contactDiscord: '',
      contactIgn: '',
      showLevel: true,
      level: null
    }
  },
  ui: { notes: '', lastView: 'mini', theme: ThemeKit.DEFAULT_THEME, themeRoles: {}, lensPlacement: 1, showLens: true },
  // Quest ids the player has ticked off, per game. Survives restarts.
  progress: { poe1: {}, poe2: {} },
  trade: {
    league: '',
    game: '',
    leagues: { poe1: '', poe2: '' },
    restoreClipboard: true,
    hideOnBlur: true,
    defaultAllSelected: false,
    layout: 'split'
  },
  updates: { manifestUrl: '', checkedAt: null }
};

const GAMES = new Set(['poe1', 'poe2']);

/** Paths worth probing per game, in order of likelihood. */
const LOG_CANDIDATES = {
  poe2: [
    'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt',
    'C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2\\logs\\Client.txt',
    'C:\\Program Files\\Grinding Gear Games\\Path of Exile 2\\logs\\Client.txt',
    'D:\\SteamLibrary\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt',
    'E:\\SteamLibrary\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt'
  ],
  poe1: [
    'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile\\logs\\Client.txt',
    'C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile\\logs\\Client.txt',
    'C:\\Program Files\\Grinding Gear Games\\Path of Exile\\logs\\Client.txt',
    'D:\\SteamLibrary\\steamapps\\common\\Path of Exile\\logs\\Client.txt',
    'E:\\SteamLibrary\\steamapps\\common\\Path of Exile\\logs\\Client.txt'
  ]
};

let cache = null;
let filePath = null;
let steamRootsCache = null;
let standaloneRootsCache = null;

function settingsPath() {
  if (!filePath) filePath = path.join(app.getPath('userData'), 'settings.json');
  return filePath;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/** Shallow-per-section merge: stored values win, unknown keys are dropped. */
function merge(base, patch) {
  const out = clone(base);
  for (const [key, value] of Object.entries(patch || {})) {
    if (!(key in out)) continue;
    const current = out[key];
    if (current && typeof current === 'object' && !Array.isArray(current) && value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        if (!(k in current)) continue;
        if (
          key === 'services' &&
          k === 'profile' &&
          current.profile &&
          typeof current.profile === 'object' &&
          v &&
          typeof v === 'object'
        ) {
          // The Services profile is patched field-by-field (e.g. level only).
          // Only known fields survive: removed legacy keys are dropped on load.
          const nextProfile = { ...current.profile };
          for (const [field, fieldValue] of Object.entries(v)) {
            if (field in nextProfile) nextProfile[field] = fieldValue;
          }
          current.profile = nextProfile;
        } else if (key === 'ui' && k === 'themeRoles') {
          // Role overrides are replaced wholesale so an empty object clears all
          // custom role colours instead of leaving stale per-role keys behind.
          current[k] = v;
        } else {
          current[k] = v;
        }
      }
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** Coerce a patch into something safe to persist. Unknown keys are ignored. */
function sanitize(patch) {
  const clean = {};
  if (!patch || typeof patch !== 'object') return clean;

  if (GAMES.has(patch.gameProfile)) clean.gameProfile = patch.gameProfile;
  if (typeof patch.gameProfileAuto === 'boolean') clean.gameProfileAuto = patch.gameProfileAuto;

  if (typeof patch.clientLogPath === 'string' && patch.clientLogPath.length <= 4096) {
    clean.clientLogPath = patch.clientLogPath;
  }

  if (typeof patch.libraryPath === 'string') {
    const libraryPath = patch.libraryPath.trim().slice(0, 4096);
    if (!libraryPath || path.isAbsolute(libraryPath)) clean.libraryPath = libraryPath;
  }

  if (patch.hotkeys && typeof patch.hotkeys === 'object') {
    const hotkeys = {};
    for (const key of Object.keys(DEFAULTS.hotkeys)) {
      const value = patch.hotkeys[key];
      if (typeof value === 'string' && (value === '' || /^[A-Za-z0-9+]{1,64}$/.test(value))) hotkeys[key] = value;
    }
    if (Object.keys(hotkeys).length) clean.hotkeys = hotkeys;
  }

  if (Array.isArray(patch.customHotkeys)) {
    const entries = [];
    for (const source of patch.customHotkeys.slice(0, 20)) {
      if (!source || typeof source !== 'object') continue;
      const id = typeof source.id === 'string' && /^[A-Za-z0-9_-]{1,48}$/.test(source.id) ? source.id : '';
      const name = typeof source.name === 'string' ? source.name.trim().slice(0, 40) : '';
      const command = typeof source.command === 'string'
        ? source.command.replace(/[\r\n]+/g, ' ').trim().slice(0, 240)
        : '';
      const accelerator = typeof source.accelerator === 'string' && /^[A-Za-z0-9+]{1,64}$/.test(source.accelerator)
        ? source.accelerator
        : '';
      if (!id || !name || !command) continue;
      entries.push({ id, name, command, accelerator });
    }
    clean.customHotkeys = entries;
  }

  if (patch.companion && typeof patch.companion === 'object') {
    const companion = {};
    if (typeof patch.companion.closeOnClickAway === 'boolean') {
      companion.closeOnClickAway = patch.companion.closeOnClickAway;
    }
    if (typeof patch.companion.tasksPinned === 'boolean') {
      companion.tasksPinned = patch.companion.tasksPinned;
    }
    if (Object.keys(companion).length) clean.companion = companion;
  }

  if (patch.tasks && typeof patch.tasks === 'object') {
    const tasks = {};
    for (const key of ['x', 'y']) {
      const value = patch.tasks[key];
      if (typeof value === 'number' && Number.isFinite(value)) tasks[key] = Math.round(value);
    }
    if (Object.keys(tasks).length) clean.tasks = tasks;
  }

  if (patch.price && typeof patch.price === 'object') {
    const price = {};
    for (const key of ['x', 'y']) {
      const value = patch.price[key];
      if (typeof value === 'number' && Number.isFinite(value)) price[key] = Math.round(value);
    }
    if (Object.keys(price).length) clean.price = price;
  }

  if (patch.regexPalette && typeof patch.regexPalette === 'object') {
    const regexPalette = {};
    for (const key of ['x', 'y', 'width', 'height']) {
      const value = patch.regexPalette[key];
      if (typeof value === 'number' && Number.isFinite(value)) regexPalette[key] = Math.round(value);
    }
    if (Object.keys(regexPalette).length) clean.regexPalette = regexPalette;
  }

  if (patch.note && typeof patch.note === 'object') {
    const note = {};
    for (const key of ['x', 'y', 'width', 'height']) {
      const value = patch.note[key];
      if (typeof value === 'number' && Number.isFinite(value)) note[key] = Math.round(value);
    }
    if (Object.keys(note).length) clean.note = note;
  }

  if (patch.ui && typeof patch.ui === 'object') {
    const ui = {};
    if (typeof patch.ui.notes === 'string') ui.notes = patch.ui.notes.slice(0, 200_000);
    if (['feed', 'regex', 'notes', 'mini', 'planning', 'stopwatch', 'mini-categories', 'mini-runs', 'market', 'custom-hotkeys', 'settings'].includes(patch.ui.lastView)) {
      ui.lastView = patch.ui.lastView;
    }
    if (ThemeKit.THEME_IDS.includes(patch.ui.theme)) {
      ui.theme = patch.ui.theme;
    }
    if (patch.ui.themeRoles && typeof patch.ui.themeRoles === 'object' && !Array.isArray(patch.ui.themeRoles)) {
      const roles = {};
      for (const role of ThemeKit.ROLES) {
        const entry = patch.ui.themeRoles[role.key];
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const color = String(entry.color || '').trim().toLowerCase();
        if (!/^#[0-9a-f]{6}$/.test(color)) continue;
        const intensity = Number.isFinite(Number(entry.intensity))
          ? Math.round(Math.max(0, Math.min(100, Number(entry.intensity))))
          : 100;
        roles[role.key] = { color, intensity };
      }
      ui.themeRoles = roles;
    }
    if (Number.isFinite(patch.ui.lensPlacement)) ui.lensPlacement = Math.round(patch.ui.lensPlacement);
    if (typeof patch.ui.showLens === 'boolean') ui.showLens = patch.ui.showLens;
    if (Object.keys(ui).length) clean.ui = ui;
  }

  if (patch.progress && typeof patch.progress === 'object') {
    const progress = {};
    for (const game of ['poe1', 'poe2']) {
      const source = patch.progress[game];
      if (!source || typeof source !== 'object') continue;
      const clean = {};
      for (const [id, value] of Object.entries(source).slice(0, 600)) {
        if (typeof value === 'boolean' && id.length <= 90) clean[id] = value;
      }
      progress[game] = clean;
    }
    if (Object.keys(progress).length) clean.progress = progress;
  }

  if (patch.trade && typeof patch.trade === 'object') {
    const trade = {};
    if (typeof patch.trade.league === 'string' && patch.trade.league.length <= 64) trade.league = patch.trade.league;
    if (GAMES.has(patch.trade.game)) trade.game = patch.trade.game;
    if (patch.trade.leagues && typeof patch.trade.leagues === 'object') {
      const leagues = {};
      for (const game of ['poe1', 'poe2']) {
        const value = patch.trade.leagues[game];
        if (typeof value === 'string' && value.length <= 64) leagues[game] = value;
      }
      if (Object.keys(leagues).length) trade.leagues = leagues;
    }
  if (typeof patch.trade.restoreClipboard === 'boolean') trade.restoreClipboard = patch.trade.restoreClipboard;
  if (typeof patch.trade.hideOnBlur === 'boolean') trade.hideOnBlur = patch.trade.hideOnBlur;
  if (patch.trade.layout === 'split' || patch.trade.layout === 'stacked') trade.layout = patch.trade.layout;
  if (Object.keys(trade).length) clean.trade = trade;
  }

  if (patch.window && typeof patch.window === 'object') {
    const win = {};
    for (const key of ['width', 'height', 'x', 'y']) {
      const value = patch.window[key];
      if (typeof value === 'number' && Number.isFinite(value)) win[key] = Math.round(value);
    }
    if (Object.keys(win).length) clean.window = win;
  }

  if (patch.icon && typeof patch.icon === 'object') {
    const icon = {};
    for (const key of ['x', 'y']) {
      const value = patch.icon[key];
      if (typeof value === 'number' && Number.isFinite(value)) icon[key] = Math.round(value);
    }
    if (Object.keys(icon).length) clean.icon = icon;
  }

  // These windows persist bounds too; without explicit branches the values are
  // written by main.js but silently discarded here.
  for (const [section, fields] of Object.entries({
    miniTimer: ['x', 'y'],
    searchWindow: ['x', 'y', 'width', 'height'],
    rapidBuy: ['x', 'y', 'width', 'height'],
    marketWindow: ['x', 'y', 'width', 'height'],
    servicesWindow: ['x', 'y', 'width', 'height'],
    warAtlasWindow: ['x', 'y', 'width', 'height'],
    buildsWindow: ['x', 'y', 'width', 'height'],
    marketFavorites: ['x', 'y', 'width', 'height'],
    compare: ['x', 'y', 'width', 'height'],
    regexBuilder: ['x', 'y', 'width', 'height'],
    livePopup: ['x', 'y']
  })) {
    if (!patch[section] || typeof patch[section] !== 'object') continue;
    const bounds = {};
    for (const key of fields) {
      const value = patch[section][key];
      if (typeof value === 'number' && Number.isFinite(value)) bounds[key] = Math.round(value);
    }
    if (Object.keys(bounds).length) clean[section] = bounds;
  }

  if (patch.liveSearch && typeof patch.liveSearch === 'object') {
    const liveSearch = {};
    if (typeof patch.liveSearch.sound === 'boolean') liveSearch.sound = patch.liveSearch.sound;
    if (typeof patch.liveSearch.popup === 'boolean') liveSearch.popup = patch.liveSearch.popup;
    if (Object.keys(liveSearch).length) clean.liveSearch = liveSearch;
  }

  if (patch.services && typeof patch.services === 'object') {
    const services = {};
    if (typeof patch.services.baseUrl === 'string') {
      const baseUrl = patch.services.baseUrl.trim().replace(/\/+$/, '');
      if (!baseUrl || (/^https?:\/\/[^\s]{1,290}$/i.test(baseUrl) && baseUrl.length <= 300)) {
        services.baseUrl = baseUrl;
      }
    }
    if (patch.services.profile && typeof patch.services.profile === 'object') {
      const source = patch.services.profile;
      const profile = {};
      if (typeof source.displayName === 'string') profile.displayName = source.displayName.trim().slice(0, 80);
      if (typeof source.poeCharacter === 'string') profile.poeCharacter = source.poeCharacter.trim().slice(0, 32);
      if (typeof source.contactDiscord === 'string') {
        profile.contactDiscord = source.contactDiscord.trim().slice(0, 48);
      }
      if (typeof source.contactIgn === 'string') profile.contactIgn = source.contactIgn.trim().slice(0, 32);
      if (typeof source.showLevel === 'boolean') profile.showLevel = source.showLevel;
      if ('level' in source) {
        if (source.level === null || source.level === undefined || source.level === '') {
          profile.level = null;
        } else {
          const level = Number(source.level);
          if (Number.isInteger(level) && level >= 1 && level <= 100) profile.level = level;
        }
      }
      if (Object.keys(profile).length) services.profile = profile;
    }
    if (Array.isArray(patch.services.characters)) {
      const characters = [];
      for (const entry of patch.services.characters.slice(0, 100)) {
        const clean = normalizeCharacterEntry(entry);
        if (clean) characters.push(clean);
      }
      services.characters = characters;
    }
    if (typeof patch.services.activeCharacter === 'string') {
      services.activeCharacter = patch.services.activeCharacter.trim().slice(0, 32);
    }
    if (Object.keys(services).length) clean.services = services;
  }

  return clean;
}

/** Pick the newest existing file from candidates; the active install writes logs. */
function pickNewestFile(candidates) {
  let newest = '';
  let newestAt = -1;
  for (const candidate of candidates) {
    try {
      const stat = fs.statSync(candidate);
      if (!stat.isFile()) continue;
      const at = stat.mtimeMs || 0;
      if (at > newestAt) {
        newestAt = at;
        newest = candidate;
      }
    } catch {
      /* unreadable drive, keep probing */
    }
  }
  return newest;
}

function probeLogPaths(game = 'poe1') {
  const folder = game === 'poe2' ? 'Path of Exile 2' : 'Path of Exile';
  const candidates = new Set(LOG_CANDIDATES[game] || []);
  // Standalone clients can live on any drive and outside the default GGG
  // folder. Probe the usual standalone placements on every fixed drive so a
  // non-Steam install is found even before its window/process is inspected.
  const drives = [];
  for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
    try {
      if (fs.existsSync(`${letter}:\\`)) drives.push(letter);
    } catch {
      /* unreadable drive letter */
    }
  }
  for (const drive of drives) {
    for (const base of [
      `${drive}:\\`,
      `${drive}:\\Program Files (x86)\\Grinding Gear Games`,
      `${drive}:\\Program Files\\Grinding Gear Games`,
      `${drive}:\\Grinding Gear Games`,
      `${drive}:\\Games\\Path of Exile 2`,
      `${drive}:\\Games\\Path of Exile`,
      `${drive}:\\Games\\Grinding Gear Games`,
      `${drive}:\\Games`,
      `${drive}:\\Epic Games`,
      `${drive}:\\Program Files\\Epic Games`,
      `${drive}:\\Program Files (x86)\\Epic Games`,
      `${drive}:\\SteamLibrary\\steamapps\\common`,
      `${drive}:\\Steam\\steamapps\\common`
    ]) {
      candidates.add(path.join(base, folder, 'logs', 'Client.txt'));
    }
  }
  for (const root of standaloneRoots()) {
    candidates.add(path.join(root, 'logs', 'Client.txt'));
    candidates.add(path.join(root, folder, 'logs', 'Client.txt'));
  }
  // Steam can keep games in libraries outside the default folder. Read them so
  // a second drive/install is found too.
  for (const steamRoot of steamRoots()) {
    try {
      const vdf = fs.readFileSync(path.join(steamRoot, 'steamapps', 'libraryfolders.vdf'), 'utf8');
      for (const match of vdf.matchAll(/"path"\s+"([^"]+)"/gi)) {
        const library = String(match[1] || '').replace(/\\\\/g, '\\');
        if (library) candidates.add(path.join(library, 'steamapps', 'common', folder, 'logs', 'Client.txt'));
      }
    } catch {
      /* Steam may not be installed; other candidates still cover the usual paths */
    }
  }
  // Multiple installs can exist (Steam + standalone). The active install writes
  // the newest Client.txt; the old "first existing path" rule could silently
  // tail a stale log from an unused install.
  return pickNewestFile(candidates);
}

/**
 * Install locations Windows knows for a standalone Path of Exile install.
 * The uninstall registry entries usually carry the install folder; they are
 * queried once and only used as extra Client.txt candidates.
 */
function standaloneRoots() {
  if (standaloneRootsCache) return standaloneRootsCache;
  const roots = new Set();
  if (process.platform === 'win32') {
    for (const key of [
      'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
    ]) {
      try {
        const out = execFileSync('reg', ['query', key, '/s', '/f', 'Path of Exile', '/d'], {
          encoding: 'utf8',
          timeout: 2500,
          windowsHide: true
        });
        for (const line of out.split(/\r?\n/)) {
          const match = /InstallLocation\s+REG_SZ\s+(.+?)\s*$/i.exec(line);
          if (match && match[1]) roots.add(match[1].trim().replace(/"/g, ''));
        }
      } catch {
        /* missing key, no standalone install, or reg unavailable */
      }
    }
    // App Paths knows the running/installed exe even when no uninstall entry
    // carries an InstallLocation (common for non-Steam / manually extracted
    // GGG installs).
    for (const exeName of ['PathOfExile.exe', 'PathOfExile2.exe']) {
      for (const hive of ['HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths', 'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\App Paths']) {
        try {
          const out = execFileSync('reg', ['query', `${hive}\\${exeName}`, '/ve'], {
            encoding: 'utf8',
            timeout: 1200,
            windowsHide: true
          });
          const match = /REG_SZ\s+(.+?)\s*$/m.exec(out);
          if (match && match[1]) roots.add(path.dirname(match[1].trim().replace(/"/g, '')));
        } catch {
          /* no App Paths entry */
        }
      }
    }
    // Epic / launcher manifests carry InstallLocation too.
    try {
      const manifestDir = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
      for (const file of fs.readdirSync(manifestDir)) {
        if (!file.toLowerCase().endsWith('.item')) continue;
        try {
          const item = JSON.parse(fs.readFileSync(path.join(manifestDir, file), 'utf8'));
          if (item.InstallLocation && /path of exile/i.test(String(item.InstallLocation))) {
            roots.add(String(item.InstallLocation));
          }
        } catch {
          /* malformed manifest */
        }
      }
    } catch {
      /* Epic not installed */
    }
  }
  standaloneRootsCache = [...roots];
  return standaloneRootsCache;
}

/**
 * Steam may be installed outside the two default folders. The registry still
 * knows its root, so read it once (and fall back to the defaults).
 */
function steamRoots() {
  if (steamRootsCache) return steamRootsCache;
  const roots = new Set(['C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam']);
  if (process.platform === 'win32') {
    for (const [key, valueName] of [
      ['HKCU\\Software\\Valve\\Steam', 'SteamPath'],
      ['HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath']
    ]) {
      try {
        const out = execFileSync('reg', ['query', key, '/v', valueName], {
          encoding: 'utf8',
          timeout: 1200,
          windowsHide: true
        });
        const match = /REG_SZ\s+(.+?)\s*$/m.exec(out);
        if (match && match[1]) roots.add(match[1].trim().replace(/\//g, '\\').replace(/\\+$/, ''));
      } catch {
        /* no registry entry or reg unavailable */
      }
    }
  }
  steamRootsCache = [...roots];
  return steamRootsCache;
}

/**
 * Which game a log path belongs to, from the install folder name.
 * Returns null for custom paths so a hand-picked file is never overridden.
 */
function gameOfPath(filePath) {
  const lower = String(filePath || '').toLowerCase();
  if (!lower) return null;
  if (lower.includes('path of exile 2')) return 'poe2';
  if (lower.includes('path of exile')) return 'poe1';
  return null;
}

function load() {
  if (cache) return cache;
  let stored = {};
  let existed = false;
  try {
    stored = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    existed = true;
  } catch {
    stored = {};
  }
  cache = merge(DEFAULTS, stored);
  // Legacy selections: Ivory/light -> Samaritan, old custom colour -> Nyxih Blue.
  cache.ui.theme = ThemeKit.migrateThemeId(cache.ui?.theme);
  cache.ui.themeRoles = ThemeKit.normalizeThemeRoles(cache.ui?.themeRoles, cache.ui.theme);
  delete cache.ui.customColor;
  if (!existed) {
    // A brand-new install used to start on PoE1 even when only the PoE2 client
    // was installed. Pick the only installed game's log instead.
    const poe1Path = probeLogPaths('poe1');
    const poe2Path = probeLogPaths('poe2');
    cache.gameProfile = defaultGameProfileForLogs({ poe1Path, poe2Path });
    cache.clientLogPath = probeLogPaths(cache.gameProfile);
  } else if (!cache.clientLogPath) {
    cache.clientLogPath = probeLogPaths(cache.gameProfile);
  }
  // Materialise the defaults on first launch so the file is there to look at.
  if (!existed) save();
  return cache;
}

function get() {
  return load();
}

function save() {
  const target = settingsPath();
  const tmp = `${target}.tmp`;
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf8');
    fs.renameSync(tmp, target);
    return true;
  } catch (error) {
    console.error('[nyxih] could not persist settings:', error.message);
    return false;
  }
}

function update(patch) {
  const clean = sanitize(patch);
  const previous = load();
  cache = merge(previous, clean);

  // Switching theme resets custom role colours unless the same save supplied
  // them explicitly; role colours belong to the palette of the active theme.
  const themeChanged = previous.ui?.theme !== cache.ui?.theme;
  const rolesProvided = Boolean(patch && patch.ui && Object.prototype.hasOwnProperty.call(patch.ui, 'themeRoles'));
  if (themeChanged && !rolesProvided) cache.ui.themeRoles = {};
  cache.ui.theme = ThemeKit.migrateThemeId(cache.ui?.theme);
  cache.ui.themeRoles = ThemeKit.normalizeThemeRoles(cache.ui?.themeRoles, cache.ui.theme);

  // Leagues are per game; never carry a PoE1 league into PoE2 or vice versa.
  if (previous.gameProfile !== cache.gameProfile) cache.trade.league = '';

  // Switching game profile should not leave the other game's log wired up.
  const detected = gameOfPath(cache.clientLogPath);
  if (detected && detected !== cache.gameProfile) {
    const probed = probeLogPaths(cache.gameProfile);
    if (probed) cache.clientLogPath = probed;
    else cache.clientLogPath = '';
  }

  save();
  return cache;
}

function reset() {
  cache = clone(DEFAULTS);
  cache.clientLogPath = probeLogPaths(cache.gameProfile);
  save();
  return cache;
}

module.exports = {
  DEFAULTS,
  get,
  update,
  reset,
  save,
  sanitize,
  settingsPath,
  probeLogPaths,
  steamRoots,
  pickNewestFile,
  gameOfPath
};
