/**
 * Tracks the game chosen in Settings, separately from the game currently shown
 * in Trade Search. A cross-game Builds import may view the other game without
 * changing the setting. Generic state broadcasts must therefore not re-apply
 * an unchanged Settings profile over the imported search.
 * (Also unit-tested in Node. Loaded before search.js.)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NyxihSearchGameProfile = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function valid(game) {
    return game === 'poe1' || game === 'poe2';
  }

  function createProfileTracker(initial = null) {
    let current = valid(initial) ? initial : null;
    return {
      observe(next) {
        if (!valid(next) || next === current) return false;
        current = next;
        return true;
      },
      get current() {
        return current;
      }
    };
  }

  return { createProfileTracker };
});
