let note = { mode: 'note', id: null, searchId: null, name: '', body: '' };
let dirty = false;

const title = document.getElementById('note-title');
const eyebrow = document.getElementById('note-eyebrow');
const nameInput = document.getElementById('note-name');
const text = document.getElementById('note-text');
const status = document.getElementById('note-status');

function paint() {
  const searchMode = note.mode === 'search';
  document.body.classList.toggle('is-search-note', searchMode);
  eyebrow.textContent = searchMode ? 'Saved search note' : 'Note';
  nameInput.value = note.name;
  text.value = note.body;
  title.textContent = note.name || 'Untitled';
  text.placeholder = searchMode
    ? 'Write a note for this saved search…'
    : 'Write anything — builds, shopping lists, reminders…';
  document.title = searchMode
    ? `Nyxih — Saved search note${note.name ? ` — ${note.name}` : ''}`
    : 'Nyxih — Note';
  dirty = false;
  status.textContent = searchMode
    ? (note.searchId ? 'saved' : 'no saved search')
    : (note.id ? 'saved' : 'new note');
}

function markDirty() {
  dirty = true;
  if (note.mode !== 'search') title.textContent = nameInput.value || 'Untitled';
  status.textContent = 'unsaved';
}

function setNote(next) {
  const searchMode = next?.mode === 'search';
  note = {
    mode: searchMode ? 'search' : 'note',
    id: !searchMode && next && typeof next.id === 'string' ? next.id : null,
    searchId: searchMode && next && typeof next.searchId === 'string' ? next.searchId : null,
    name: next && typeof next.name === 'string' ? next.name : '',
    body: next && typeof next.body === 'string' ? next.body : ''
  };
  paint();
}

async function save() {
  if (note.mode === 'search') {
    if (!note.searchId) {
      status.textContent = 'no saved search';
      return;
    }
    try {
      const saved = await window.nyxih.tradeSearchNoteSave({
        id: note.searchId,
        note: text.value
      });
      if (!saved?.ok) {
        status.textContent = saved?.reason === 'missing'
          ? 'saved search no longer exists'
          : 'save failed';
        return;
      }
      note.body = saved.item?.note ?? text.value;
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
  note.body = text.value;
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
