'use strict';

/* Pinned mini area guide. Reads the same campaign state the Companion gets.
 * It shows area steps when the campaign data has them, a mapping/act guide
 * otherwise, and keeps the leveling/area tips available in every area. */

const listEl = document.getElementById('tasks-list');
const zoneEl = document.getElementById('tasks-zone');
const actEl = document.getElementById('tasks-act');

let state = null;

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[character];
  });
}

function tipsData() {
  return globalThis.NYXIH_TASKS_TIPS || null;
}

function gameOf() {
  return state && state.game === 'poe2' ? 'poe2' : 'poe1';
}

function gameLabel(game = gameOf()) {
  return game === 'poe2' ? 'PoE 2' : 'PoE 1';
}

function tableFor(kind, game = gameOf()) {
  const data = tipsData();
  if (!data) return null;
  return game === 'poe2' ? data[`POE2_${kind}`] : data[`POE1_${kind}`];
}

function actTips(actId, game = gameOf()) {
  const table = tableFor('ACT_TIPS', game);
  const number = Number(String(actId || '').replace(/^act/i, ''));
  return table && Array.isArray(table[number]) ? table[number] : [];
}

function mapTips(game = gameOf()) {
  const table = tableFor('MAP_TIPS', game);
  return Array.isArray(table) ? table : [];
}

function levelingTips(game = gameOf()) {
  const table = tableFor('LEVELING_TIPS', game);
  return table && Array.isArray(table.groups) ? table : null;
}

function fit() {
  const measure = () => {
    const shell = document.getElementById('tasks-shell');
    if (!shell) return;
    const head = shell.querySelector('.tasks-head');
    const headHeight = head ? head.getBoundingClientRect().height : 0;
    const listHeight = listEl ? listEl.scrollHeight : 0;
    window.nyxih.fitTasks(Math.ceil(headHeight + listHeight + 44));
  };
  requestAnimationFrame(() => {
    measure();
    setTimeout(measure, 80);
    setTimeout(measure, 240);
  });
}

function updateHeader(zone, game = gameOf()) {
  const name = (zone && zone.name) || '';
  const act = (zone && zone.actName) || '';
  if (zoneEl) zoneEl.textContent = name || 'Waiting for an area…';
  if (actEl) actEl.textContent = [act, gameLabel(game)].filter(Boolean).join(' · ');
  const gameButton = document.getElementById('tasks-game');
  if (gameButton) {
    gameButton.textContent = gameLabel(game);
    gameButton.title = `Current game profile: ${gameLabel(game)} — click to switch`;
    gameButton.classList.toggle('is-poe2', game === 'poe2');
  }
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

function objectiveHtml(text) {
  return `<li class="tasks-item">
    <span class="tasks-dot" aria-hidden="true"></span>
    <span class="tasks-body"><span class="tasks-text">${esc(text)}</span></span>
  </li>`;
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

function levelingHtml() {
  const game = gameOf();
  const tips = levelingTips(game);
  if (tips) {
    return `<li class="tasks-tips-head">Area tips · ${esc(gameLabel(game))}</li>
      <li class="tasks-tips-wrap">
        <p class="tasks-tips-sub">${esc(tips.subtitle || '')}</p>
        ${tips.groups
          .map(
            (group, index) => `<details class="tasks-tips-group"${index === 0 ? ' open' : ''}>
              <summary>${esc(group.label)}</summary>
              <ul class="tasks-tips-list">${(group.items || []).map(objectiveHtml).join('')}</ul>
            </details>`
          )
          .join('')}
      </li>`;
  }
  const fallback =
    game === 'poe2'
      ? [
          'Check resistances and upgrade your weapon around levels 5, 10–11, 16, 33 and 46.',
          'Vendors refresh on level-up; disenchant/salvage gear for currency and Artificer\'s Shards.'
        ]
      : [
          'Keep elemental resistances capped; check vendors for movement-speed boots and links on level-up.',
          'Use /passives to audit your campaign passive points.'
        ];
  return `<li class="tasks-tips-head">Area tips · ${esc(gameLabel(game))}</li>
    <li class="tasks-tips-wrap">${fallback.map(objectiveHtml).join('')}</li>`;
}

function render() {
  if (!state || state.ok === false) {
    const game = gameOf();
    updateHeader({}, game);
    listEl.innerHTML = `<li class="tasks-empty">Area guide is starting…</li>${levelingHtml()}`;
    fit();
    return;
  }

  const zone = state.zone || {};
  const zoneName = zone.name || state.pendingZone || '';
  const game = gameOf();
  updateHeader(zone, game);
  const reminder = reminderHtml();
  const hideout = /Hideout$/i.test(zoneName);
  const town = Boolean(zone.isTown || (zone.town && zoneName === zone.town));
  const map = Boolean(state.isMap) || /(?:^|\s)Map$/i.test(zoneName) || /Maven's Invitation/i.test(zoneName);
  const guide = Array.isArray(state.guide) ? state.guide : [];
  const here = Array.isArray(state.here) ? state.here.filter((objective) => !objective.done) : [];
  const steps = guide.length ? guide : here;
  const acts = Array.isArray(state.acts) ? state.acts : [];
  const currentAct = acts.find((act) => act.current);
  const actId = (zone && zone.actId) || (currentAct && currentAct.id) || '';
  const actLabel = (zone && zone.actName) || (currentAct && currentAct.name) || `Act ${String(actId).replace(/^act/i, '') || '?'}`;
  const actList = actTips(actId, game);

  let body = '';
  let label = 'In this area';
  let items = [];
  if (steps.length) {
    label = 'In this area';
    items = steps.map((step) => {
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
    });
  } else if (map) {
    label = 'Mapping tips';
    const tips = mapTips(game);
    items = tips.length ? tips.map(objectiveHtml) : [objectiveHtml('Check the map/waystone mods before opening.')];
  } else if (town) {
    label = 'Town';
    items = [objectiveHtml('Vendors, your stash and the waypoint are here — buy, sell or drop off loot before heading out.')];
  } else if (hideout) {
    label = 'Hideout';
    items = [objectiveHtml('Home sweet home. Stash, vendors and portals are all here.')];
    if (actList.length) items.push(...actList.map(objectiveHtml));
  } else if (!zoneName) {
    label = 'Waiting for an area';
    items = [objectiveHtml('Nyxih has not seen an area yet. Enter an area or map and the guide will update.')];
  } else if (actList.length) {
    label = `${actLabel} quick guide`;
    items = actList.map(objectiveHtml);
  } else {
    label = 'This area';
    items = [objectiveHtml('Follow the exits and pick up the waypoint. No detailed steps are stored for this area yet.')];
  }

  listEl.innerHTML = `${reminder}
    <li class="tasks-section-label">${esc(label)}</li>
    ${items.join('')}
    ${levelingHtml()}`;
  fit();
}

document.querySelector('[data-action="minimize"]').addEventListener('click', () => {
  window.nyxih.tasksUnpin();
});

document.getElementById('tasks-game')?.addEventListener('click', async () => {
  const next = gameOf() === 'poe2' ? 'poe1' : 'poe2';
  try {
    await window.nyxih.switchGame(next);
  } catch {
    /* the main process owns the profile */
  }
});

document.getElementById('tasks-list').addEventListener('click', async (event) => {
  const dismiss = event.target.closest('[data-dismiss-zone]');
  if (dismiss) {
    event.stopPropagation();
    state = (await window.nyxih.campaignDismissReminder(dismiss.dataset.dismissZone)) || state;
    render();
    return;
  }
});

document.getElementById('tasks-list').addEventListener(
  'toggle',
  () => {
    fit();
  },
  true
);

document.getElementById('tasks-shell').addEventListener('dblclick', (event) => {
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
