import { initRichEditors, readRichEditorValue, setRichEditorValue } from './rich-text.js';

let note = { mode: 'note', id: null, planId: null, searchId: null, name: '', body: '' };
let dirty = false;
const SAVED_NOTE_LABELS = {
  search: 'Saved search note',
  'search-folder': 'Folder note',
  'search-category': 'Category note',
  'atlas-guide': 'Farming Plan guide'
};

const title = document.getElementById('note-title');
const eyebrow = document.getElementById('note-eyebrow');
const nameInput = document.getElementById('note-name');
const text = document.getElementById('note-text');
const status = document.getElementById('note-status');
initRichEditors(document);

function paint() {
  const savedMode = Boolean(SAVED_NOTE_LABELS[note.mode]);
  const savedLabel = SAVED_NOTE_LABELS[note.mode] || '';
  document.body.classList.toggle('is-search-note', savedMode && note.mode !== 'atlas-guide');
  document.body.classList.toggle('is-guide-note', note.mode === 'atlas-guide');
  eyebrow.textContent = savedMode ? savedLabel : 'Note';
  nameInput.value = note.name;
  nameInput.readOnly = note.mode === 'atlas-guide';
  setRichEditorValue(text, note.body);
  title.textContent = note.name || 'Untitled';
  text.dataset.placeholder = note.mode === 'atlas-guide'
    ? 'Write your farming guide — map prep, tablet order, rotations, boss notes…'
    : savedMode
      ? `Write a note for this ${note.mode === 'search-folder' ? 'folder' : note.mode === 'search-category' ? 'category' : 'saved search'}…`
      : 'Write anything — builds, shopping lists, reminders…';
  document.title = savedMode
    ? `Nyxih — ${savedLabel}${note.name ? ` — ${note.name}` : ''}`
    : 'Nyxih — Note';
  dirty = false;
  status.textContent = note.mode === 'atlas-guide'
    ? (note.planId ? 'saved' : 'no plan')
    : savedMode
    ? (note.searchId ? 'saved' : 'no saved search')
    : (note.id ? 'saved' : 'new note');
}

function markDirty() {
  dirty = true;
  if (!SAVED_NOTE_LABELS[note.mode]) title.textContent = nameInput.value || 'Untitled';
  status.textContent = 'unsaved';
}

function setNote(next) {
  const savedMode = Boolean(next && SAVED_NOTE_LABELS[next.mode]);
  note = {
    mode: savedMode ? next.mode : 'note',
    id: !savedMode && next && typeof next.id === 'string' ? next.id : null,
    planId: next?.mode === 'atlas-guide' && typeof next.planId === 'string' ? next.planId : null,
    searchId: ['search', 'search-folder', 'search-category'].includes(next?.mode) && typeof next.searchId === 'string' ? next.searchId : null,
    name: next && typeof next.name === 'string' ? next.name : '',
    body: next && typeof next.body === 'string' ? next.body : ''
  };
  paint();
}

async function save() {
  if (note.mode === 'atlas-guide') {
    if (!note.planId) {
      status.textContent = 'no plan';
      return;
    }
    try {
      const saved = await window.nyxih.atlasGuideNoteSave({ id: note.planId, note: readRichEditorValue(text) });
      if (!saved?.ok) {
        status.textContent = saved?.reason === 'missing' ? 'plan no longer exists' : 'save failed';
        return;
      }
      note.body = saved.note ?? readRichEditorValue(text);
      dirty = false;
      status.textContent = 'saved';
    } catch (error) {
      status.textContent = `save failed: ${error.message}`;
    }
    return;
  }
  if (SAVED_NOTE_LABELS[note.mode]) {
    if (!note.searchId) {
      status.textContent = 'no saved search';
      return;
    }
    try {
      const saved = await window.nyxih.tradeSearchNoteSave({
        id: note.searchId,
        note: readRichEditorValue(text),
        ...(note.mode === 'search' ? {} : { kind: note.mode === 'search-folder' ? 'folder' : 'category' })
      });
      if (!saved?.ok) {
        status.textContent = saved?.reason === 'missing'
          ? (note.mode === 'search-folder' ? 'folder no longer exists' : note.mode === 'search-category' ? 'category no longer exists' : 'saved search no longer exists')
          : 'save failed';
        return;
      }
      note.body = saved.item?.note ?? readRichEditorValue(text);
      dirty = false;
      status.textContent = 'saved';
    } catch (error) {
      status.textContent = `save failed: ${error.message}`;
    }
    return;
  }
  if (!dirty && note.id) {
    status.textContent = 'saved';
    return;
  }
  note.name = nameInput.value;
  note.body = readRichEditorValue(text);
  try {
    const saved = await window.nyxih.librarySave({
      kind: 'notes',
      id: note.id,
      name: note.name || 'Note',
      body: note.body
    });
    note.id = saved.id;
    note.name = saved.name;
    note.body = saved.body;
    dirty = false;
    title.textContent = note.name;
    status.textContent = 'saved';
  } catch (error) {
    status.textContent = `save failed: ${error.message}`;
  }
}

async function close() {
  window.nyxih.closeNote();
}

nameInput.addEventListener('input', markDirty);
text.addEventListener('input', markDirty);
document.getElementById('btn-save').addEventListener('click', () => void save());
document.getElementById('btn-close').addEventListener('click', () => void close());
document.getElementById('btn-max').addEventListener('click', () => void window.nyxih.toggleMaximize());

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    void save();
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    void close();
  }
});

window.nyxih.onNoteData((next) => setNote(next));
window.nyxih.reportError && window.addEventListener('error', (event) => {
  window.nyxih.reportError({ type: 'note-window', message: event.message, stack: event.error && event.error.stack });
});

setNote(null);
