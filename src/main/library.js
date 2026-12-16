'use strict';

/**
 * User-authored companion files.
 *
 * Plain files under a single library root:
 *   Notes/<name>.txt
 *   Regex/<name>.json
 *
 * The default root is Documents/Nyxih, and the user can point it elsewhere from
 * Settings. Existing files from the old %APPDATA%/Nyxih location are copied on
 * the first default run; they are never deleted.
 */

const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

const watchers = new Map();
let rootPath = null;

const KINDS = {
  notes: { dir: 'Notes', extension: '.txt', json: false },
  regex: { dir: 'Regex', extension: '.json', json: true }
};
const REGEX_CATEGORIES_FILE = '.nyxih-categories.json';

function config(kind) {
  const entry = KINDS[kind];
  if (!entry) throw new Error('unknown library kind');
  return entry;
}

function folder(kind) {
  const entry = config(kind);
  const dir = path.join(rootPath || path.join(app.getPath('documents'), 'Nyxih'), entry.dir);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function root() {
  return rootPath || path.join(app.getPath('documents'), 'Nyxih');
}

function copyLegacy(kind) {
  const entry = config(kind);
  const legacy = path.join(app.getPath('userData'), entry.dir);
  if (!fs.existsSync(legacy)) return;
  const target = folder(kind);
  if (fs.existsSync(target) && fs.readdirSync(target).length) return;
  fs.mkdirSync(target, { recursive: true });
  for (const file of fs.readdirSync(legacy)) {
    if (!file.toLowerCase().endsWith(entry.extension)) continue;
    try {
      fs.copyFileSync(path.join(legacy, file), path.join(target, file));
    } catch {
      /* a hand-broken file must not stop the rest of the copy */
    }
  }
}

function stopWatching() {
  for (const watcher of watchers.values()) {
    try {
      watcher.close();
    } catch {
      /* already gone */
    }
  }
  watchers.clear();
}

/**
 * Point the library at a folder. An empty path means Documents/Nyxih.
 * Legacy AppData files are copied only for that default, never for a custom
 * folder the user explicitly picked.
 */
function configure(nextPath, { migrateLegacy = false } = {}) {
  const requested = String(nextPath || '').trim();
  const next = requested ? path.resolve(requested) : path.join(app.getPath('documents'), 'Nyxih');
  fs.mkdirSync(next, { recursive: true });
  rootPath = next;
  stopWatching();
  if (migrateLegacy) {
    for (const kind of Object.keys(KINDS)) copyLegacy(kind);
  }
  return rootPath;
}

function safeBase(value, fallback) {
  const base = String(value || '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 80)
    .trim();
  return base || fallback;
}

function idFromName(value) {
  return String(value || '').replace(/[\\/]/g, '').trim();
}

function cleanRegexCategory(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

function sameRegexCategory(a, b) {
  return cleanRegexCategory(a).toLowerCase() === cleanRegexCategory(b).toLowerCase();
}

function regexCategoryManifestPath() {
  return path.join(folder('regex'), REGEX_CATEGORIES_FILE);
}

function readRegexCategoryManifest() {
  try {
    const payload = JSON.parse(fs.readFileSync(regexCategoryManifestPath(), 'utf8'));
    const raw = Array.isArray(payload?.categories) ? payload.categories : [];
    const categories = [];
    for (const value of raw) {
      const name = cleanRegexCategory(value);
      if (name && !categories.some((entry) => sameRegexCategory(entry, name))) categories.push(name);
    }
    return categories;
  } catch {
    return [];
  }
}

function writeRegexCategoryManifest(categories) {
  const clean = [];
  for (const value of categories || []) {
    const name = cleanRegexCategory(value);
    if (name && !clean.some((entry) => sameRegexCategory(entry, name))) clean.push(name);
  }
  fs.writeFileSync(regexCategoryManifestPath(), JSON.stringify({ version: 1, categories: clean }, null, 2), 'utf8');
  return clean;
}

/**
 * Categories in display order: the saved category order first, then any
 * category found on a hand-edited regex file that is not in the manifest yet.
 */
function regexCategories() {
  const categories = readRegexCategoryManifest();
  for (const item of list('regex')) {
    const name = cleanRegexCategory(item.category);
    if (name && !categories.some((entry) => sameRegexCategory(entry, name))) categories.push(name);
  }
  return categories;
}

function rewriteRegexFileCategories(matches, nextCategory) {
  const dir = folder('regex');
  let changed = 0;
  for (const file of fs.readdirSync(dir)) {
    if (file.startsWith('.') || !file.toLowerCase().endsWith('.json')) continue;
    const full = path.join(dir, file);
    let payload = null;
    try {
      payload = JSON.parse(fs.readFileSync(full, 'utf8'));
    } catch {
      continue;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) continue;
    if (!matches(cleanRegexCategory(payload.category))) continue;
    if (nextCategory) payload.category = nextCategory;
    else delete payload.category;
    if (typeof payload.name !== 'string' || !payload.name) payload.name = file.replace(/\.json$/i, '');
    if (typeof payload.code !== 'string') payload.code = String(payload.code ?? '');
    fs.writeFileSync(full, JSON.stringify(payload, null, 2), 'utf8');
    changed += 1;
  }
  return changed;
}

function uniquePath(dir, extension, base, ignoreId = null) {
  let candidate = `${base}${extension}`;
  let index = 2;
  while (fs.existsSync(path.join(dir, candidate)) && candidate !== ignoreId) {
    candidate = `${base} (${index})${extension}`;
    index += 1;
  }
  return candidate;
}

function readEntry(kind, dir, file) {
  const full = path.join(dir, file);
  const stat = fs.statSync(full);
  if (!stat.isFile()) return null;

  if (kind === 'regex') {
    let payload = {};
    try {
      payload = JSON.parse(fs.readFileSync(full, 'utf8'));
    } catch {
      /* a hand-edited file should still be recoverable */
    }
    return {
      id: file,
      name: String(payload.name || file.replace(/\.json$/i, '')),
      body: String(payload.code || ''),
      category: cleanRegexCategory(payload.category),
      updated: stat.mtimeMs
    };
  }

  return {
    id: file,
    name: file.replace(/\.txt$/i, ''),
    body: fs.readFileSync(full, 'utf8'),
    updated: stat.mtimeMs
  };
}

function list(kind) {
  const entry = config(kind);
  const dir = folder(kind);
  const items = [];
  for (const file of fs.readdirSync(dir)) {
    if (file.startsWith('.')) continue;
    if (!file.toLowerCase().endsWith(entry.extension)) continue;
    try {
      const item = readEntry(kind, dir, file);
      if (item) items.push(item);
    } catch {
      /* skip unreadable/hand-broken files */
    }
  }
  return items.sort((a, b) => b.updated - a.updated);
}

function save(kind, payload = {}) {
  const entry = config(kind);
  const dir = folder(kind);
  const requestedId = idFromName(payload.id);
  const fallback = kind === 'notes' ? 'Note' : 'Regex';
  const base = safeBase(payload.name, fallback);
  const body = String(payload.body ?? '');
  if (body.length > 2 * 1024 * 1024) throw new Error('file is too large');

  const existing = requestedId && fs.existsSync(path.join(dir, requestedId)) ? requestedId : null;
  let target = existing ? uniquePath(dir, entry.extension, base, existing) : uniquePath(dir, entry.extension, base);

  let category = '';
  if (kind === 'regex') {
    const requested = cleanRegexCategory(payload.category);
    if (requested) {
      const known = regexCategories();
      const existingCategory = known.find((entry) => sameRegexCategory(entry, requested));
      category = existingCategory || requested;
      if (!existingCategory) {
        const manifest = readRegexCategoryManifest();
        if (!manifest.some((entry) => sameRegexCategory(entry, category))) {
          manifest.push(category);
          writeRegexCategoryManifest(manifest);
        }
      }
    }
  }

  if (existing && target !== existing) {
    fs.renameSync(path.join(dir, existing), path.join(dir, target));
  }
  const full = path.join(dir, target);
  if (entry.json) {
    const record = { name: base, code: body };
    if (category) record.category = category;
    fs.writeFileSync(full, JSON.stringify(record, null, 2), 'utf8');
  } else {
    fs.writeFileSync(full, body, 'utf8');
  }

  return readEntry(kind, dir, target);
}

function remove(kind, id) {
  const entry = config(kind);
  const dir = folder(kind);
  const file = idFromName(id);
  if (file.startsWith('.')) return false;
  if (!file || !file.toLowerCase().endsWith(entry.extension)) return false;
  const full = path.join(dir, file);
  if (!full.startsWith(dir + path.sep)) return false;
  if (!fs.existsSync(full)) return false;
  fs.unlinkSync(full);
  return true;
}

/**
 * Watch a library folder so files added, edited, renamed or deleted outside Nyxih
 * show up in the companion too. Debounced because editors often write twice.
 */
function watch(kind, onChange) {
  const dir = folder(kind);
  if (watchers.has(kind)) return;
  try {
    let timer = null;
    const watcher = fs.watch(dir, { persistent: false }, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        try {
          onChange?.(kind);
        } catch {
          /* a closed window must not kill the watcher */
        }
      }, 250);
    });
    watcher.on('error', () => {
      watchers.delete(kind);
    });
    watchers.set(kind, watcher);
  } catch {
    /* watching is an enhancement; the manual refresh still works */
  }
}

function saveRegexCategory(payload = {}) {
  const name = cleanRegexCategory(payload.name);
  if (!name) throw new Error('Enter a category name.');
  const oldNameInput = cleanRegexCategory(payload.oldName);
  const current = regexCategories();

  if (oldNameInput) {
    const oldName = current.find((entry) => sameRegexCategory(entry, oldNameInput));
    if (!oldName) throw new Error('That category no longer exists.');
    const conflict = current.find((entry) => !sameRegexCategory(entry, oldName) && sameRegexCategory(entry, name));
    if (conflict) throw new Error('A category with that name already exists.');
    const manifest = readRegexCategoryManifest();
    const index = manifest.findIndex((entry) => sameRegexCategory(entry, oldName));
    if (index >= 0) manifest[index] = name;
    else if (!manifest.some((entry) => sameRegexCategory(entry, name))) manifest.push(name);
    writeRegexCategoryManifest(manifest);
    const moved = rewriteRegexFileCategories(
      (value) => sameRegexCategory(value, oldName),
      name
    );
    return { ok: true, categories: regexCategories(), name, oldName, renamed: moved };
  }

  const existing = current.find((entry) => sameRegexCategory(entry, name));
  if (existing) throw new Error('A category with that name already exists.');
  const manifest = readRegexCategoryManifest();
  manifest.push(name);
  writeRegexCategoryManifest(manifest);
  return { ok: true, categories: regexCategories(), name, created: true };
}

function deleteRegexCategory(nameInput) {
  const targetInput = cleanRegexCategory(nameInput);
  if (!targetInput) return { ok: true, categories: regexCategories(), moved: 0 };
  const current = regexCategories();
  const target = current.find((entry) => sameRegexCategory(entry, targetInput));
  if (!target) return { ok: true, categories: current, moved: 0 };

  const manifest = readRegexCategoryManifest().filter((entry) => !sameRegexCategory(entry, target));
  writeRegexCategoryManifest(manifest);
  const moved = rewriteRegexFileCategories(
    (value) => sameRegexCategory(value, target),
    ''
  );
  return { ok: true, categories: regexCategories(), name: target, moved };
}

module.exports = {
  list,
  save,
  remove,
  folder,
  watch,
  configure,
  root,
  stopWatching,
  regexCategories,
  saveRegexCategory,
  deleteRegexCategory
};
