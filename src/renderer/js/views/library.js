import { esc, toast } from '../lib.js';

function createLibraryView({ kind, title, singular, placeholder, folderLabel, externalEditor = false }) {
  let viewPanel = null;
  const state = {
    items: null,
    categories: [],
    busy: false,
    modalOpen: false,
    editingId: null,
    name: '',
    body: '',
    category: '',
    newCategory: false,
    newCategoryInput: '',
    armDelete: null,
    catModalOpen: false,
    catNew: '',
    catError: '',
    catArmDelete: null
  };

  function panelFocus(selector) {
    if (!viewPanel) return;
    const element = viewPanel.querySelector(selector);
    if (element) element.focus();
  }

  function cleanError(error, fallback) {
    const raw = String(error && error.message ? error.message : error || '')
      .replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/i, '')
      .trim();
    return raw || fallback;
  }

  async function reload() {
    const [items, categories] = await Promise.all([
      window.nyxih.libraryList(kind),
      kind === 'regex' && typeof window.nyxih.regexCategories === 'function'
        ? window.nyxih.regexCategories()
        : Promise.resolve([])
    ]);
    state.items = Array.isArray(items) ? items : [];
    state.categories = Array.isArray(categories) ? categories : [];
    if (state.armDelete && !state.items.some((entry) => entry.id === state.armDelete)) {
      state.armDelete = null;
    }
    if (state.catArmDelete && !state.categories.includes(state.catArmDelete)) {
      state.catArmDelete = null;
    }
  }

  async function load(ctx) {
    if (state.items !== null || state.busy) return;
    state.busy = true;
    try {
      await reload();
    } catch {
      toast(`Could not read the ${title} folder.`, 'error');
    } finally {
      state.busy = false;
      ctx.render();
    }
  }

  async function refresh(ctx) {
    if (state.items === null || state.busy) return;
    try {
      const before = JSON.stringify([state.items, state.categories]);
      await reload();
      if (ctx.view === kind && JSON.stringify([state.items, state.categories]) !== before) ctx.render();
    } catch {
      /* keep the last good list */
    }
  }

  function markStale() {
    state.items = null;
  }

  function openModal(item = null) {
    if (externalEditor) {
      window.nyxih.openNote({
        id: item ? item.id : null,
        name: item ? item.name : '',
        body: item ? item.body : ''
      });
      return;
    }
    state.modalOpen = true;
    state.editingId = item ? item.id : null;
    state.name = item ? item.name : '';
    state.body = item ? item.body : '';
    state.category = item && item.category ? item.category : '';
    state.newCategory = false;
    state.newCategoryInput = '';
    state.armDelete = null;
    state.catModalOpen = false;
  }

  function closeModal() {
    state.modalOpen = false;
    state.editingId = null;
    state.name = '';
    state.body = '';
    state.category = '';
    state.newCategory = false;
    state.newCategoryInput = '';
  }

  function openCategoryModal() {
    state.catModalOpen = true;
    state.catNew = '';
    state.catError = '';
    state.catArmDelete = null;
    state.modalOpen = false;
  }

  function closeCategoryModal() {
    state.catModalOpen = false;
    state.catNew = '';
    state.catError = '';
    state.catArmDelete = null;
  }

  async function save(ctx) {
    let category = '';
    if (kind === 'regex') {
      category = state.newCategory ? state.newCategoryInput.trim() : state.category;
      if (state.newCategory && !category) {
        toast('Enter a category name.', 'error');
        return;
      }
    }
    state.busy = true;
    try {
      const payload = {
        kind,
        id: state.editingId,
        name: state.name || singular,
        body: state.body
      };
      if (kind === 'regex') payload.category = category;
      await window.nyxih.librarySave(payload);
      await reload();
      closeModal();
      toast(`${singular} saved.`, 'good');
    } catch (error) {
      toast(`Could not save: ${cleanError(error, 'unknown error')}`, 'error');
    } finally {
      state.busy = false;
      ctx.render();
    }
  }

  async function createCategory(ctx) {
    const name = state.catNew.trim();
    if (!name) {
      state.catError = 'Enter a category name.';
      ctx.render();
      panelFocus('#regex-cat-new');
      return;
    }
    state.busy = true;
    try {
      await window.nyxih.regexCategorySave({ name });
      state.catNew = '';
      state.catError = '';
      await reload();
      toast('Category added.', 'good');
    } catch (error) {
      state.catError = cleanError(error, 'Could not add category.');
    } finally {
      state.busy = false;
      ctx.render();
      panelFocus('#regex-cat-new');
    }
  }

  async function renameCategory(ctx, oldName, nextName) {
    const name = String(nextName || '').trim();
    if (!name) {
      state.catError = 'Enter a category name.';
      ctx.render();
      return;
    }
    if (name === oldName) return;
    state.busy = true;
    try {
      await window.nyxih.regexCategorySave({ name, oldName });
      state.catError = '';
      await reload();
      toast('Category renamed.', 'good');
    } catch (error) {
      state.catError = cleanError(error, 'Could not rename category.');
    } finally {
      state.busy = false;
      ctx.render();
    }
  }

  async function removeCategory(ctx, name) {
    if (state.catArmDelete !== name) {
      state.catArmDelete = name;
      state.catError = '';
      ctx.render();
      return;
    }
    state.busy = true;
    try {
      const result = await window.nyxih.regexCategoryDelete(name);
      state.catArmDelete = null;
      state.catError = '';
      await reload();
      toast(
        result && result.moved
          ? `Category deleted; ${result.moved} regex${result.moved === 1 ? '' : 'es'} moved to Uncategorized.`
          : 'Category deleted.',
        'good'
      );
    } catch (error) {
      state.catError = cleanError(error, 'Could not delete category.');
    } finally {
      state.busy = false;
      ctx.render();
    }
  }

  async function remove(ctx, id) {
    if (state.armDelete !== id) {
      state.armDelete = id;
      ctx.render();
      return;
    }
    state.busy = true;
    try {
      await window.nyxih.libraryDelete({ kind, id });
      state.armDelete = null;
      await reload();
      toast(`${singular} deleted.`, 'good');
    } catch (error) {
      toast(`Could not delete: ${cleanError(error, 'unknown error')}`, 'error');
    } finally {
      state.busy = false;
      ctx.render();
    }
  }

  async function copy(text) {
    await window.nyxih.libraryCopy(text);
    toast('Copied to clipboard.', 'good');
  }

  function rowHtml(item) {
    return `
      <div class="library-row">
        <button class="library-row-name" data-edit="${esc(item.id)}" title="${esc(item.name)}">${esc(item.name)}</button>
        <div class="library-row-actions">
          ${kind === 'regex' ? `<button class="library-action" data-builder="${esc(item.id)}" title="Open in Builder" aria-label="Open in Builder">
            <svg class="icon"><use href="#i-regex" /></svg>
          </button>` : ''}
          <button class="library-action" data-copy="${esc(item.id)}" title="Copy ${kind === 'regex' ? 'regex' : 'note'}" aria-label="Copy">
            <svg class="icon"><use href="#i-copy" /></svg>
          </button>
          <button class="library-action" data-edit="${esc(item.id)}" title="Edit" aria-label="Edit">
            <svg class="icon"><use href="#i-pencil" /></svg>
          </button>
          <button class="library-action ${state.armDelete === item.id ? 'is-danger' : ''}" data-delete="${esc(item.id)}"
            title="${state.armDelete === item.id ? 'Click again to delete' : 'Delete'}" aria-label="Delete">
            <svg class="icon"><use href="#i-trash" /></svg>
          </button>
        </div>
      </div>`;
  }

  function rowsHtml() {
    if (state.items === null) {
      return '<div class="empty"><span class="small">Loading…</span></div>';
    }
    if (!state.items.length) {
      return `<div class="empty"><span class="small">No ${title.toLowerCase()} yet. Click + to add one.</span></div>`;
    }
    if (kind !== 'regex' || !state.categories.length) {
      return state.items.map(rowHtml).join('');
    }

    const byCategory = new Map(state.categories.map((name) => [name.toLowerCase(), name]));
    const groups = new Map(state.categories.map((name) => [name, []]));
    const uncategorized = [];
    for (const item of state.items) {
      const name = byCategory.get(String(item.category || '').toLowerCase());
      if (name) groups.get(name).push(item);
      else uncategorized.push(item);
    }
    let html = '';
    for (const name of state.categories) {
      const groupItems = groups.get(name) || [];
      html += `
        <div class="regex-group">
          <div class="regex-group-head"><span>${esc(name)}</span><span class="regex-group-count">${groupItems.length}</span></div>
          ${
            groupItems.length
              ? groupItems.map(rowHtml).join('')
              : '<div class="regex-group-empty">No regexes in this category yet.</div>'
          }
        </div>`;
    }
    if (uncategorized.length) {
      html += `
        <div class="regex-group">
          <div class="regex-group-head"><span>Uncategorized</span><span class="regex-group-count">${uncategorized.length}</span></div>
          ${uncategorized.map(rowHtml).join('')}
        </div>`;
    }
    return html;
  }

  function modalHtml() {
    if (!state.modalOpen) return '';
    const categoryField =
      kind === 'regex'
        ? (() => {
            const names = state.categories.slice();
            const current =
              state.category
                ? state.categories.find((name) => name.toLowerCase() === state.category.toLowerCase()) || state.category
                : '';
            if (current && !names.includes(current)) names.push(current);
            return `
        <label class="library-label">
          <span>Category</span>
          <select class="library-cat-select" id="library-modal-category">
            <option value="" ${!state.newCategory && !current ? 'selected' : ''}>Uncategorized</option>
            ${names
              .map(
                (name) =>
                  `<option value="${esc(name)}" ${!state.newCategory && current === name ? 'selected' : ''}>${esc(name)}</option>`
              )
              .join('')}
            <option value="__new__" ${state.newCategory ? 'selected' : ''}>+ New category…</option>
          </select>
          <input class="library-name-input" id="library-modal-new-category" type="text" maxlength="40"
            value="${esc(state.newCategoryInput)}" placeholder="New category name" spellcheck="false" ${state.newCategory ? '' : 'hidden'} />
        </label>`;
          })()
        : '';
    return `
    <div class="library-modal-backdrop" data-modal-close>
      <div class="library-modal" role="dialog" aria-modal="true" aria-label="${state.editingId ? 'Edit' : 'New'} ${esc(singular)}">
        <div class="card-head">
          <span class="eyebrow">${state.editingId ? 'Edit' : 'New'} ${esc(singular)}</span>
          <button class="library-modal-x" data-modal-close title="Close" aria-label="Close">✕</button>
        </div>
        <label class="library-label">
          <span>Name</span>
          <input class="library-name-input" id="library-modal-name" type="text" maxlength="80" value="${esc(state.name)}"
            placeholder="${esc(singular)} name" spellcheck="false" autofocus />
        </label>
        ${categoryField}
        <label class="library-label">
          <span>${kind === 'regex' ? 'Regex' : 'Note'}</span>
          <textarea class="library-body" id="library-modal-body" spellcheck="false" placeholder="${esc(placeholder)}">${esc(state.body)}</textarea>
        </label>
        <div class="library-actions">
          ${
            kind === 'regex' && (state.editingId || state.body.trim())
              ? '<button class="btn btn-ghost btn-small" data-action="library-builder" type="button" title="Open this regex in the Builder to edit its settings">Open in Builder</button>'
              : ''
          }
          <button class="btn btn-small" data-action="library-save" ${state.busy ? 'disabled' : ''}>Save</button>
          <button class="btn btn-ghost btn-small" data-modal-close>Cancel</button>
        </div>
      </div>
    </div>`;
  }

  function categoryModalHtml() {
    if (kind !== 'regex' || !state.catModalOpen) return '';
    const rows = state.categories.length
      ? state.categories
          .map(
            (name) => `
          <div class="regex-cat-row">
            <input class="library-name-input" data-cat-input="${esc(name)}" value="${esc(name)}" maxlength="40"
              spellcheck="false" aria-label="Category name" />
            <button class="btn btn-ghost btn-small regex-cat-btn" data-cat-rename="${esc(name)}" type="button" title="Rename category">Rename</button>
            <button class="library-action ${state.catArmDelete === name ? 'is-danger' : ''}" data-cat-delete="${esc(name)}" type="button"
              title="${state.catArmDelete === name ? 'Click again to delete category' : 'Delete category'}" aria-label="Delete category">
              <svg class="icon"><use href="#i-trash" /></svg>
            </button>
          </div>`
          )
          .join('')
      : '<div class="regex-cat-empty">No categories yet. Add one above.</div>';
    return `
    <div class="library-modal-backdrop regex-cat-backdrop" data-cat-modal-close>
      <div class="library-modal regex-cat-modal" role="dialog" aria-modal="true" aria-label="Regex categories">
        <div class="card-head">
          <span class="eyebrow">Regex categories</span>
          <button class="library-modal-x" data-cat-modal-close title="Close" aria-label="Close">✕</button>
        </div>
        <div class="regex-cat-add-row">
          <input class="library-name-input" id="regex-cat-new" type="text" maxlength="40" value="${esc(state.catNew)}"
            placeholder="New category name" spellcheck="false" />
          <button class="btn btn-brass btn-small" data-action="cat-create" type="button" ${state.busy ? 'disabled' : ''}>Add</button>
        </div>
        ${state.catError ? `<div class="regex-cat-error" role="alert">${esc(state.catError)}</div>` : ''}
        <div class="regex-cat-list">${rows}</div>
        <p class="regex-cat-hint">Rename a category here, or delete it — its regexes move to Uncategorized, never deleted.</p>
      </div>
    </div>`;
  }

  function render() {
    if (state.items === null) {
      return `<section class="card"><div class="loading-row"><span class="spinner"></span><span class="muted small">Reading ${title.toLowerCase()}…</span></div></section>`;
    }
    return `
    <section class="card library-card">
      <div class="card-head">
        <span class="eyebrow">${esc(title)}</span>
        ${kind === 'regex' ? '' : `<span class="chip">${state.items.length} saved</span>`}
        <div class="library-head-actions">
          ${kind === 'regex' ? '<button class="btn btn-ghost btn-small" data-action="regex-categories" title="Manage regex categories">Categories</button>' : ''}
          ${kind === 'regex' ? '<button class="btn btn-ghost btn-small" data-action="regex-builder" title="Open the Regex Builder">Builder</button>' : ''}
          <button class="library-add" data-action="library-new" title="Add ${esc(singular)}" aria-label="Add ${esc(singular)}">+</button>
          <button class="btn btn-ghost btn-small" data-action="library-folder" title="Open ${esc(folderLabel)}">Folder</button>
        </div>
      </div>
      <div class="library-list">${rowsHtml()}</div>
    </section>
    ${modalHtml()}
    ${categoryModalHtml()}`;
  }

  function bind(panel, ctx) {
    viewPanel = panel;
    if (state.items === null) {
      void load(ctx);
      return;
    }

    panel.querySelector('[data-action="library-new"]')?.addEventListener('click', () => {
      openModal();
      if (externalEditor) return;
      ctx.render();
      panel.querySelector('#library-modal-name')?.focus();
    });
    panel.querySelector('[data-action="regex-categories"]')?.addEventListener('click', () => {
      openCategoryModal();
      ctx.render();
      viewPanel?.querySelector('#regex-cat-new')?.focus();
    });
    panel.querySelector('[data-action="regex-builder"]')?.addEventListener('click', () => {
      window.nyxih.openRegexBuilder();
    });
    panel.querySelectorAll('[data-builder]').forEach((button) => {
      button.addEventListener('click', () => {
        const item = state.items.find((entry) => entry.id === button.dataset.builder);
        if (item) void window.nyxih.openRegexBuilder({ id: item.id, name: item.name, body: item.body, category: item.category || '' });
      });
    });
    panel.querySelector('[data-action="library-folder"]')?.addEventListener('click', async () => {
      const result = await window.nyxih.libraryFolder(kind);
      toast(result.ok ? `Opened ${folderLabel}` : result.error || 'Could not open folder.', result.ok ? 'info' : 'error');
    });

    panel.querySelectorAll('[data-edit]').forEach((button) => {
      button.addEventListener('click', () => {
        const item = state.items.find((entry) => entry.id === button.dataset.edit);
        if (!item) return;
        openModal(item);
        if (externalEditor) return;
        ctx.render();
        panel.querySelector('#library-modal-name')?.focus();
      });
    });
    panel.querySelectorAll('[data-copy]').forEach((button) => {
      button.addEventListener('click', () => {
        const item = state.items.find((entry) => entry.id === button.dataset.copy);
        if (item) void copy(item.body);
      });
    });
    panel.querySelectorAll('[data-delete]').forEach((button) => {
      button.addEventListener('click', () => void remove(ctx, button.dataset.delete));
    });

    if (state.catModalOpen) {
      panel.querySelectorAll('[data-cat-modal-close]').forEach((element) => {
        element.addEventListener('click', (event) => {
          if (element.classList.contains('regex-cat-backdrop') && event.target !== element) return;
          closeCategoryModal();
          ctx.render();
        });
      });
      panel.querySelector('.regex-cat-backdrop')?.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          closeCategoryModal();
          ctx.render();
        }
      });
      panel.querySelector('#regex-cat-new')?.addEventListener('input', (event) => {
        state.catNew = event.target.value;
        state.catError = '';
        panel.querySelector('.regex-cat-error')?.remove();
      });
      panel.querySelector('#regex-cat-new')?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          void createCategory(ctx);
        }
      });
      panel.querySelector('[data-action="cat-create"]')?.addEventListener('click', () => void createCategory(ctx));
      panel.querySelectorAll('[data-cat-rename]').forEach((button) => {
        button.addEventListener('click', () => {
          const row = button.closest('.regex-cat-row');
          const input = row?.querySelector('[data-cat-input]');
          void renameCategory(ctx, button.dataset.catRename, input ? input.value : '');
        });
      });
      panel.querySelectorAll('[data-cat-input]').forEach((input) => {
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            void renameCategory(ctx, input.dataset.catInput, input.value);
          }
        });
      });
      panel.querySelectorAll('[data-cat-delete]').forEach((button) => {
        button.addEventListener('click', () => void removeCategory(ctx, button.dataset.catDelete));
      });
    }

    if (!state.modalOpen) return;

    panel.querySelector('[data-action="library-builder"]')?.addEventListener('click', () => {
      const payload = {
        id: state.editingId || null,
        name: state.name,
        body: state.body,
        category: state.newCategory ? state.newCategoryInput.trim() : state.category
      };
      closeModal();
      ctx.render();
      void window.nyxih.openRegexBuilder(payload);
    });
    panel.querySelector('[data-action="library-save"]')?.addEventListener('click', () => void save(ctx));
    panel.querySelectorAll('[data-modal-close]').forEach((element) => {
      element.addEventListener('click', (event) => {
        if (event.target.closest('.library-modal') && !event.target.closest('[data-modal-close]:not(.library-modal-backdrop)')) {
          return;
        }
        closeModal();
        ctx.render();
      });
    });
    panel.querySelector('#library-modal-name')?.addEventListener('input', (event) => {
      state.name = event.target.value;
    });
    panel.querySelector('#library-modal-body')?.addEventListener('input', (event) => {
      state.body = event.target.value;
    });
    panel.querySelector('#library-modal-body')?.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save(ctx);
      }
    });
    const categorySelect = panel.querySelector('#library-modal-category');
    const newCategoryInput = panel.querySelector('#library-modal-new-category');
    categorySelect?.addEventListener('change', () => {
      state.newCategory = categorySelect.value === '__new__';
      if (!state.newCategory) {
        state.category = categorySelect.value;
        if (newCategoryInput) newCategoryInput.hidden = true;
      } else if (newCategoryInput) {
        newCategoryInput.hidden = false;
        newCategoryInput.focus();
      }
    });
    newCategoryInput?.addEventListener('input', (event) => {
      state.newCategoryInput = event.target.value;
    });
    panel.querySelector('.library-modal-backdrop')?.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeModal();
        ctx.render();
      }
    });
  }

  return { render, bind, refresh, markStale };
}

export const regexView = createLibraryView({
  kind: 'regex',
  title: 'Regex',
  singular: 'Regex',
  placeholder: 'Type an in-game search regex…',
  folderLabel: 'the Regex folder'
});

export const notesView = createLibraryView({
  kind: 'notes',
  title: 'Notes',
  singular: 'Note',
  placeholder: 'Write anything — builds, shopping lists, reminders…',
  folderLabel: 'the Notes folder',
  externalEditor: true
});
