import { esc } from '../lib.js';
import { render as renderFeed } from './feed.js';

/* Companion — Nyxih Helper, Stopwatch entry and the collapsible campaign guide. */

function guideSummary(ctx) {
  const tracker = ctx.tracker;
  const zone = tracker?.zone?.name || tracker?.pendingZone || '';
  const act = tracker?.zone?.actName || '';
  if (!zone) return 'Area guide and leveling tips';
  return [act, zone].filter(Boolean).join(' · ');
}

export function render(ctx) {
  const state = ctx.mini || {};
  const guideOpen = Boolean(ctx.companionGuideOpen);
  const feed = guideOpen ? renderFeed(ctx) : '';
  return `
    <section class="card">
      <div class="card-head">
        <span class="eyebrow">Nyxih Helper</span>
        <label class="switch">
          <input type="checkbox" id="mini-guide-toggle" ${state.guideOn ? 'checked' : ''} />
          <span class="track"></span>
        </label>
      </div>
      <p class="muted small" style="margin:8px 0 0">
        Area guide during campaign. It appears only when the current area has guide information;
        hideouts and towns show their state. Maps and unknown areas show no Helper panel.
      </p>
      <div class="mini-map-options">
        <label class="mini-map-row">
          <span>Click-through guide</span>
          <span class="switch">
            <input type="checkbox" id="mini-click-through" ${state.tasksClickThrough ? 'checked' : ''} />
            <span class="track"></span>
          </span>
        </label>
      </div>
    </section>

    <section class="card" style="margin-top:10px">
      <div class="card-head">
        <span class="eyebrow">Stopwatch</span>
      </div>
      <p class="muted small" style="margin:8px 0 10px">
        Timers, the Stopwatch panel, categories and saved runs open inside Companion.
        They do not switch the Helper or hide it while a map timer is running.
      </p>
      <button class="btn btn-primary" id="mini-open-stopwatch" type="button">Open Stopwatch</button>
    </section>

    <section class="card companion-guide-card" style="margin-top:10px">
      <button class="companion-guide-bar" id="companion-guide-toggle" type="button" aria-expanded="${guideOpen}">
        <span class="companion-guide-bar-main">
          <span class="eyebrow">Campaign guide</span>
          <span class="companion-guide-summary">${esc(guideSummary(ctx))}</span>
        </span>
        <svg class="icon companion-guide-chevron ${guideOpen ? 'is-open' : ''}" aria-hidden="true"><use href="#i-chevron" /></svg>
      </button>
    </section>
    ${guideOpen ? `<div class="stack companion-guide-content">${feed}</div>` : ''}
  `;
}

export function bind(panel, ctx) {
  panel.querySelector('#mini-guide-toggle')?.addEventListener('change', (event) => {
    window.nyxih
      .miniCommand({ action: 'guide', value: event.target.checked })
      .then((result) => {
        if (result?.state) {
          ctx.mini = result.state;
          ctx.renderActive?.();
        }
      })
      .catch(() => {});
  });
  panel.querySelector('#mini-click-through')?.addEventListener('change', (event) => {
    window.nyxih
      .miniCommand({ action: 'tasks-click-through', value: event.target.checked })
      .then((result) => {
        if (result?.state) {
          ctx.mini = result.state;
          ctx.renderActive?.();
        }
      })
      .catch(() => {});
  });
  panel.querySelector('#mini-open-stopwatch')?.addEventListener('click', () => {
    ctx.setView?.('stopwatch');
  });
  panel.querySelector('#companion-guide-toggle')?.addEventListener('click', () => {
    ctx.companionGuideOpen = !ctx.companionGuideOpen;
    ctx.renderActive?.();
  });
}
