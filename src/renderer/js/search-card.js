/**
 * Pure presentation helpers for trade-search listing cards.
 * Loaded before search.js; also unit-tested in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NyxihSearchCard = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function magnitudeNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function magnitudeRange(magnitudes) {
    const values = (Array.isArray(magnitudes) ? magnitudes : [])
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return null;
        let min = magnitudeNumber(entry.min);
        let max = magnitudeNumber(entry.max);
        if (min === null && max === null) {
          const value = magnitudeNumber(entry.value);
          if (value === null) return null;
          min = value;
          max = value;
        } else if (min === null) min = max;
        else if (max === null) max = min;
        return min === max ? String(min) : `${min}-${max}`;
      })
      .filter(Boolean);
    return values.join(' to ');
  }

  function tierClass(tier) {
    const value = String(tier || '').trim().toUpperCase();
    if (value.startsWith('P')) return 'prefix';
    if (value.startsWith('S')) return 'suffix';
    return 'other';
  }

  /**
   * Turn the raw affix metadata on a search mod into what GGG's trade item
   * tooltip shows on hover: tier + roll range on the left, mod name + required
   * level on the right.
   */
  function modAffixes(mod) {
    const affixes = Array.isArray(mod?.affixes) ? mod.affixes : [];
    return affixes
      .map((entry) => {
        const tier = String(entry?.tier || '').trim();
        const name = String(entry?.name || '').trim();
        const levelValue = magnitudeNumber(entry?.level);
        const range = magnitudeRange(entry?.magnitudes);
        const cls = tierClass(tier);
        const hoverTier = tier ? `${tier}${range ? `[${range}]` : ''}` : range ? `[${range}]` : '';
        const hoverName = name ? `${name}${levelValue !== null ? `(<=${levelValue})` : ''}` : '';
        return { tier, name, level: levelValue, range, cls, hoverTier, hoverName };
      })
      .filter((part) => part.tier || part.name || part.hoverTier || part.hoverName);
  }

  function modHoverText(mod) {
    const parts = modAffixes(mod);
    const tiers = parts.filter((part) => part.hoverTier).map((part) => part.hoverTier).join('+');
    const names = parts.filter((part) => part.hoverName).map((part) => part.hoverName).join('+');
    return [tiers, names].filter(Boolean).join(' ');
  }

  function listedAgo(indexed, now = Date.now()) {
    if (!indexed) return '';
    const time = Date.parse(indexed);
    if (!Number.isFinite(time)) return '';
    const seconds = Math.max(0, Math.floor((Number(now) - time) / 1000));
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
    const years = Math.floor(days / 365);
    return `${years} year${years === 1 ? '' : 's'} ago`;
  }

  /**
   * GGG-sized art buckets. Rings, amulets, jewels, flasks, gems, maps and
   * currency use small square art; belts are wide. Weapons, armour, boots and
   * gloves keep the tall art column.
   */
  function artSizeFor(listing = {}) {
    const classes = [
      listing.itemClass,
      listing.preview && listing.preview.itemClass,
      listing.baseType,
      listing.typeLine
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!classes) return '';
    if (
      /\b(?:rings?|amulets?|jewels?|flasks?|charms?|tinctures?|currency|gems?|maps?|waystones?|tablets?|relics?|idols?|contracts?|blueprints?|scarabs?|fossils?|essences?|oils?|invitations?|divination)\b/i.test(
        classes
      )
    ) {
      return 'small';
    }
    if (/\bbelts?\b/i.test(classes)) return 'medium';
    return '';
  }

  return { magnitudeRange, tierClass, modAffixes, modHoverText, listedAgo, artSizeFor };
});
