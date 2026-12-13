const lens = document.getElementById('lens');

// Lens clicks and dragging are owned by the main process via the global mouse
// hook. PoE's mouse capture means Chromium can see hover but not the click, so a
// de-duplicated DOM fallback is still needed when the hook misses the click.
let lensDown = null;
lens.addEventListener('mousedown', (event) => {
  lensDown = { x: event.screenX, y: event.screenY };
});
lens.addEventListener('click', (event) => {
  event.preventDefault();
  event.stopPropagation();
  const moved = lensDown
    ? Math.hypot(event.screenX - lensDown.x, event.screenY - lensDown.y)
    : 0;
  lensDown = null;
  if (moved < 12) window.sarn.toggleCompanion();
});
window.sarn.onState((state) => {
  lens.classList.toggle('is-open', Boolean(state && state.companionOpen));
});

window.addEventListener('error', (event) => {
  window.sarn.reportError({ type: 'icon', message: event.message, stack: event.error && event.error.stack });
});
