'use strict';

const list = document.getElementById('regex-list');
const cats = document.getElementById('regex-cats');
const close = document.getElementById('regex-close');
const STORAGE_KEY = 'nyxih.regex-palette.selection';

const state = {
  items: [],
  categories: [],
  selected: loadSelection()
};
let loading = false;
let reloadQueued = false;

function loadSelection() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && (raw.type === 'all' || raw.type === 'cat' || raw.type === 'uncat')) {
      return { type: raw.type, name: typeof raw.name === 'string' ? raw.name : '' };
    }
  } catch {
    /* the palette still works with the default selection */
  }
  return { type: 'all', name: '' };
}

function saveSelection() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.selected));
  } catch {
    /* remembering the last category is best effort */
  }
}

function normalizeCategories(value) {
  const out = [];
  for (const entry of Array.isArray(value) ? value : []) {
    const name = String(entry == null ? '' : entry).replace(/\s+/g, ' ').trim().slice(0, 40);
    if (name && !out.some((existing) => existing.toLowerCase() === name.toLowerCase())) out.push(name);
  }
  return out;
}

function categoryKey(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().toLowerCase();
}

function categoryIndex() {
  return new Map(state.categories.map((name) => [categoryKey(name), name]));
}

function itemCategory(item, index = categoryIndex()) {
  return index.get(categoryKey(item && item.category)) || '';
}

function selectedKey() {
  if (state.selected.type === 'cat') return `cat:${categoryKey(state.selected.name)}`;
  if (state.selected.type === 'uncat') return 'uncat';
  return 'all';
}

function matchesSelection(item, index = categoryIndex()) {
  const category = itemCategory(item, index);
  if (state.selected.type === 'all') return true;
  if (state.selected.type === 'uncat') return !category;
  return Boolean(category) && categoryKey(category) === categoryKey(state.selected.name);
}

function selectionStillValid() {
  const index = categoryIndex();
  const counts = { all: state.items.length, uncat: 0 };
  for (const item of state.items) {
    const category = itemCategory(item, index);
    if (category) counts[categoryKey(category)] = (counts[categoryKey(category)] || 0) + 1;
    else counts.uncat += 1;
  }
  if (state.selected.type === 'cat') {
    const found = index.get(categoryKey(state.selected.name));
    if (found) {
      state.selected.name = found;
      return true;
    }
    state.selected = { type: 'all', name: '' };
    saveSelection();
    return false;
  }
  if (state.selected.type === 'uncat' && counts.uncat === 0) {
    state.selected = { type: 'all', name: '' };
    saveSelection();
    return false;
  }
  return true;
}

function makeCategoryButton({ type, name, label, count, active }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `palette-cat${active ? ' is-active' : ''}`;
  button.dataset.catType = type;
  if (type === 'cat') button.dataset.catName = name;
  button.title = label;
  button.setAttribute('aria-pressed', active ? 'true' : 'false');

  const text = document.createElement('span');
  text.className = 'palette-cat-name';
  text.textContent = label;
  const badge = document.createElement('span');
  badge.className = 'palette-cat-count';
  badge.textContent = String(count);
  button.append(text, badge);
  button.addEventListener('click', () => {
    if (type === 'cat') state.selected = { type: 'cat', name };
    else state.selected = { type, name: '' };
    saveSelection();
    render();
    if (list) list.scrollTop = 0;
  });
  return button;
}

function renderCategories() {
  const index = categoryIndex();
  const counts = new Map();
  let uncategorized = 0;
  for (const item of state.items) {
    const category = itemCategory(item, index);
    if (!category) {
      uncategorized += 1;
      continue;
    }
    const key = categoryKey(category);
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const active = selectedKey();
  const buttons = [
    makeCategoryButton({ type: 'all', name: '', label: 'All', count: state.items.length, active: active === 'all' }),
    ...state.categories.map((name) =>
      makeCategoryButton({
        type: 'cat',
        name,
        label: name,
        count: counts.get(categoryKey(name)) || 0,
        active: active === `cat:${categoryKey(name)}`
      })
    )
  ];
  if (uncategorized > 0 || state.selected.type === 'uncat') {
    buttons.push(
      makeCategoryButton({ type: 'uncat', name: '', label: 'Uncategorized', count: uncategorized, active: active === 'uncat' })
    );
  }
  cats.replaceChildren(...buttons);
  const selectedButton = buttons.find((button) => button.classList.contains('is-active'));
  if (selectedButton && typeof selectedButton.scrollIntoView === 'function') {
    selectedButton.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function emptyMessage() {
  if (!state.items.length) return 'No regexes saved yet. Build one in the Regex Builder or add one in the Regex tab.';
  if (state.selected.type === 'cat') return `No regexes in “${state.selected.name}” yet.`;
  if (state.selected.type === 'uncat') return 'No uncategorized regexes.';
  return 'No regexes here yet.';
}

function renderRegexes() {
  const index = categoryIndex();
  const visible = state.items.filter((item) => matchesSelection(item, index));
  if (!visible.length) {
    const empty = document.createElement('div');
    empty.className = 'regex-empty';
    empty.textContent = emptyMessage();
    list.replaceChildren(empty);
    return;
  }
  const buttons = visible.map((item) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'regex';
    button.dataset.regexId = String(item.id || '');
    const category = itemCategory(item, index);
    button.title = category ? `${item.name} · ${category}` : item.name;
    const label = document.createElement('span');
    label.className = 'regex-name';
    label.textContent = item.name || item.id || 'Regex';
    button.append(label);
    button.addEventListener('click', () => void paste(button, item));
    return button;
  });
  list.replaceChildren(...buttons);
}

function render() {
  renderCategories();
  renderRegexes();
}

async function load() {
  if (loading) {
    reloadQueued = true;
    return;
  }
  loading = true;
  try {
    const [items, categories] = await Promise.all([
      window.nyxih.regexList(),
      typeof window.nyxih.regexCategories === 'function' ? window.nyxih.regexCategories() : Promise.resolve([])
    ]);
    state.items = Array.isArray(items) ? items : [];
    state.categories = normalizeCategories(categories);
    selectionStillValid();
    render();
  } catch {
    if (!state.items.length) render();
  } finally {
    loading = false;
    if (reloadQueued) {
      reloadQueued = false;
      void load();
    }
  }
}

async function paste(button, item) {
  const id = item && item.id;
  if (!id || button.disabled) return;
  const label = button.querySelector('.regex-name');
  const previous = label ? label.textContent : item.name || '';
  button.disabled = true;
  if (label) label.textContent = 'Pasting…';
  try {
    await window.nyxih.regexPaste(id);
  } catch {
    /* keep the palette usable even if the paste IPC is unavailable */
  } finally {
    // The palette stays open so the same regex (and the next one) can be used
    // again. Always restore the label and re-enable the card.
    button.disabled = false;
    if (label) label.textContent = previous;
  }
}

close.addEventListener('click', () => window.nyxih.regexHide());
window.nyxih.onRegexRefresh(() => void load());
if (typeof window.nyxih.onLibraryChanged === 'function') {
  window.nyxih.onLibraryChanged(({ kind } = {}) => {
    if (!kind || kind === 'regex') void load();
  });
}
void load();
