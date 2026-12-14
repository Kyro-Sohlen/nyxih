const lens = document.getElementById('lens');

// Lens clicks and dragging are owned by the main process via the global mouse
// hook. PoE's mouse capture means Chromium can see hover but not the click, so a
// de-duplicated DOM fallback is still needed when the hook misses the click.
let lensDown = null;
let pointerDrag = null;

// Native DOM dragging: the lens window stays non-activating, but Chromium still
// receives pointer events here. Pointer capture keeps the drag alive outside the
// 56x56 window, independent of the game's mouse capture / low-level hook drops.
document.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  pointerDrag = {
    id: event.pointerId,
    startX: event.screenX,
    startY: event.screenY,
    moved: false
  };
  try {
    lens.setPointerCapture(event.pointerId);
  } catch {
    /* pointer capture is best effort */
  }
  window.nyxih.iconDrag?.({ phase: 'start', x: event.screenX, y: event.screenY });
});
window.addEventListener('pointermove', (event) => {
  if (!pointerDrag || event.pointerId !== pointerDrag.id) return;
  const moved = Math.hypot(
    event.screenX - pointerDrag.startX,
    event.screenY - pointerDrag.startY
  );
  if (!pointerDrag.moved && moved < 8) return;
  pointerDrag.moved = true;
  window.nyxih.iconDrag?.({ phase: 'move', x: event.screenX, y: event.screenY });
});
const endPointerDrag = (event) => {
  if (!pointerDrag || event.pointerId !== pointerDrag.id) return;
  pointerDrag = null;
  window.nyxih.iconDrag?.({ phase: 'end', x: event.screenX, y: event.screenY });
  try {
    lens.releasePointerCapture(event.pointerId);
  } catch {
    /* already released */
  }
};
window.addEventListener('pointerup', endPointerDrag);
window.addEventListener('pointercancel', endPointerDrag);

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
  if (moved < 12) window.nyxih.toggleCompanion();
});
window.nyxih.onState((state) => {
  lens.classList.toggle('is-open', Boolean(state && state.companionOpen));
});

window.addEventListener('error', (event) => {
  window.nyxih.reportError({ type: 'icon', message: event.message, stack: event.error && event.error.stack });
});
