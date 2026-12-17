'use strict';

/**
 * Rows of a rounded rectangle for BrowserWindow.setShape(). Only the corner
 * rows plus one tall middle rectangle are emitted, so even a full-height
 * companion window is just ~37 rects per resize.
 */
function roundedRectShape(width, height, radius) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const r = Math.max(0, Math.min(Math.round(radius), Math.floor(w / 2), Math.floor(h / 2)));
  if (!r) return [{ x: 0, y: 0, width: w, height: h }];
  const rects = [];
  const cornerRow = (y, distanceFromCentre) => {
    const half = Math.sqrt(Math.max(0, r * r - distanceFromCentre * distanceFromCentre));
    const inset = Math.ceil(r - half);
    const rowWidth = w - inset * 2;
    if (rowWidth > 0) rects.push({ x: inset, y, width: rowWidth, height: 1 });
  };
  for (let y = 0; y < r; y += 1) cornerRow(y, r - 0.5 - y);
  if (h - 2 * r > 0) rects.push({ x: 0, y: r, width: w, height: h - 2 * r });
  for (let y = h - r; y < h; y += 1) cornerRow(y, y + 0.5 - (h - r));
  return rects;
}

/**
 * Match an opaque window's native region to its rounded CSS shell.
 *
 * The window backing colour is rectangular, so without a region it peeks out
 * beyond the shell's rounded corners (a "double corner", obvious when the dark
 * companion rail sits on a light theme). Shaping keeps the opaque window (no
 * transparent-window flash) while cutting the corners away to reveal the game
 * or desktop. Radius comes from the shell CSS so the two cannot drift; hidden,
 * maximised and full-screen states use a square/full region.
 */
function shapeWindowToShell(win, selector) {
  let radius = 0;
  // Windows 11 adds an invisible DWM resize border around frameless windows.
  // BrowserWindow bounds/content sizes describe the content, while setShape
  // coordinates are relative to the outer HWND, so the rounded region has to
  // be offset by the border on the left/top. The renderer's outer/inner sizes
  // give that border in DIPs without a native addon.
  let offsetX = 0;
  let offsetY = 0;
  let bottomY = 0;
  let pending = null;
  const apply = () => {
    if (!win || win.isDestroyed()) return;
    try {
      const [width, height] = win.getContentSize();
      if (!(width > 0 && height > 0)) return;
      const active = win.isMaximized() || win.isFullScreen() ? 0 : radius;
      if (!active) {
        // Cover the whole outer window so a maximised/full-screen window is
        // never clipped by the invisible border.
        win.setShape([{ x: 0, y: 0, width: width + offsetX * 2, height: height + offsetY + bottomY }]);
        return;
      }
      win.setShape(
        roundedRectShape(width, height, active).map((rect) => ({
          ...rect,
          x: rect.x + offsetX,
          y: rect.y + offsetY
        }))
      );
    } catch {
      /* shaping is best effort; an unshaped window still renders normally */
    }
  };
  const schedule = () => {
    if (pending || win.isDestroyed()) return;
    pending = setTimeout(() => {
      pending = null;
      apply();
    }, 0);
    pending.unref?.();
  };
  const loadMetrics = async () => {
    if (win.isDestroyed()) return;
    try {
      const raw = await win.webContents.executeJavaScript(
        `(() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          const radius = el ? getComputedStyle(el).borderTopLeftRadius : '0px';
          return {
            radius,
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            outerWidth: window.outerWidth,
            outerHeight: window.outerHeight
          };
        })()`
      );
      radius = Number.parseFloat(raw?.radius) || 0;
      const side = Math.max(0, Math.round(((raw?.outerWidth || 0) - (raw?.innerWidth || 0)) / 2));
      const extraHeight = Math.max(0, Math.round((raw?.outerHeight || 0) - (raw?.innerHeight || 0)));
      offsetX = side;
      offsetY = Math.max(0, extraHeight - side);
      bottomY = Math.max(0, extraHeight - offsetY);
    } catch {
      radius = 0;
      offsetX = 0;
      offsetY = 0;
      bottomY = 0;
    }
    apply();
  };
  win.webContents.once('did-finish-load', () => { void loadMetrics(); });
  win.on('ready-to-show', apply);
  win.on('show', () => {
    apply();
    void loadMetrics();
  });
  for (const event of ['resize', 'resized']) {
    win.on(event, schedule);
  }
  for (const event of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) {
    win.on(event, () => {
      schedule();
      void loadMetrics();
    });
  }
}

module.exports = { roundedRectShape, shapeWindowToShell };
