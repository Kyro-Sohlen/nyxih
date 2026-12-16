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
   * Per-item-class art buckets. GGG does not draw one fixed art size: two-hand
   * weapons and spears are tall, one-hand weapons and body armour sit in the
   * middle, gloves/helmets/boots are smaller, shields/foci smaller again, and
   * belts, flasks, charms, rings and tablets stay close to their natural icon
   * size. The CSS caps each bucket without ever upscaling the source art.
   */
  function artSizeFor(listing = {}) {
    const source = [
      listing.itemClass,
      listing.preview && listing.preview.itemClass,
      listing.baseType,
      listing.typeLine
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!source) return '';
    const itemClass = String(listing.itemClass || listing.preview?.itemClass || '').toLowerCase();
    const typeLine = String(listing.typeLine || '').toLowerCase();
    const base = String(listing.baseType || listing.typeLine || '').toLowerCase();
    const all = `${itemClass} ${base}`;

    // Gems can be named "Charm Bounty", "Conductive Runes", etc. — the gem
    // flag/class must win over the base-name heuristics below.
    if (listing.gem || (listing.preview && listing.preview.gem) || /\b(?:skill gems?|support gems?|meta gems?|gems?)\b/.test(itemClass)) {
      return 'gem';
    }
    // PoE2 Talismans live in the weapon category; they are not amulets.
    if (/\btalismans?\b/.test(all)) return 'talisman';
    // Accessories/jewellery/gems first: base names like "Plate Belt" or
    // "Ruby Charm" must not be mistaken for armour or a plain jewel.
    if (/\brings?\b/.test(all)) return 'ring';
    if (/\bamulets?\b/.test(all)) return 'amulet';
    if (/\bbelts?\b|\bsashes?\b/.test(all)) return 'belt';
    if (/\bflasks?\b/.test(all)) return 'flask';
    if (/\bcharms?\b/.test(all)) return 'charm';
    if (/\bjewels?\b|\b(?:diamond|emerald|sapphire|ruby|timeless jewel|time-lost)\b/.test(all)) return 'jewel';
    if (/\btablets?\b/.test(all)) return 'tablet';
    if (/\b(?:waystones?|maps?|logbooks?)\b/.test(all)) return 'map';
    if (
      /\bcurrency\b|\bstack\b|\b(?:omens?\s+of|soul cores?|idols?|alloys?|essences?|fossils?|scarabs?|oils?|invitations?|tinctures?|contracts?|blueprints?|fragments?|ribs?|wombgifts?|relics?)\b/.test(
        all
      )
    ) {
      return 'currency';
    }
    if (/\b(?:skill gems?|support gems?|gems?)\b/.test(all)) return 'gem';
    if (/\bdivination cards?\b/.test(all)) return 'card';
    if (/\b(?:bucklers?|shields?|targes?)\b/.test(all)) return 'shield';
    if (/\b(?:foci|focus(?:es)?)\b/.test(all)) return 'focus';
    if (/\bquivers?\b/.test(all)) return 'quiver';
    if (/\b(?:helmets?|greathelms?|helm|mask|hood|crown|circlet|bascinet|burgonet)\b/.test(all)) return 'helmet';
    if (/\b(?:gloves?|mitts?|gauntlets?|bracers?)\b/.test(all)) return 'gloves';
    if (/\b(?:boots?|greaves?|shoes?|sandals?)\b/.test(all)) return 'boots';
    // PoE2 trap weapons are compact devices, not full-size weapons.
    if (/\btraps?\b|\bkit\b|\bdevice\b|\bsaw blade\b/.test(all)) return 'trap';

    // Weapons: two-hand height first, then one-hand and light weapons.
    if (/\bspears?\b/.test(all)) return 'spear';
    if (/\b(?:two[- ]hand(?:ed)?|2h)\b|\bbows?\b|\bcrossbows?\b|\bstaffs?\b|\bstaves?\b|\bquarterstaffs?\b|\bquarterstaves?\b|\bwarstaves?\b|\bgreatclubs?\b|\bgreatmaces?\b|\bmauls?\b|\bgreatswords?\b|\bgreataxes?\b|\bwarhammers?\b|\blongswords?\b|\bclaymores?\b|\bpikes?\b|\bhalberds?\b|\bglaives?\b|\bpoleaxes?\b/.test(all)) {
      return 'two-hand';
    }
    if (/\b(?:daggers?|claws?|knife|knives|stilettos?|needles?|dirks?|kris|poignards?|sais?)\b/.test(all)) return 'dagger';
    if (/\b(?:one[- ]hand(?:ed)?|1h)\b|\b(?:swords?|shortswords?|broadswords?|kopis|cutlass(?:es)?|scimitars?|falchions?|sabres?|rapiers?|estocs?|axes?|maces?|sceptres?|wands?|flails?)\b/.test(all)) {
      return 'one-hand';
    }
    // Armour slots last (base names like "Pathfinder Coat" don't say armour).
    if (/\b(?:body armours?|body armour|armours?|chest|cuirass|vest|robe|raiment|mantle|veil|curtain|tunic|garb|coat|brigandine|plate|mail)\b/.test(all)) return 'armour';
    // Runes are small currency icons (natural art 47x47). Checked after
    // weapons/armour so "Rune Dagger" stays a dagger; catches ordinary runes,
    // "Warding Rune of ..." and unique "Legacy of ..." runes (typeLine "Rune").
    if (
      /^\s*runes?\s*$/.test(itemClass) ||
      /(?:^|\s)runes?\b/.test(base) ||
      /(?:^|\s)runes?\b/.test(typeLine) ||
      /^legacy of\b/.test(base)
    ) {
      return 'rune';
    }
    return '';
  }

  return { magnitudeRange, tierClass, modAffixes, modHoverText, listedAgo, artSizeFor };
});
