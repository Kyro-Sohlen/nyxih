import { esc } from '../lib.js';

function format(ms) {
  const total = Math.max(0, Math.floor(Number(ms) / 1000));
  const hours = String(Math.floor(total / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const seconds = String(total % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

export function patchClock(ctx) {
  for (const timer of ctx.mini?.timers || []) {
    const clock = document.querySelector(
      `#view-stopwatch [data-timer-clock="${CSS.escape(String(timer.id))}"]`
    );
    if (clock) clock.textContent = format(timer.elapsedMs);
  }
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}

function statusLabel(status) {
  if (status === 'running') return 'Running';
  if (status === 'paused') return 'Paused';
  return 'Ready';
}

function command(ctx, action, extra = {}) {
  return window.nyxih
    .miniCommand({ action, ...extra })
    .then((result) => {
      if (result && result.state) {
        ctx.mini = result.state;
        if (result.ok === false && result.reason === 'duplicate') ctx.miniError = 'That category already exists.';
        else if (result.ok === false && result.reason === 'empty') ctx.miniError = 'Enter a name first.';
        else if (result.ok === false && result.reason === 'missing') ctx.miniError = 'That timer no longer exists.';
        else ctx.miniError = '';
        ctx.renderActive?.();
      }
      return result;
    })
    .catch((error) => {
      ctx.miniError = error.message;
      ctx.renderActive?.();
    });
}

function icon(name) {
  const paths = {
    play: '<path d="M8 5l11 7-11 7z" />',
    pause: '<path d="M9 5v14M15 5v14" />',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1" />',
    trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v6M14 11v6" />'
  };
  return `<svg class="mini-action-svg" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ''}</svg>`;
}

function renderTimerCard(timer) {
  const running = timer.status === 'running';
  const elapsed = Number(timer.elapsedMs) || 0;
  const canStop = elapsed > 0 || running;
  return `
    <article class="mini-timer-card" data-mini-timer-card="${esc(timer.id)}">
      <div class="mini-timer-head">
        <div class="mini-timer-title">
          <strong>${esc(timer.name)}</strong>
          <span>${esc(timer.presetName || 'No category')} · ${esc(statusLabel(timer.status))}</span>
        </div>
        <button class="mini-timer-remove" type="button" data-mini-timer-remove="${esc(timer.id)}" title="Remove timer (any elapsed time is saved)" aria-label="Remove timer">${icon('trash')}</button>
      </div>
      <div class="mini-timer-time" data-timer-clock="${esc(timer.id)}">${format(elapsed)}</div>
      <div class="mini-timer-controls">
        <button class="mini-timer-action" type="button" data-mini-timer-action="${running ? 'pause' : 'play'}" data-mini-timer-id="${esc(timer.id)}">${icon(running ? 'pause' : 'play')}<span>${running ? 'Pause' : 'Play'}</span></button>
        <button class="mini-timer-action" type="button" data-mini-timer-action="stop" data-mini-timer-id="${esc(timer.id)}" ${canStop ? '' : 'disabled'}>${icon('stop')}<span>Stop</span></button>
        <label class="mini-timer-panel-switch" title="Show this timer in the overlay Stopwatch panel">
          <span>Show in panel</span>
          <span class="switch">
            <input type="checkbox" data-mini-timer-panel="${esc(timer.id)}" ${timer.showInPanel ? 'checked' : ''} />
            <span class="track"></span>
          </span>
        </label>
      </div>
    </article>`;
}

export function render(ctx) {
  const state = ctx.mini || {};
  const timers = Array.isArray(state.timers) ? state.timers : [];
  const dialogOpen = Boolean(ctx.miniDialogOpen);
  const draftName = ctx.miniRunDraftName || '';
  const draftCategory = ctx.miniRunDraftCategory || state.activePresetId;
  return `
    <div class="row" style="margin-bottom:10px">
      <button class="btn btn-ghost" id="stopwatch-back" type="button">← Companion</button>
    </div>
    <section class="card">
      <div class="card-head">
        <span class="eyebrow">Stopwatch</span>
      </div>
      <p class="muted small" style="margin:8px 0 9px">
        Create a timer, then Play, Pause and Stop. Stop autosaves the run to Saved timers;
        Show in panel puts that timer over the game.
      </p>
      <div class="mini-start-actions">
        <button class="btn btn-primary" id="mini-create" type="button">Create</button>
        <button class="btn btn-ghost" id="mini-instant" type="button" title="Create and start a timer in the default category">Instant</button>
        <button class="btn btn-ghost" id="mini-categories-open" type="button">Categories</button>
        <button class="btn btn-ghost" id="mini-runs-open" type="button">Saved timers</button>
      </div>

      <div class="mini-dialog" id="mini-create-dialog" ${dialogOpen ? '' : 'hidden'}>
        <h3>Create timer</h3>
        <label class="mini-field">Run name
          <input class="input" id="mini-run-name" placeholder="e.g. T16 map run" maxlength="120" value="${esc(draftName)}" />
        </label>
        <div class="mini-field">Category
          <div class="mini-category-picker" id="mini-run-category">
            ${(state.presets || [])
              .map(
                (preset, index) =>
                  `${index ? '<span class="mini-category-sep" aria-hidden="true"></span>' : ''}<button type="button" class="mini-category-option ${preset.id === draftCategory ? 'is-selected' : ''}" data-run-category="${esc(preset.id)}">${esc(preset.name)}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="row" style="gap:5px;flex-wrap:wrap;margin-top:9px">
          <button class="btn btn-primary" id="mini-create-confirm" type="button">Create</button>
          <button class="btn btn-ghost" id="mini-create-cancel" type="button">Cancel</button>
        </div>
      </div>

      ${
        timers.length
          ? `<div class="mini-timer-list">${timers.map(renderTimerCard).join('')}</div>`
          : ''
      }
      ${ctx.miniError ? `<p class="error small" style="margin:8px 0 0">${esc(ctx.miniError)}</p>` : ''}
    </section>
  `;
}

export function bind(panel, ctx) {
  panel.querySelector('#stopwatch-back')?.addEventListener('click', () => ctx.setView?.('mini'));
  panel.querySelector('#mini-categories-open')?.addEventListener('click', () => ctx.setView?.('mini-categories'));
  panel.querySelector('#mini-runs-open')?.addEventListener('click', () => {
    ctx.miniRunId = null;
    ctx.setView?.('mini-runs');
  });
  panel.querySelector('#mini-create')?.addEventListener('click', () => {
    ctx.miniDialogOpen = true;
    ctx.miniRunDraftName = '';
    ctx.miniRunDraftCategory = ctx.mini?.activePresetId || null;
    ctx.renderActive?.();
    setTimeout(() => {
      const input = panel.querySelector('#mini-run-name');
      if (input) {
        window.nyxih.requestTextFocus?.();
        input.focus();
      }
    }, 40);
  });
  panel.querySelector('#mini-instant')?.addEventListener('click', () => {
    command(ctx, 'instant-timer');
  });
  panel.querySelector('#mini-create-cancel')?.addEventListener('click', () => {
    ctx.miniDialogOpen = false;
    window.nyxih.releaseTextFocus?.();
    ctx.renderActive?.();
  });
  panel.querySelector('#mini-run-name')?.addEventListener('input', (event) => {
    ctx.miniRunDraftName = event.target.value;
  });
  const create = () => {
    const name = panel.querySelector('#mini-run-name')?.value || '';
    const presetId =
      panel.querySelector('.mini-category-option.is-selected')?.dataset.runCategory || null;
    ctx.miniDialogOpen = false;
    ctx.miniRunDraftName = '';
    window.nyxih.releaseTextFocus?.();
    command(ctx, 'create-timer', { name, presetId });
  };
  panel.querySelector('#mini-create-confirm')?.addEventListener('click', create);
  panel.querySelector('#mini-run-name')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') create();
    if (event.key === 'Escape') {
      ctx.miniDialogOpen = false;
      window.nyxih.releaseTextFocus?.();
      ctx.renderActive?.();
    }
  });
  panel.querySelectorAll('.mini-category-option').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      ctx.miniRunDraftCategory = button.dataset.runCategory;
      panel.querySelectorAll('.mini-category-option').forEach((item) => {
        item.classList.toggle('is-selected', item === button);
      });
    });
  });
  panel.querySelectorAll('[data-mini-timer-action]').forEach((button) => {
    button.addEventListener('click', async () => {
      const action = button.dataset.miniTimerAction;
      const id = button.dataset.miniTimerId;
      const result = await command(ctx, action, { id });
      if (action === 'stop' && result?.saved) {
        ctx.toast?.(`Run saved · ${format(result.run?.elapsedMs || 0)}`, 'good');
      }
    });
  });
  panel.querySelectorAll('[data-mini-timer-panel]').forEach((input) => {
    input.addEventListener('change', () => {
      command(ctx, 'show-panel', { id: input.dataset.miniTimerPanel, value: input.checked });
    });
  });
  panel.querySelectorAll('[data-mini-timer-remove]').forEach((button) => {
    button.addEventListener('click', async () => {
      const result = await command(ctx, 'remove-timer', { id: button.dataset.miniTimerRemove });
      if (result?.ok) {
        ctx.toast?.(result.saved ? 'Timer removed · run saved' : 'Timer removed', result.saved ? 'good' : undefined);
      }
    });
  });
}

/* ---------------- categories ---------------- */

export function renderCategories(ctx) {
  const state = ctx.mini || {};
  return `
    <section class="card">
      <div class="card-head">
        <span class="eyebrow">Timer categories</span>
        <button class="btn btn-ghost" id="mini-categories-back" type="button">Back to Stopwatch</button>
      </div>
      <div class="row" style="margin-top:9px;gap:6px">
        <input class="input" id="mini-new-category" placeholder="New category name" maxlength="80" style="flex:1;min-width:0" />
        <button class="btn" id="mini-new-category-add" type="button">New category</button>
      </div>
      <div class="mini-category-list">
        ${(state.presets || [])
          .map(
            (preset) => `<div class="mini-category-row" data-category="${esc(preset.id)}">
              <span class="mini-category-name">${esc(preset.name)}</span>
              ${preset.locked ? '<span class="mini-category-default">default</span>' : ''}
              <input class="input mini-category-rename" id="mini-rename-${esc(preset.id)}" value="${esc(preset.name)}" maxlength="80" hidden />
              <span class="mini-category-tools">
                <button class="mini-category-icon" data-mini-category-rename="${esc(preset.id)}" title="Rename" aria-label="Rename">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L20 8l-4-4L4 16v4zM14 6l4 4" /></svg>
                </button>
                ${
                  preset.locked
                    ? ''
                    : `<button class="mini-category-icon" data-mini-category-delete="${esc(preset.id)}" title="Delete" aria-label="Delete">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                      </button>`
                }
              </span>
            </div>`
          )
          .join('')}
      </div>
      ${ctx.miniError ? `<p class="error small" style="margin:8px 0 0">${esc(ctx.miniError)}</p>` : ''}
    </section>
  `;
}

export function bindCategories(panel, ctx) {
  panel.querySelector('#mini-categories-back')?.addEventListener('click', () => ctx.setView?.('stopwatch'));
  const add = () => {
    const input = panel.querySelector('#mini-new-category');
    if (!input?.value.trim()) return;
    command(ctx, 'add-preset', { name: input.value }).then(() => {
      if (input) input.value = '';
    });
  };
  panel.querySelector('#mini-new-category-add')?.addEventListener('click', add);
  panel.querySelector('#mini-new-category')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') add();
  });
  panel.querySelectorAll('[data-mini-category-rename]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.dataset.miniCategoryRename;
      const row = panel.querySelector(`[data-category="${CSS.escape(id)}"]`);
      const input = row?.querySelector('.mini-category-rename');
      const name = row?.querySelector('.mini-category-name');
      if (!input || !name) return;
      input.hidden = false;
      name.hidden = true;
      input.focus();
      input.select();
      const commit = () => {
        command(ctx, 'rename-preset', { id, name: input.value });
      };
      input.onblur = commit;
      input.onkeydown = (event) => {
        if (event.key === 'Enter') commit();
        if (event.key === 'Escape') {
          input.hidden = true;
          name.hidden = false;
        }
      };
    });
  });
  panel.querySelectorAll('[data-mini-category-delete]').forEach((button) => {
    button.addEventListener('click', () => {
      command(ctx, 'delete-preset', { id: button.dataset.miniCategoryDelete });
    });
  });
}

/* ---------------- saved timers ---------------- */

function comparison(runs) {
  if (!runs.length) return null;
  const durations = runs.map((run) => run.elapsedMs);
  return {
    count: runs.length,
    worst: Math.max(...durations),
    best: Math.min(...durations),
    average: Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length)
  };
}

export function renderRuns(ctx) {
  const state = ctx.mini || {};
  const filter = ctx.miniRunPreset || 'all';
  const runs = (state.runs || [])
    .filter((run) => filter === 'all' || run.presetId === filter)
    .slice()
    .sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  const detail = (state.runs || []).find((run) => run.id === ctx.miniRunId);
  if (detail) {
    return `
      <section class="card">
        <div class="card-head">
          <span class="eyebrow">Saved timer</span>
          <button class="btn btn-ghost" id="mini-run-back" type="button">Back</button>
        </div>
        <h3 style="margin:10px 0 4px">${esc(detail.name)}</h3>
        <div class="mini-clock small-clock">${format(detail.elapsedMs)}</div>
        <p class="muted small" style="margin:8px 0">${esc(detail.presetName || 'No category')} · ${esc(formatDate(detail.savedAt))}</p>
        <button class="btn" id="mini-run-delete" type="button">Delete timer</button>
      </section>
    `;
  }
  const summary = comparison(runs);
  const filterPreset = (state.presets || []).find((preset) => preset.id === filter);
  const showMetrics = Boolean(filterPreset && filterPreset.analytics);
  return `
    <section class="card">
      <div class="card-head">
        <span class="eyebrow">Saved timers</span>
        <button class="btn btn-ghost" id="mini-runs-back" type="button">Back to Stopwatch</button>
      </div>
      <div class="mini-filter-picker" style="margin-top:9px">
        <button class="mini-filter-option ${filter === 'all' ? 'is-selected' : ''}" data-mini-filter="all" type="button">All categories</button>
        ${(state.presets || [])
          .map(
            (preset, index) =>
              `<span class="mini-category-sep" aria-hidden="true"></span><button class="mini-filter-option ${filter === preset.id ? 'is-selected' : ''}" data-mini-filter="${esc(preset.id)}" type="button">${esc(preset.name)}</button>`
          )
          .join('')}
      </div>
      ${
        summary && showMetrics
          ? `<div class="mini-summary">
              <div><span>Timers</span><strong>${summary.count}</strong></div>
              <div><span>Worst</span><strong>${format(summary.worst)}</strong></div>
              <div><span>Best</span><strong>${format(summary.best)}</strong></div>
              <div><span>Average</span><strong>${format(summary.average)}</strong></div>
            </div>`
          : summary
            ? `<p class="muted small" style="margin:10px 0">${summary.count} saved timer${summary.count === 1 ? '' : 's'} in this category.</p>`
            : ''
      }
      <div class="mini-run-list">
        ${
          runs.length
            ? runs
                .map(
                  (run) => `<button class="mini-run-row" data-mini-run="${esc(run.id)}" type="button">
                    <span class="mini-run-name">${esc(run.name)}</span>
                    <span class="mini-run-meta">${esc(run.presetName || 'No category')} · ${esc(formatDate(run.savedAt))}</span>
                    <strong>${format(run.elapsedMs)}</strong>
                  </button>`
                )
                .join('')
            : '<p class="muted small">No saved timers yet. Stop a timer and the run will be saved here automatically.</p>'
        }
      </div>
    </section>
  `;
}

export function bindRuns(panel, ctx) {
  panel.querySelector('#mini-runs-back')?.addEventListener('click', () => ctx.setView?.('stopwatch'));
  panel.querySelectorAll('[data-mini-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      ctx.miniRunPreset = button.dataset.miniFilter;
      ctx.renderActive?.();
    });
  });
  panel.querySelectorAll('[data-mini-run]').forEach((button) => {
    button.addEventListener('click', () => {
      ctx.miniRunId = button.dataset.miniRun;
      ctx.renderActive?.();
    });
  });
  panel.querySelector('#mini-run-back')?.addEventListener('click', () => {
    ctx.miniRunId = null;
    ctx.renderActive?.();
  });
  panel.querySelector('#mini-run-delete')?.addEventListener('click', () => {
    if (!ctx.miniRunId) return;
    command(ctx, 'delete-run', { id: ctx.miniRunId }).then(() => {
      ctx.miniRunId = null;
      ctx.renderActive?.();
    });
  });
}
