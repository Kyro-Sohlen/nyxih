'use strict';

const mark = document.getElementById('guide-i');

function apply(state) {
  mark.classList.toggle('is-on', Boolean(state?.mini?.guideOn));
}

window.sarn.getState().then(apply).catch(() => {});
window.sarn.onState(apply);

window.addEventListener('error', (event) => {
  window.sarn.reportError({
    type: 'guide-toggle',
    message: event.message,
    stack: event.error && event.error.stack
  });
});
