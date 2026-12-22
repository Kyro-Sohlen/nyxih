/**
 * Build a compact stash-search regex for a Rapid Buy listing from the trade
 * stats the user actually searched with (and that listing's real mod lines).
 *
 * Path of Exile treats unquoted spaces as logical AND and matches each item
 * tooltip line separately. A quoted multi-word phrase would therefore fail
 * whenever the game wraps that phrase onto a new line. We quote each token
 * separately and join them with an unquoted space: every word must appear on
 * some line of the item, regardless of wrapping. Regex tokens (the numeric
 * wildcard) keep working inside quotes.
 *
 * Copied items also print roll ranges after the current roll, for example
 * `25(21-37)%`. The numeric wildcard accepts digits, decimal points,
 * parentheses and hyphens so the current roll and its range both match.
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
  const NUMERIC_WILDCARD = '[0-9.()-]+';

  function normalize(value) {
    return String(value || '')
      .replace(/\r/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function patternFromText(value) {
    let text = normalize(value);
    if (!text) return '';
    // A copied item line can include the roll range directly after the roll:
    // 25(21-37)%. Consume both as one wildcard rather than expecting a literal
    // opening parenthesis after the current number.
    text = text.replace(/\d+(?:\.\d+)?\s*\([^)]*\)/g, PLACEHOLDER);
    // Trade templates use #; other numeric brackets/ranges also become a
    // numeric wildcard.
    text = text.replace(/\([^)]*\)/g, (chunk) =>
      /[#0-9]/.test(chunk) ? PLACEHOLDER : chunk
    );
    text = text.replace(/#+/g, PLACEHOLDER);
    text = text.replace(/\d+(?:\.\d+)?/g, PLACEHOLDER);
    text = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(PLACEHOLDER, 'g'), NUMERIC_WILDCARD);
    // A leading plus in a template can be optional in the actual tooltip.
    text = text.replace(/\\\+(?=\[0-9\.\(\)\-\]\+)/g, '\\+?');
    return text.replace(/\s+/g, ' ').trim();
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

  function tokenPriority(token) {
    let score = token.length;
    // Keep the numeric part first when the 250-character budget is tight.
    if (/\[|%|\d/.test(token)) score += 100;
    return score;
  }

  /**
   * Turn one concrete mod pattern into quoted single-word tokens separated by
   * unquoted spaces. That is Path of Exile's logical AND, and because every
   * token is a single word no required phrase can cross a tooltip line wrap.
   */
  function stashTokens(pattern) {
    return String(pattern || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((token) => `"${token.replace(/"/g, '')}"`)
      .join(' ');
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
      // The first concrete line is enough. Multiple alternatives for one stat
      // must not become separate AND groups (that would require both rolls).
      const term = unique[0];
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
    const seen = new Set();
    for (const term of terms) {
      const tokens = [...new Set(String(term).trim().split(/\s+/).filter(Boolean))].sort(
        (left, right) => tokenPriority(right) - tokenPriority(left)
      );
      for (const token of tokens) {
        const quoted = stashTokens(token);
        if (!quoted || seen.has(quoted)) continue;
        const separator = regex ? 1 : 0;
        if (regex.length + separator + quoted.length > MAX_REGEX_LENGTH) continue;
        regex += `${separator ? ' ' : ''}${quoted}`;
        seen.add(quoted);
      }
    }
    return { regex, terms, matchedStats };
  }

  return { MAX_REGEX_LENGTH, patternFromText, stashTokens, buildHighlightRegex };
});
