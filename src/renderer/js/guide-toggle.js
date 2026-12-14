'use strict';

const mark = document.getElementById('guide-i');
let latest = null;

function apply(state) {
  latest = state;
  mark.classList.toggle('is-on', Boolean(state?.mini?.guideOn));
}

mark.addEventListener('click', () => {
  if (!latest?.mini) return;
  window.sarn.miniCommand({ action: 'guide', value: !latest.mini.guideOn });
});

window.sarn.getState().then(apply).catch(() => {});
window.sarn.onState(apply);

window.addEventListener('error', (event) => {
  window.sarn.reportError({
    type: 'guide-toggle',
    message: event.message,
    stack: event.error && event.error.stack
  });
});
