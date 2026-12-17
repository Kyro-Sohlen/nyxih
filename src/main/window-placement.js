'use strict';

/**
 * Pure window placement math for `placeOnDisplay` in window.js.
 *
 * `fallback(area)` returns coordinates RELATIVE to the display's work area.
 * It used to include `area.x`/`area.y` itself while placeOnDisplay added the
 * work-area origin again, which pushed windows off the left edge on a monitor
 * with negative coordinates (e.g. a secondary display placed left of primary:
 * x=-1920 became -3840+offset). Keep the math testable without Electron.
 */

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * @param {{x?: number, y?: number, width: number, height: number, area: {x:number,y:number,width:number,height:number}, fallback?: Function, sameDisplay?: boolean}} input
 * @returns {{x: number, y: number}}
 */
function placeWindow({ x, y, width, height, area, fallback = null, sameDisplay = true }) {
  const numeric = Number.isFinite(x) && Number.isFinite(y);
  if (!numeric || !sameDisplay) {
    const offset = fallback
      ? fallback(area)
      : numeric
        ? { x: (area.width - width) / 2, y: (area.height - height) / 2 }
        : { x: 24, y: 48 };
    return {
      x: Math.round(area.x + offset.x),
      y: Math.round(area.y + offset.y)
    };
  }
  return {
    x: clamp(Math.round(x), area.x, area.x + area.width - width),
    y: clamp(Math.round(y), area.y, area.y + area.height - height)
  };
}

/**
 * Center a window of `width`×`height` inside a work area, keeping the origin
 * when the window is larger than the area (never pushes it off-screen).
 */
function centeredWindow({ width, height, area }) {
  const w = Math.min(Number(width) || 0, area.width);
  const h = Math.min(Number(height) || 0, area.height);
  return {
    x: Math.round(area.x + Math.max(0, (area.width - w) / 2)),
    y: Math.round(area.y + Math.max(0, (area.height - h) / 2))
  };
}

module.exports = { placeWindow, centeredWindow };
