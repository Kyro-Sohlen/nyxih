'use strict';

/**
 * Greedy multi-line trade stat matcher.
 *
 * Some printed modifier lines are only one part of a single official trade
 * stat: Timeless Jewel conquest lines, long unique modifiers that wrap onto a
 * second line, multi-line base implicits and wrapped rune modifiers. Instead of
 * hard-coding those shapes in the parser, the resolver walks the parsed lines
 * in order and asks the official stat index:
 *
 *   1. resolve the current line by itself; an exact match consumes one line;
 *   2. otherwise join the next line, then the next, and resolve the joined
 *      text; the first exact match consumes the whole span as one stat;
 *   3. otherwise leave the line unmatched so the UI can show it as not
 *      searched.
 *
 * The matcher only groups lines. Ids, template text and types come from the
 * caller's official-index lookup; a matched span is never allowed to drift
 * into another family. Annotated clipboard lines remain authoritative, so a
 * (desecrated)/(implicit)/(rune) span can only resolve inside that family.
 */

// Longest official stat text in the PoE1/PoE2 tables is eight lines.
const MAX_SEQUENCE_LINES = 8;

// A line's own result is final only when it came from the official index (or an
// exact matrix mapping). Offline aliases and fuzzy guesses are both guesses: a
// longer official match must win over them, because a half-line alias can point
// at the combined stat that the next printed line completes.
function isStrongMatch(stat) {
  return Boolean(stat) && stat.confidence === 'exact';
}

function typeOf(mod) {
  return String((mod && mod.type) || 'explicit');
}

// Unannotated parser guesses that may surround an annotated line in one printed
// stat. Any other unannotated non-explicit family is a deliberate parser signal
// and must not be crossed.
const AMBIGUOUS_UNANNOTATED_TYPES = new Set(['explicit', 'implicit']);

/**
 * Whether consecutive lines may describe one printed stat.
 * @returns {{type: string, annotated: boolean} | null}
 */
function sequenceFamily(mods) {
  if (!Array.isArray(mods) || !mods.length) return null;
  let annotatedType = null;
  for (const mod of mods) {
    if (!mod || mod.condition) return null;
    const type = typeOf(mod);
    if (type === 'unknown' || type === 'corrupted') return null;
    if (mod.annotated) {
      if (annotatedType && annotatedType !== type) return null;
      annotatedType = type;
    }
  }
  if (annotatedType) {
    for (const mod of mods) {
      if (mod.annotated) {
        if (typeOf(mod) !== annotatedType) return null;
      } else if (!AMBIGUOUS_UNANNOTATED_TYPES.has(typeOf(mod))) {
        return null;
      }
    }
    return { type: annotatedType, annotated: true };
  }
  const type = typeOf(mods[0]);
  if (mods.some((mod) => typeOf(mod) !== type)) return null;
  return { type, annotated: false };
}

/**
 * Unannotated families are parser guesses, not clipboard-authored evidence.
 * Base-implicit heuristics and partial unique layouts can leave adjacent lines
 * of one printed stat labelled a mix of implicit and explicit. Let such a span
 * try the official index with explicit preferred, but only in the matcher; an
 * annotated conflict is still final and never reaches this fallback.
 */
function ambiguousUnannotatedFamily(mods) {
  if (!Array.isArray(mods) || !mods.length) return null;
  if (mods.some((mod) => mod.annotated || mod.condition)) return null;
  const types = new Set(mods.map(typeOf));
  if (types.size < 2 || [...types].some((type) => type !== 'explicit' && type !== 'implicit')) {
    return null;
  }
  return { type: 'explicit', annotated: false };
}

/**
 * Present a matched span as one modifier. Ids and template text are filled in
 * by the caller from the official index; the printed values and the first
 * line's display/affix metadata are kept for roll bounds and grouping.
 */
function joinSequence(mods, family) {
  const first = mods[0];
  const values = [];
  for (const mod of mods) {
    if (Array.isArray(mod.values)) values.push(...mod.values);
  }
  // Use only a range printed on one of the span's own lines. A band applied by
  // a unique layout describes just that line; carrying it onto the whole
  // joined stat would invent a range for the combined text.
  const bounds =
    mods
      .map((mod) => (mod.boundsFromLayout ? null : mod.bounds))
      .find((band) => band && Number.isFinite(band.min) && Number.isFinite(band.max)) || null;
  return {
    ...first,
    text: mods.map((mod) => String(mod.text || '').trim()).filter(Boolean).join('\n'),
    display: mods
      .map((mod) => mod.display || mod.text || '')
      .filter(Boolean)
      .join(' ')
      // Empty option placeholders are not part of the official stat text.
      .replace(/\(\s*\)/g, ''),
    type: family.type,
    annotated: family.annotated,
    // Carry the annotated family on the joined row (the suffix may have been
    // printed only on its last line). Without a label an annotated implicit
    // span would enter the PoE2 implicit-to-rune fallback, borrowing another
    // family instead of staying strict.
    label: family.annotated
      ? first.type === family.type && first.label
        ? first.label
        : family.type
      : first.label,
    // "— Unscalable Value" is a property of the completed roll, not permission
    // to ignore the printed stat. The parser strips that suffix before matching;
    // carry its presence to the joined span so the resulting filter is a
    // presence constraint with no numeric threshold.
    unscalable: mods.some((mod) => Boolean(mod.unscalable)),
    values,
    bounds,
    boundsFromLayout: false,
    sequence: { lines: mods.length }
  };
}

/**
 * Resolve ordered parsed modifier lines, consuming the earliest exact span.
 *
 * @param {object[]} mods ordered parsed modifier lines
 * @param {{
 *   resolveLine: (mod: object) => object,
 *   resolveSpan: (joinedMod: object) => object | null,
 *   maxLines?: number
 * }} options
 *   resolveLine resolves one line with the normal resolver. resolveSpan resolves
 *   a joined span against the official index only (no fuzzy/alias fallback) and
 *   returns the usual {mod, stat, ...} shape. Both callbacks may return a null
 *   stat; the line stays in the returned list either way.
 * @returns {object[]} one entry per consumed span or unmatched line, in order.
 */
function resolveModSequence(mods, { resolveLine, resolveSpan, maxLines = MAX_SEQUENCE_LINES } = {}) {
  if (!Array.isArray(mods) || !mods.length) return [];
  if (typeof resolveLine !== 'function' || typeof resolveSpan !== 'function') {
    throw new TypeError('resolveModSequence needs resolveLine and resolveSpan callbacks');
  }
  const lines = mods.map((mod) => resolveLine(mod));
  const out = [];
  const spanLimit = Math.max(1, Math.min(MAX_SEQUENCE_LINES, Math.trunc(Number(maxLines)) || MAX_SEQUENCE_LINES));
  for (let start = 0; start < mods.length; ) {
    const single = lines[start] || { mod: mods[start], stat: null };
    if (isStrongMatch(single.stat)) {
      out.push(single);
      start += 1;
      continue;
    }
    let match = null;
    const last = Math.min(mods.length, start + spanLimit);
    for (let end = start + 1; end < last; end += 1) {
      const span = mods.slice(start, end + 1);
      let family = sequenceFamily(span);
      if (!family) {
        family = ambiguousUnannotatedFamily(span);
        // An annotated family conflict cannot be repaired by adding more lines.
        if (!family) break;
      }
      const joined = joinSequence(span, family);
      const entry = resolveSpan(joined);
      if (entry && entry.stat) {
        match = { entry, length: span.length };
        break;
      }
    }
    if (match) {
      out.push(match.entry);
      start += match.length;
      continue;
    }
    out.push(single);
    start += 1;
  }
  return out;
}

module.exports = {
  resolveModSequence,
  sequenceFamily,
  ambiguousUnannotatedFamily,
  joinSequence,
  isStrongMatch,
  MAX_SEQUENCE_LINES
};
