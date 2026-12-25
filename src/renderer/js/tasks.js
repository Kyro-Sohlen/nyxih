'use strict';

/* Pinned mini task panel. Reads the same campaign state the Companion gets. */

const listEl = document.getElementById('tasks-list');
const zoneEl = document.getElementById('tasks-zone');
const actEl = document.getElementById('tasks-act');
const shellEl = document.getElementById('tasks-shell');

let state = null;
let collapsed = false;
let justExpandedAt = 0;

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
    window.nyxih.fitTasks(Math.ceil(headHeight + listHeight + 44));
  };
  // First paint can report a clipped list (the surface is still at its old
  // height). Re-measure after the surface resize has settled.
  requestAnimationFrame(() => {
    measure();
    setTimeout(measure, 80);
    setTimeout(measure, 240);
  });
}

function syncCollapsed() {
  if (!shellEl) return;
  shellEl.classList.toggle('is-collapsed', collapsed);
  shellEl.title = collapsed ? 'Click to reopen the guide' : '';
}

function updateHeader(zone, steps = []) {
  const name = (zone && zone.name) || '';
  const act = (zone && zone.actName) || '';
  if (zoneEl) zoneEl.textContent = name;
  if (actEl) actEl.textContent = act && act !== name ? act : '';
}

function rewardTags(step) {
  const bits = [];
  if (isOptionalStep(step)) bits.push('<span class="tasks-optional">optional</span>');
  if (step.direction) bits.push(`<span class="tasks-direction">${esc(step.direction)}</span>`);
  for (const reward of String(step.rewardText || '').split('·').map((value) => value.trim()).filter(Boolean)) {
    bits.push(`<span class="tasks-reward ${rewardClass(reward)}">${esc(reward)}</span>`);
  }
  return bits.join('');
}

function withoutUncutSpiritGems(text) {
  return String(text || '').replace(/\buncut\s+spirit\s+gems?\b/gi, '');
}

// These rewards improve the character permanently, so an `optional` data flag
// must not tone them down. Generators often mark quests side content even when
// they award Spirit or skill points.
function isPermanentProgress(text) {
  const value = String(text || '');
  return (
    /\b(?:passive\s+)?skill\s+points?\b/i.test(value) ||
    /\bweapon\s+set\s+points?\b/i.test(value) ||
    /\bascendan(?:cy|t)\b/i.test(value) ||
    /\brespec\s+points?\b/i.test(value) ||
    /\bbook of (?:skill|speciali[sz]ation)\b/i.test(value) ||
    /\bspirit\b/i.test(withoutUncutSpiritGems(value)) ||
    /\bmax(?:imum)?\s+(?:life|mana|energy shield|spirit)\b/i.test(value) ||
    /\b\d+(?:\.\d+)?%\s+(?:to\s+)?(?:all\s+)?(?:elemental\s+)?(?:cold|fire|lightning|chaos)?\s*resistances?\b/i.test(value) ||
    /\bcharm slot\b/i.test(value) ||
    /\bstun threshold\b/i.test(value) ||
    /\bailment threshold\b/i.test(value) ||
    /\bmana regeneration rate\b/i.test(value) ||
    /\btattoo choices?\b/i.test(value) ||
    /(?:Kaom|Rakiata)['’]s Lesson/i.test(value) ||
    /\bflask (?:life|mana) recovery\b/i.test(value)
  );
}

function isOptionalStep(step) {
  return Boolean(step.optional) && !isPermanentProgress(step.rewardText);
}

function rewardClass(reward) {
  if (/\bspirit\b/i.test(withoutUncutSpiritGems(reward))) return 'is-spirit';
  if (
    /\b(?:passive\s+)?skill\s+points?\b/i.test(reward) ||
    /\bweapon\s+set\s+points?\b/i.test(reward) ||
    /\bascendan(?:cy|t)\b/i.test(reward) ||
    /\brespec\s+points?\b/i.test(reward) ||
    /\bbook of (?:skill|speciali[sz]ation)\b/i.test(reward) ||
    /\bpassive\b/i.test(reward)
  ) {
    return 'is-passive';
  }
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
  syncCollapsed();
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
  if (zone.isHideout || /Hideout$/i.test(zoneName)) {
    listEl.innerHTML = `${reminder}<li class="tasks-empty">Home sweet home.</li>`;
    fit();
    return;
  }
  if (state.isMap || /(?:^|\s)Map$/i.test(zoneName) || /Maven's Invitation/i.test(zoneName)) {
    listEl.innerHTML = `${reminder}<li class="tasks-empty">You are mapping.</li>`;
    fit();
    return;
  }

  const guide = Array.isArray(state.guide) ? state.guide : [];
  const here = Array.isArray(state.here) ? state.here : [];
  const steps = guide.length ? guide : here;
  updateHeader(zone, steps);

  listEl.innerHTML = `${reminder}${steps.length
    ? steps
        .map((step) => {
          if (step.divider) {
            return `<li class="tasks-divider"><span></span><em>${esc(step.title || '')}</em><span></span></li>`;
          }
          const tags = rewardTags(step);
          const classes = ['tasks-item', isOptionalStep(step) ? 'is-optional' : '', step.done ? 'is-done' : '']
            .filter(Boolean)
            .join(' ');
          const taskId = step.id ? ` data-task-id="${esc(step.id)}"` : '';
          return `<li class="${classes}"${taskId} title="${step.done ? 'Click to mark not done' : 'Click to mark done'}">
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

document.querySelector('[data-action="minimize"]').addEventListener('click', (event) => {
  event.stopPropagation();
  collapsed = true;
  syncCollapsed();
  fit();
});

shellEl.addEventListener('click', (event) => {
  if (!collapsed || event.target.closest('button')) return;
  justExpandedAt = Date.now();
  collapsed = false;
  render();
});

document.getElementById('tasks-list').addEventListener('click', async (event) => {
  const dismiss = event.target.closest('[data-dismiss-zone]');
  if (dismiss) {
    event.stopPropagation();
    state = (await window.nyxih.campaignDismissReminder(dismiss.dataset.dismissZone)) || state;
    render();
    return;
  }
  const item = event.target.closest('[data-task-id]');
  if (!item) return;
  event.stopPropagation();
  const nextDone = !item.classList.contains('is-done');
  await window.nyxih.campaignToggle({ objectiveId: item.dataset.taskId, done: nextDone });
  state = (await window.nyxih.campaignState()) || state;
  render();
});

shellEl.addEventListener('dblclick', (event) => {
  if (Date.now() - justExpandedAt < 500) return;
  if (event.target.closest('button')) return;
  window.nyxih.tasksExpand();
});

window.nyxih.onCampaign((next) => {
  state = next;
  render();
});

window.nyxih
  .campaignState()
  .then((next) => {
    state = next;
    render();
  })
  .catch(() => render());
