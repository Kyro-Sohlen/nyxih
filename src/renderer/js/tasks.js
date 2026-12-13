'use strict';

/* Pinned mini task panel. Reads the same campaign state the Companion gets. */

const listEl = document.getElementById('tasks-list');
const zoneEl = document.getElementById('tasks-zone');
const actEl = document.getElementById('tasks-act');

let state = null;
let clickThrough = false;
let lastPointerInteractive = null;

function configureClickThrough(value) {
  clickThrough = Boolean(value);
  lastPointerInteractive = null;
}

window.addEventListener(
  'mousemove',
  (event) => {
    if (!clickThrough) return;
    const interactive = Boolean(event.target.closest && event.target.closest('.tasks-head'));
    if (interactive === lastPointerInteractive) return;
    lastPointerInteractive = interactive;
    window.sarn.tasksPointerMode(interactive);
  },
  true
);
window.addEventListener('mouseleave', () => {
  if (!clickThrough || lastPointerInteractive === false) return;
  lastPointerInteractive = false;
  window.sarn.tasksPointerMode(false);
});
window.sarn.onMiniState?.((next) => configureClickThrough(next && next.tasksClickThrough));
window.sarn.miniState?.().then((next) => configureClickThrough(next && next.tasksClickThrough)).catch(() => {});

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[character];
  });
}

function fit() {
  const measure = () => {
    const shell = document.getElementById('tasks-shell');
    if (!shell) return;
    const head = shell.querySelector('.tasks-head');
    const headHeight = head ? head.getBoundingClientRect().height : 0;
    const listHeight = listEl ? listEl.scrollHeight : 0;
    // The shell is height:100%, so shell.scrollHeight is just the current
    // window height. Measure the header + natural list height instead.
    window.sarn.fitTasks(Math.ceil(headHeight + listHeight + 44));
  };
  // First paint can report a clipped list (the surface is still at its old
  // height). Re-measure after the surface resize has settled.
  requestAnimationFrame(() => {
    measure();
    setTimeout(measure, 80);
    setTimeout(measure, 240);
  });
}

function updateHeader(zone, steps = []) {
  const name = (zone && zone.name) || '';
  const act = (zone && zone.actName) || '';
  if (zoneEl) zoneEl.textContent = name;
  if (actEl) actEl.textContent = act && act !== name ? act : '';
}

function rewardTags(step) {
  const bits = [];
  if (step.optional) bits.push('<span class="tasks-optional">optional</span>');
  if (step.direction) bits.push(`<span class="tasks-direction">${esc(step.direction)}</span>`);
  for (const reward of String(step.rewardText || '').split('·').map((value) => value.trim()).filter(Boolean)) {
    bits.push(`<span class="tasks-reward ${rewardClass(reward)}">${esc(reward)}</span>`);
  }
  return bits.join('');
}

function rewardClass(reward) {
  if (/passive/i.test(reward)) return 'is-passive';
  if (/spirit/i.test(reward)) return 'is-spirit';
  return '';
}

function reminderHtml() {
  if (!state || !state.reviewUnlocked || state.reminderDismissed) return '';
  const misses = Array.isArray(state.permanentMisses) ? state.permanentMisses : [];
  if (!misses.length) return '';
  const rows = misses
    .slice(0, 12)
    .map(
      (miss) => `<li class="tasks-reminder-zone">
        <span class="tasks-reminder-copy">
          <span class="tasks-reminder-zone-name">${esc(miss.zone)}<em>${esc(miss.actName || '')}</em></span>
          <span class="tasks-reminder-rewards">${(miss.rewards || [])
            .map((reward) => `<span class="tasks-reward ${rewardClass(reward.text)}">${esc(reward.text)}</span>`)
            .join('')}</span>
        </span>
        <button class="tasks-reminder-check" type="button" data-dismiss-zone="${esc(miss.zone)}" title="Mark ${esc(miss.zone)} as handled" aria-label="Mark ${esc(miss.zone)} as handled">✓</button>
      </li>`
    )
    .join('');
  return `<li class="tasks-reminder">
    <div class="tasks-reminder-head">
      <span>Campaign review</span>
    </div>
    <p>These areas had permanent rewards you never entered. Tick each one once you have handled it.</p>
    <ul class="tasks-reminder-list">${rows}</ul>
    ${misses.length > 12 ? `<p class="tasks-reminder-more">+${misses.length - 12} more</p>` : ''}
  </li>`;
}

function render() {
  if (!state || state.ok === false) {
    listEl.innerHTML = '<li class="tasks-empty">Campaign unavailable.</li>';
    fit();
    return;
  }

  const zoneName = (state.zone && state.zone.name) || '';
  const zone = state.zone || {};
  const reminder = reminderHtml();
  updateHeader(zone);
  const town = Boolean(zone.isTown || (zone.town && zone.name === zone.town));
  if (town) {
    listEl.innerHTML = `${reminder}<li class="tasks-empty">In town — vendors, stash and waypoint.</li>`;
    fit();
    return;
  }
  if (/Hideout$/i.test(zoneName)) {
    listEl.innerHTML = `${reminder}<li class="tasks-empty">Home sweet home.</li>`;
    fit();
    return;
  }
  if (/(?:^|\s)Map$/i.test(zoneName) || /Maven's Invitation/i.test(zoneName)) {
    listEl.innerHTML = `${reminder}<li class="tasks-empty">You are mapping.</li>`;
    fit();
    return;
  }

  const guide = Array.isArray(state.guide) ? state.guide : [];
  const here = Array.isArray(state.here) ? state.here.filter((objective) => !objective.done) : [];
  const steps = guide.length ? guide : here;
  updateHeader(zone, steps);

  listEl.innerHTML = `${reminder}${steps.length
    ? steps
        .map((step) => {
          if (step.divider) {
            return `<li class="tasks-divider"><span></span><em>${esc(step.title || '')}</em><span></span></li>`;
          }
          const tags = rewardTags(step);
          return `<li class="tasks-item ${step.optional ? 'is-optional' : ''}">
            <span class="tasks-dot" aria-hidden="true"></span>
            <span class="tasks-body">
              <span class="tasks-text">${esc(step.title || step.text)}</span>
              ${tags ? `<span class="tasks-tags">${tags}</span>` : ''}
            </span>
          </li>`;
        })
        .join('')
    : `<li class="tasks-empty">${esc(
        state.nextZone
          ? `No known side objective — next: ${state.nextZone.name}`
          : 'No known side objective — follow the exit.'
      )}</li>`}`;

  fit();
}

document.querySelector('[data-action="minimize"]').addEventListener('click', () => {
  window.sarn.tasksUnpin();
});
document.querySelector('[data-action="close"]').addEventListener('click', () => {
  window.sarn.tasksUnpin();
});

document.getElementById('tasks-list').addEventListener('click', async (event) => {
  const dismiss = event.target.closest('[data-dismiss-zone]');
  if (dismiss) {
    event.stopPropagation();
    state = (await window.sarn.campaignDismissReminder(dismiss.dataset.dismissZone)) || state;
    render();
    return;
  }
  const button = event.target.closest('[data-task-id]');
  if (!button) return;
  event.stopPropagation();
  state = (await window.sarn.campaignToggle({ objectiveId: button.dataset.taskId, done: true })) || state;
  render();
});

document.getElementById('tasks-shell').addEventListener('dblclick', (event) => {
  if (event.target.closest('button')) return;
  window.sarn.tasksExpand();
});

window.sarn.onCampaign((next) => {
  state = next;
  render();
});

window.sarn
  .campaignState()
  .then((next) => {
    state = next;
    render();
  })
  .catch(() => render());
