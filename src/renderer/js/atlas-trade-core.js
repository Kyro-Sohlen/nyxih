import POE2_AFFIXES from './regex-affixes-poe2.js';
import { atlasModifierTrade } from './atlas-modifier-trade.js';
import { normalizeWaystoneFilters, waystoneFilterIsActive } from './atlas-setup.js';

/** Resolve selected catalog texts to official GGG stat ids and value semantics. */
export function atlasBuildMods(kind, texts) {
  const tokens = POE2_AFFIXES.find((entry) => entry.name === kind)?.tokens || [];
  return (Array.isArray(texts) ? texts : []).map((text) => {
    const trade = atlasModifierTrade(kind, text);
    return {
      text,
      token: tokens.find((entry) => entry.name === text || entry.text === text),
      statId: trade?.id || '',
      tradeValue: Boolean(trade?.value),
      tradeNegative: Boolean(trade?.negative)
    };
  });
}

function statFilter(mod) {
  return {
    id: mod.statId,
    disabled: false,
    hide: false,
    ...(mod.tradeValue ? { value: mod.tradeNegative ? { max: -1 } : { min: 1 } } : {})
  };
}

/**
 * Build the PoE2 GGG query used by the Farming Plans Trade buttons.
 *
 * - Mandatory positive explicit modifiers are an AND group.
 * - Optional / extra tablet modifiers are one count(min:1) any-one-matches
 *   group. The caller has already removed alternatives whose affix type has no
 *   free slot left.
 * - Avoided explicit modifiers are a NOT group (they must not match).
 * - Numeric modifiers ask for any positive roll; negative-roll stats use max:-1.
 * - Fixed-text/presence stats omit value entirely.
 * - Waystone endgame properties (Packsize/IIR/etc.) use GGG's map_filters, not
 *   the old explicit stat ids that still linger in GGG's index with no listings.
 */
export function buildAtlasGroupQuery(
  kind,
  mods,
  { waystoneTier, waystoneFilters = [], avoidMods = [], waystoneCorrupted = false, optionalMods = [] } = {}
) {
  const positive = (Array.isArray(mods) ? mods : []).filter((mod) => mod && mod.statId);
  const optional = (Array.isArray(optionalMods) ? optionalMods : []).filter(
    (mod, index, all) => mod && mod.statId && !positive.some((required) => required.statId === mod.statId) &&
      all.findIndex((candidate) => candidate?.statId === mod.statId) === index
  );
  const avoid = (Array.isArray(avoidMods) ? avoidMods : []).filter((mod) => mod && mod.statId);
  const mapFilters = kind === 'waystone' ? normalizeWaystoneFilters(waystoneFilters).filter(waystoneFilterIsActive) : [];
  if (!positive.length && !optional.length && !avoid.length && !mapFilters.length) return null;
  const stats = [{ type: 'and', filters: positive.map(statFilter) }];
  if (kind === 'tablet' && optional.length) {
    stats.push({ type: 'count', value: { min: 1 }, disabled: false, filters: optional.map(statFilter) });
  }
  if (avoid.length) stats.push({ type: 'not', disabled: false, filters: avoid.map(statFilter) });
  const query = { status: { option: 'available' }, stats };
  if (kind === 'waystone') {
    query.filters = { type_filters: { filters: { category: { option: 'map.waystone' }, rarity: { option: 'nonunique' } } } };
    const ranged = {};
    const tier = Number(waystoneTier);
    if (Number.isFinite(tier) && tier > 0) ranged.map_tier = { min: tier, max: tier };
    for (const filter of mapFilters) {
      const range = {};
      if (Number.isFinite(filter.min)) range.min = filter.min;
      if (Number.isFinite(filter.max)) range.max = filter.max;
      ranged[filter.key] = range;
    }
    if (Object.keys(ranged).length) query.filters.map_filters = { filters: ranged };
    if (waystoneCorrupted) query.filters.misc_filters = { filters: { corrupted: { option: 'true' } } };
  } else {
    query.filters = { type_filters: { filters: { category: { option: 'map.tablet' } } } };
  }
  return query;
}
