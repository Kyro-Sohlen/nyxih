const lens = document.getElementById('lens');

// Lens clicks and dragging are owned by the main process via the global mouse
// hook. PoE's mouse capture means Chromium can see hover but not the click, so a
// DOM fallback is still needed when the hook misses the click. The main process
// de-duplicates a DOM click that arrives right after a hooked one.
lens.addEventListener('click', (event) => {
  event.preventDefault();
  event.stopPropagation();
  window.sarn.toggleCompanion();
});
window.sarn.onState((state) => {
  lens.classList.toggle('is-open', Boolean(state && state.companionOpen));
});

window.addEventListener('error', (event) => {
  window.sarn.reportError({ type: 'icon', message: event.message, stack: event.error && event.error.stack });
});
