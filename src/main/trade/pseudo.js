'use strict';

/**
 * Explicit mods → pseudo aggregate stats.
 *
 * The trade site exposes aggregate filters ("+# total maximum Life",
 * "+#% total Elemental Resistance", "+#% total Attack Speed") that sum every
 * matching mod on the item. Searching those is why Awakened finds thousands of
 * comparable quivers where filtering the raw local rolls finds one.
 */

/**
 * GGG's "total Elemental Resistance" is the sum over elements, so a mod that covers
 * several elements contributes its value once per element:
 *   "+20% to Cold Resistance"                → 20
 *   "+15% to Fire and Lightning Resistances" → 30
 *   "+18% to all Elemental Resistances"      → 54
 * Verified against the live API: Thief's Torment (two all-res lines, 16–26 + 10) only
 * stops matching at pseudo totals above 3 × its roll.
 */
const PSEUDO_RULES = [
  { id: 'pseudo.pseudo_total_life', match: /to maximum Life$/i, factor: 1 },
  { id: 'pseudo.pseudo_total_mana', match: /to maximum Mana$/i, factor: 1 },
  { id: 'pseudo.pseudo_total_energy_shield', match: /to maximum Energy Shield$/i, factor: 1 },
  { id: 'pseudo.pseudo_total_strength', match: /to Strength$/i, factor: 1 },
  { id: 'pseudo.pseudo_total_dexterity', match: /to Dexterity$/i, factor: 1 },
  { id: 'pseudo.pseudo_total_intelligence', match: /to Intelligence$/i, factor: 1 },
  { id: 'pseudo.pseudo_total_all_attributes', match: /to all Attributes$/i, factor: 1 },
  { id: 'pseudo.pseudo_increased_energy_shield', match: /^#% increased maximum Energy Shield$/i, factor: 1 },
  { id: 'pseudo.pseudo_increased_movement_speed', match: /^#% increased Movement Speed$/i, factor: 1 },
  { id: 'pseudo.pseudo_total_attack_speed', match: /increased Attack Speed$/i, factor: 1 },
  // PoE1 exposes a total increased Physical Damage pseudo; PoE2 does not, so
  // PoE2 aggregates matching explicit mods directly in groupFilters().
  { id: 'pseudo.pseudo_increased_physical_damage', match: /^#% increased Physical Damage$/i, factor: 1 },
  {
    id: 'pseudo.pseudo_total_elemental_resistance',
    match: /to all Elemental Resistances?$/i,
    factor: 3
  },
  {
    id: 'pseudo.pseudo_total_elemental_resistance',
    match: /to (?:Fire and Lightning|Cold and Lightning|Fire and Cold) Resistances?$/i,
    factor: 2
  },
  {
    id: 'pseudo.pseudo_total_elemental_resistance',
    match: /to (?:Fire|Cold|Lightning) Resistance$/i,
    factor: 1
  },
  { id: 'pseudo.pseudo_total_chaos_resistance', match: /to Chaos Resistance$/i, factor: 1 },
  {
    id: 'pseudo.pseudo_total_chaos_resistance',
    match: /to (?:Fire|Cold|Lightning) and Chaos Resistances?$/i,
    factor: 1
  }
];

/** @returns {{id: string, factor: number}|null} */
const EXCLUDED_FROM_PSEUDO = /exposure|enemies|monsters|minions/i;

function pseudoFor(statText) {
  const text = String(statText || '');
  if (EXCLUDED_FROM_PSEUDO.test(text)) return null;
  for (const rule of PSEUDO_RULES) {
    if (rule.match.test(text)) return { id: rule.id, factor: rule.factor };
  }
  return null;
}

/**
 * PoE2 attribute contributions to the larger life/mana pseudo totals. Strength
 * and Intelligence grant two Life/Mana per point; these are additional pseudo
 * contributions that EE2's pseudo rules add only when the required base life
 * or mana stat is present (handled by groupFilters).
 */
function attributePseudoContributions(statText) {
  const text = String(statText || '').trim().toLowerCase().replace(/^\+\s*/, '');
  const hasStrength =
    text === '# to strength' ||
    text === '# to all attributes' ||
    text === '# to strength and dexterity' ||
    text === '# to strength and intelligence';
  const hasIntelligence =
    text === '# to intelligence' ||
    text === '# to all attributes' ||
    text === '# to strength and intelligence' ||
    text === '# to dexterity and intelligence';
  const contributions = [];
  if (hasStrength) contributions.push({ id: 'pseudo.pseudo_total_life', factor: 2 });
  if (hasIntelligence) contributions.push({ id: 'pseudo.pseudo_total_mana', factor: 2 });
  return contributions;
}

/** "+#% total Attack Speed" + 7 → "+7% total Attack Speed" */
function withValue(statText, value) {
  return String(statText || '').replace('#', value);
}

module.exports = { pseudoFor, attributePseudoContributions, withValue, PSEUDO_RULES };
