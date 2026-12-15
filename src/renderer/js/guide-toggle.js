'use strict';

const mark = document.getElementById('guide-i');
let latest = null;

function apply(state) {
  latest = state;
  mark.classList.toggle('is-on', Boolean(state?.mini?.guideOn));
}

mark.addEventListener('click', () => {
  if (!latest?.mini) return;
  // Native-window mode: the DOM click is the single owner. In the one-DOM
  // overlay experiment main's global mouse hook owns the toggle instead, so
  // firing here as well toggled the guide twice (the Helper appeared to
  // reload instead of closing).
  if (latest.overlayHost) return;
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
