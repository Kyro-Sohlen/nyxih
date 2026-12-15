'use strict';

const timeEl = document.getElementById('timer-time');
const statusEl = document.getElementById('timer-status');
const presetEl = document.getElementById('timer-preset');
const runEl = document.getElementById('timer-run');
const controlsEl = document.getElementById('timer-controls');

let mini = null;

function format(ms) {
  const total = Math.max(0, Math.floor(Number(ms) / 1000));
  const hours = String(Math.floor(total / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const seconds = String(total % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

function command(action, extra = {}) {
  return window.nyxih
    .miniCommand({ action, ...extra })
    .then((result) => {
      if (result && result.state) apply(result.state);
      return result;
    })
    .catch(() => {});
}

function icon(name) {
  const paths = {
    play: '<path d="M8 5l11 7-11 7z" />',
    pause: '<path d="M9 5v14M15 5v14" />',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1" />',
    list: '<path d="M5 6h14M5 12h14M5 18h14" />'
  };
  return `<svg class="timer-action-svg" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ''}</svg>`;
}

function render() {
  if (!mini) return;
  const hasTimer = Boolean(mini.timerId);
  timeEl.textContent = format(mini.elapsedMs);
  presetEl.textContent = mini.runPresetName || mini.activePresetName || 'No category';
  runEl.textContent = mini.runName || 'No timer selected';
  statusEl.textContent =
    mini.status === 'running'
      ? 'Running'
      : mini.status === 'paused'
        ? 'Paused'
        : hasTimer
          ? 'Ready'
          : 'Open Stopwatch to create a timer';

  if (!hasTimer) {
    controlsEl.innerHTML = `<button class="timer-action-btn" data-action="open-mini" title="Open Stopwatch">${icon('list')}<span>Open Stopwatch</span></button>`;
    return;
  }

  const actions =
    mini.status === 'running'
      ? [
          ['pause', 'Pause', 'pause'],
          ['stop', 'Stop', 'stop']
        ]
      : mini.status === 'paused'
        ? [
            ['play', 'Play', 'play'],
            ['stop', 'Stop', 'stop']
          ]
        : [['play', 'Play', 'play']];

  controlsEl.innerHTML = actions
    .map(
      ([action, title, glyph]) =>
        `<button class="timer-action-btn" data-action="${action}" title="${title}" aria-label="${title}">${icon(glyph)}<span>${title}</span></button>`
    )
    .join('');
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
    void window.nyxih.openMini();
    return;
  }
  if (!mini?.timerId) return;
  void command(action, { id: mini.timerId });
});

document.querySelector('[data-action="close"]').addEventListener('click', () => {
  void command('hide-panel');
});

window.nyxih.onMiniState(apply);
window.nyxih.miniState().then(apply).catch(() => {});
