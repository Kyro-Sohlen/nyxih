'use strict';

const mark = document.getElementById('guide-i');
let latest = null;

function apply(state) {
  latest = state;
  mark.classList.toggle('is-on', Boolean(state?.mini?.guideOn));
}

mark.addEventListener('click', () => {
  if (!latest?.mini) return;
  window.nyxih.miniCommand({ action: 'guide', value: !latest.mini.guideOn });
});

window.nyxih.getState().then(apply).catch(() => {});
window.nyxih.onState(apply);

window.addEventListener('error', (event) => {
  window.nyxih.reportError({
    type: 'guide-toggle',
    message: event.message,
    stack: event.error && event.error.stack
  });
});
