import POE2_AFFIXES from './regex-affixes-poe2.js';
import { quote } from './regex-core.js';

/** Rare tablets can have at most two prefixes and two suffixes. */
export const TABLET_AFFIX_LIMIT = 2;
export const TABLET_AFFIX_MAX = TABLET_AFFIX_LIMIT * 2;

const TABLET_TOKENS = POE2_AFFIXES.find((entry) => entry.name === 'tablet')?.tokens || [];
const BY_TEXT = new Map(TABLET_TOKENS.map((token) => [token.text, token]));

export function tabletAffixOf(text) {
  const affix = BY_TEXT.get(String(text || ''))?.affix;
  return affix === 'prefix' || affix === 'suffix' ? affix : '';
}

export function tabletAffixLabel(text) {
  const affix = tabletAffixOf(text);
  return affix === 'prefix' ? 'P' : affix === 'suffix' ? 'S' : '?';
}

/**
 * Only the mandatory modifiers occupy actual affix slots. Optional / extra
 * entries are alternatives for one of the slots still free, never extra
 * mandatory slots of their own.
 */
export function tabletAffixSlots(tablet = {}) {
  const must = [...new Set((tablet.must || []).filter(Boolean))];
  const used = { prefix: 0, suffix: 0, unknown: 0 };
  for (const text of must) {
    const affix = tabletAffixOf(text);
    if (affix) used[affix] += 1;
    else used.unknown += 1;
  }
  const totalFree = Math.max(0, TABLET_AFFIX_MAX - must.length);
  return {
    prefix: { used: used.prefix, max: TABLET_AFFIX_LIMIT, free: Math.min(TABLET_AFFIX_LIMIT - used.prefix, totalFree) },
    suffix: { used: used.suffix, max: TABLET_AFFIX_LIMIT, free: Math.min(TABLET_AFFIX_LIMIT - used.suffix, totalFree) },
    unknown: { used: used.unknown, free: totalFree },
    total: { used: must.length, max: TABLET_AFFIX_MAX, free: totalFree }
  };
}

/** Affix types that still have a free slot on the mandatory side. */
export function tabletAvailableAffixes(tablet = {}) {
  const slots = tabletAffixSlots(tablet);
  return ['prefix', 'suffix'].filter((affix) => slots[affix].free > 0);
}

export function tabletAffixCanBeAdded(tablet = {}, field, text) {
  if (field !== 'tabletMust' && field !== 'tabletOptional') return true;
  const required = tablet.must || [];
  if (field === 'tabletMust' && required.includes(text)) return true;
  if (required.includes(text)) return false;
  const slots = tabletAffixSlots(tablet);
  const affix = tabletAffixOf(text);
  if (affix) return slots[affix].free > 0;
  // Custom text has no reliable affix type. It can only use an untyped free slot.
  return slots.total.free > 0;
}

/**
 * Optional / extra candidates that can still be placed in a free affix slot.
 * A full prefix (or suffix) removes that whole type from optional queries.
 */
export function tabletEligibleOptional(tablet = {}) {
  const must = new Set(tablet.must || []);
  const slots = tabletAffixSlots(tablet);
  return [...new Set(tablet.optional || [])].filter((text) => {
    if (!text || must.has(text)) return false;
    const affix = tabletAffixOf(text);
    return affix ? slots[affix].free > 0 : slots.total.free > 0;
  });
}

/**
 * Build the price-check regex for a tablet plan. Mandatory modifiers are
 * separate AND terms; eligible optional modifiers form one alternation term
 * (any one matches). Optional entries with no free affix slot are omitted.
 */
export function buildTabletFarmingRegex(tablet = {}) {
  const terms = [];
  const seen = new Set();
  for (const text of [...new Set(tablet.must || [])]) {
    const fragment = BY_TEXT.get(text)?.regex;
    if (!fragment || seen.has(fragment)) continue;
    seen.add(fragment);
    terms.push(quote(fragment));
  }
  const optional = [];
  const optionalSeen = new Set();
  for (const text of tabletEligibleOptional(tablet)) {
    const fragment = BY_TEXT.get(text)?.regex;
    if (!fragment || seen.has(fragment) || optionalSeen.has(fragment)) continue;
    optionalSeen.add(fragment);
    optional.push(fragment);
  }
  if (optional.length) terms.push(quote(optional.length === 1 ? optional[0] : `(${optional.join('|')})`));
  return terms.join(' ');
}
