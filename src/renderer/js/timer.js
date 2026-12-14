'use strict';

const timeEl = document.getElementById('timer-time');
const statusEl = document.getElementById('timer-status');
const presetEl = document.getElementById('timer-preset');
const runEl = document.getElementById('timer-run');
const controlsEl = document.getElementById('timer-controls');

let mini = null;

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[character];
  });
}

function format(ms) {
  const total = Math.max(0, Math.floor(Number(ms) / 1000));
  const hours = String(Math.floor(total / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const seconds = String(total % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

function command(action, extra = {}) {
  return window.nyxih.miniCommand({ action, ...extra }).then((result) => {
    if (result && result.state) apply(result.state);
    return result;
  }).catch(() => {});
}

function icon(name) {
  const paths = {
    pause: '<path d="M9 5v14M15 5v14" />',
    resume: '<path d="M8 5l11 7-11 7z" />',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1" />',
    save: '<path d="M5 3h12l2 2v16H5zM8 3v6h8V3M8 14h8v7H8z" />',
    plus: '<path d="M12 5v14M5 12h14" />'
  };
  return `<svg class="timer-action-svg" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ''}</svg>`;
}

function render() {
  if (!mini) return;
  timeEl.textContent = format(mini.elapsedMs);
  presetEl.textContent = mini.runPresetName || mini.activePresetName || 'No category';
  runEl.textContent = mini.runName || 'No active timer';
  statusEl.textContent =
    mini.status === 'running' ? 'Running' : mini.status === 'paused' ? 'Paused' : 'Ready';
  const actions =
    mini.status === 'running'
      ? [
          ['pause', 'Pause', 'pause'],
          ['stop', 'Stop', 'stop'],
          ['save', 'Save timer', 'save']
        ]
      : mini.status === 'paused'
        ? [
            ['resume', 'Resume', 'resume'],
            ['stop', 'Stop', 'stop'],
            ['save', 'Save timer', 'save']
          ]
        : [];
  controlsEl.innerHTML = actions.length
    ? actions
        .map(
          ([action, title, glyph]) =>
            `<button class="timer-icon-btn" data-action="${action}" title="${title}" aria-label="${title}">${icon(glyph)}</button>`
        )
        .join('')
    : `<button class="timer-start-new" data-action="open-mini" title="Start a new timer in the Companion">${icon('plus')}<span>Start new</span></button>`;
}

function apply(state) {
  mini = state;
  render();
}

controlsEl.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (action === 'open-mini') {
    window.nyxih.openMini();
    return;
  }
  if (action === 'save') {
    command('save');
    return;
  }
  command(action);
});

document.querySelector('[data-action="close"]').addEventListener('click', () => {
  command('timer', { value: false });
});

window.nyxih.onMiniState(apply);
window.nyxih.miniState().then(apply).catch(() => {});
