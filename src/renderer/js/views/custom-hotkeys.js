import { esc, kbdHtml } from '../lib.js';

function entryRow(entry, ctx) {
  const failures = ctx.state.hotkeyFailures || [];
  const failure = failures.find((item) => item.action === `custom:${entry.id}`);
  const capturing = ctx.customCapturing === entry.id;
  return `
    <div class="custom-hotkey-row" data-hotkey-id="${esc(entry.id)}">
      <div class="custom-hotkey-copy">
        <strong>${esc(entry.name)}</strong>
        <span class="custom-hotkey-command mono">${esc(entry.command)}</span>
        ${failure ? `<span class="chip chip-warn">${esc(failure.error)}</span>` : ''}
      </div>
      <div class="custom-hotkey-actions">
        ${capturing
          ? '<span class="chip chip-brass">press keys…</span>'
          : entry.accelerator
            ? kbdHtml(entry.accelerator)
            : '<span class="faint small">no hotkey</span>'}
        <button class="btn btn-ghost" type="button" data-custom-capture="${esc(entry.id)}" data-nyxih-keyboard="1">
          ${entry.accelerator ? 'Change' : 'Set hotkey'}
        </button>
        <button class="btn btn-ghost custom-hotkey-icon-btn" type="button" data-custom-edit="${esc(entry.id)}" title="Edit name and command" aria-label="Edit ${esc(entry.name)}">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z" /><path d="m13.5 7.5 3 3" /></svg>
        </button>
        <button class="btn btn-ghost custom-hotkey-icon-btn" type="button" data-custom-remove="${esc(entry.id)}" title="Remove this custom hotkey" aria-label="Remove ${esc(entry.name)}">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" /><path d="M10 11v6M14 11v6" /></svg>
        </button>
      </div>
    </div>`;
}

export function render(ctx) {
  const entries = ctx.state.settings.customHotkeys || [];
  return `
    <div class="stack settings-group">
      <section class="card">
        <div class="card-head">
          <span class="eyebrow">Custom hotkeys</span>
          <span class="chip">${entries.length}/20</span>
        </div>
        <p class="muted small" style="margin:8px 0 12px">
          Press a global hotkey to send one chat command or message to Path of Exile.
          Examples: <span class="mono">/hideout</span>, <span class="mono">/exit</span>,
          <span class="mono">/remaining</span>, or a whisper message.
        </p>
        <div class="custom-hotkey-list">
          ${entries.map((entry) => entryRow(entry, ctx)).join('') || '<p class="muted small">No custom hotkeys yet.</p>'}
        </div>
        <div class="custom-hotkey-add">
          <input class="input" id="custom-name" maxlength="40" placeholder="Name, e.g. Hideout" />
          <input class="input" id="custom-command" maxlength="240" placeholder="Command or chat message, e.g. /hideout" />
          <button class="btn btn-brass" type="button" id="custom-add">Add</button>
        </div>
        <p class="muted small" style="margin:8px 0 0">
          The command is sent through the game chat. Nyxih temporarily uses the clipboard,
          then restores whatever was there before.
        </p>
      </section>
    </div>`;
}

export function bind(panel, ctx) {
  const saveEntries = async (entries) => {
    await ctx.save({ customHotkeys: entries });
    ctx.render();
  };

  panel.querySelectorAll('[data-custom-capture]').forEach((button) => {
    button.addEventListener('click', () => ctx.startCustomCapture(button.dataset.customCapture));
  });

  panel.querySelectorAll('[data-custom-edit]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.dataset.customEdit;
      const entries = ctx.state.settings.customHotkeys || [];
      const entry = entries.find((item) => item.id === id);
      const row = button.closest('.custom-hotkey-row');
      if (!entry || !row) return;
      const copy = row.querySelector('.custom-hotkey-copy');
      const actions = row.querySelector('.custom-hotkey-actions');
      copy.innerHTML = `
        <input class="input" data-edit-name maxlength="40" placeholder="Name" />
        <input class="input" data-edit-command maxlength="240" placeholder="Command or message" />`;
      copy.querySelector('[data-edit-name]').value = entry.name;
      copy.querySelector('[data-edit-command]').value = entry.command;
      actions.innerHTML = `
        <button class="btn btn-brass" type="button" data-edit-save>Save</button>
        <button class="btn btn-ghost" type="button" data-edit-cancel>Cancel</button>`;
      const nameInput = copy.querySelector('[data-edit-name]');
      const commandInput = copy.querySelector('[data-edit-command]');
      nameInput.focus();
      const save = async () => {
        const name = nameInput.value.trim().slice(0, 40);
        const command = commandInput.value.replace(/[\r\n]+/g, ' ').trim().slice(0, 240);
        if (!name || !command) {
          ctx.toast?.('Name and command cannot be empty.', 'error');
          return;
        }
        const next = entries.map((item) => (item.id === id ? { ...item, name, command } : item));
        await saveEntries(next);
      };
      actions.querySelector('[data-edit-save]').addEventListener('click', save);
      actions.querySelector('[data-edit-cancel]').addEventListener('click', () => ctx.render());
      commandInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') save();
        if (event.key === 'Escape') ctx.render();
      });
    });
  });

  panel.querySelectorAll('[data-custom-remove]').forEach((button) => {
    button.addEventListener('click', async () => {
      const entries = (ctx.state.settings.customHotkeys || []).filter(
        (entry) => entry.id !== button.dataset.customRemove
      );
      await saveEntries(entries);
    });
  });

  const addButton = panel.querySelector('#custom-add');
  const nameInput = panel.querySelector('#custom-name');
  const commandInput = panel.querySelector('#custom-command');
  if (addButton && nameInput && commandInput) {
    const add = async () => {
      const name = nameInput.value.trim().slice(0, 40);
      const command = commandInput.value.replace(/[\r\n]+/g, ' ').trim().slice(0, 240);
      if (!name || !command) {
        ctx.toast?.('Give the custom hotkey a name and a command.', 'error');
        return;
      }
      const entries = [...(ctx.state.settings.customHotkeys || [])].slice(0, 19);
      const id = `ch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      entries.push({ id, name, command, accelerator: '' });
      await saveEntries(entries);
      ctx.toast?.('Hotkey added. Set a key combination.');
      ctx.startCustomCapture(id);
    };
    addButton.addEventListener('click', add);
    commandInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') add();
    });
  }
}
