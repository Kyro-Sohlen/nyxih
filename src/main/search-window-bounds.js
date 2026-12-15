'use strict';

/**
 * Bounds logic for the Trade Search window's expand/restore button.
 *
 * The old check (`width >= 1800`) only worked on wide monitors and trusted the
 * persisted bounds, which rememberPosition overwrote with the expanded bounds —
 * so the second click could not find the original size. Keep pure so the toggle
 * is testable without Electron.
 */

const DEFAULT_SEARCH = { width: 1400, height: 900 };

function isExpandedBounds(current, area) {
  if (!current || !area) return false;
  return current.width >= area.width - 80 && current.height >= area.height - 80;
}

function normalSearchBounds({ stored, area }) {
  if (
    stored &&
    Number.isFinite(stored.x) &&
    Number.isFinite(stored.y) &&
    Number.isFinite(stored.width) &&
    Number.isFinite(stored.height) &&
    stored.width >= 1000 &&
    stored.height >= 650 &&
    !isExpandedBounds(stored, area)
  ) {
    return { x: stored.x, y: stored.y, width: stored.width, height: stored.height };
  }
  const width = Math.min(DEFAULT_SEARCH.width, Math.max(1000, area.width - 40));
  const height = Math.min(DEFAULT_SEARCH.height, Math.max(650, area.height - 40));
  return {
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + (area.height - height) / 2),
    width,
    height
  };
}

/**
 * @param {{current: object, stored?: object|null, area: object, restore?: object|null, expanded?: boolean}} input
 * @returns {{expanded: boolean, restore: object|null, bounds: object}}
 */
function toggleSearchWindow({ current, stored = null, area, restore = null, expanded = false }) {
  if (expanded || restore || isExpandedBounds(current, area)) {
    return {
      expanded: false,
      restore: null,
      bounds: restore || normalSearchBounds({ stored, area })
    };
  }
  return {
    expanded: true,
    restore: { x: current.x, y: current.y, width: current.width, height: current.height },
    bounds: {
      x: area.x + 20,
      y: area.y + 20,
      width: Math.max(360, area.width - 40),
      height: Math.max(320, area.height - 40)
    }
  };
}

module.exports = { toggleSearchWindow, isExpandedBounds, normalSearchBounds, DEFAULT_SEARCH };
