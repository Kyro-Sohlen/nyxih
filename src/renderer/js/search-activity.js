/**
 * Pure labels/timing helpers for Trade Search activity feedback
 * (also unit-tested in Node). Loaded before search.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NyxihSearchActivity = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MESSAGES = {
    init: {
      text: 'Loading official trade filters…',
      button: 'Loading…',
      chip: 'Loading…'
    },
    search: {
      text: 'Searching the trade site…',
      button: 'Searching…',
      chip: 'Searching…'
    },
    import: {
      text: 'Opening search in Nyxih Trade…',
      button: 'Opening…',
      chip: 'Opening…'
    },
    sort: {
      text: 'Sorting on the trade server…',
      button: 'Sorting…',
      chip: 'Sorting…'
    },
    more: {
      text: 'Loading more listings…',
      button: 'Loading…',
      chip: ''
    }
  };
  // Keys that make the Search button itself busy. Load-more has its own button.
  const BUSY_KEYS = ['search', 'import', 'sort', 'init'];

  function elapsedLabel(ms) {
    const seconds = Math.max(0, Number(ms) || 0) / 1000;
    if (seconds < 10) return `${seconds.toFixed(1)}s`;
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}m ${String(whole % 60).padStart(2, '0')}s`;
  }

  function label(key) {
    return MESSAGES[key] || MESSAGES.search;
  }

  function busyKey(keys) {
    const list = Array.isArray(keys) ? keys : [];
    for (const key of BUSY_KEYS) {
      if (list.includes(key)) return key;
    }
    return '';
  }

  return { MESSAGES, BUSY_KEYS, elapsedLabel, label, busyKey };
});
