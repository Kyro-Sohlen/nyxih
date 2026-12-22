/**
 * Build a compact stash-search regex for a Rapid Buy listing from the trade
 * stats the user actually searched with (and that listing's real mod lines).
 *
 * The game's stash search is case-insensitive and matches each tooltip line
 * separately. Quoted terms are ANDed, `|` inside a quoted term is OR. We keep
 * the result within the game's 250-character search limit.
 *
 * Pure UMD so the Trade Search window, Rapid Buy window and Node tests can all
 * use exactly the same logic.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NyxihRapidBuyRegex = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_REGEX_LENGTH = 250;
  const PLACEHOLDER = '\u0001';

  function normalize(value) {
    return String(value || '')
      .replace(/\r/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function patternFromText(value) {
    let text = normalize(value);
    if (!text) return '';
    // Trade templates use #; some stat descriptions carry numeric ranges in
    // parentheses. Both become one numeric wildcard that also matches decimals.
    text = text.replace(/\([^)]*\)/g, (chunk) =>
      /[#0-9]/.test(chunk) ? PLACEHOLDER : chunk
    );
    text = text.replace(/#+/g, PLACEHOLDER);
    text = text.replace(/\d+(?:\.\d+)?/g, PLACEHOLDER);
    text = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(PLACEHOLDER, 'g'), '[0-9]+(?:\\.[0-9]+)?');
    // A leading plus in a template can be optional in the actual tooltip.
    text = text.replace(/\\\+\s*\[0-9\]/g, '\\+?[0-9]');
    text = text.replace(/\s+/g, ' ').trim();
    return text;
  }

  function validPattern(pattern) {
    try {
      return new RegExp(pattern, 'i');
    } catch {
      return null;
    }
  }

  function listingHaystack(listing) {
    const mods = Array.isArray(listing?.mods) ? listing.mods : [];
    const properties = Array.isArray(listing?.preview?.properties)
      ? listing.preview.properties
      : [];
    return [
      listing?.name || '',
      listing?.typeLine || '',
      listing?.baseType || '',
      ...mods.map((mod) => mod?.text || ''),
      ...properties.map((property) => `${property?.name || ''} ${(property?.values || []).join(' ')}`)
    ].join('\n');
  }

  function quoteTerm(pattern) {
    return `"${String(pattern).replace(/"/g, '')}"`;
  }

  /**
   * @param {{stats?:Array<{id?:string,text?:string}>, listing?:object}} input
   * @returns {{regex:string, terms:string[], matchedStats:number}}
   */
  function buildHighlightRegex({ stats = [], listing = {} } = {}) {
    const usedStats = Array.isArray(stats)
      ? stats.filter((stat) => stat && (stat.id || stat.text))
      : [];
    const mods = Array.isArray(listing?.mods) ? listing.mods : [];
    const haystack = listingHaystack(listing);
    const terms = [];
    let matchedStats = 0;
    const pushTerm = (patterns) => {
      const unique = [...new Set(patterns.map((entry) => normalize(entry)).filter(Boolean))];
      if (!unique.length) return;
      // Use a plain capturing group: older PoE regex parsing expects (...).
      const term = unique.map((entry) => `(${entry})`).join('|');
      if (!terms.includes(term)) terms.push(term);
    };

    for (const stat of usedStats) {
      const patterns = [];
      let matched = false;
      if (stat.id) {
        const direct = mods.filter((mod) => String(mod?.statId || '') === String(stat.id));
        for (const mod of direct) {
          const pattern = patternFromText(mod.text);
          if (pattern) {
            patterns.push(pattern);
            matched = true;
          }
        }
      }
      if (!matched && stat.text) {
        const template = patternFromText(stat.text);
        const regex = template ? validPattern(template) : null;
        if (regex && regex.test(haystack)) {
          patterns.push(template);
          matched = true;
        }
      }
      if (matched) {
        matchedStats += 1;
        pushTerm(patterns);
      }
    }

    // No search-stat terms matched this listing (pseudo stats/properties).
    // Fall back to its concrete mod lines, then to its base/name line.
    if (!terms.length) {
      for (const mod of mods) {
        if (mod?.text) {
          const pattern = patternFromText(mod.text);
          if (pattern) terms.push(pattern);
        }
        if (terms.length >= 2) break;
      }
    }
    if (!terms.length && (listing?.typeLine || listing?.name)) {
      const pattern = patternFromText(listing.typeLine || listing.name);
      if (pattern) terms.push(pattern);
    }

    let regex = '';
    for (const term of terms) {
      const quoted = quoteTerm(term);
      if (!quoted || quoted.length > MAX_REGEX_LENGTH) continue;
      if (regex.length + quoted.length > MAX_REGEX_LENGTH) break;
      regex += quoted;
    }
    return { regex, terms, matchedStats };
  }

  return { MAX_REGEX_LENGTH, patternFromText, buildHighlightRegex };
});
