'use strict';

/**
 * Deterministic, side-effect-free facts about an already parsed item.
 * This layer adds explanations and comparability warnings; it never replaces
 * the trade parser, stat resolver or price calculation.
 */

const MAX_CACHE = 100;
const cache = new Map();

function bool(value) {
  return value === true;
}

function buildItemIntelligence(item = {}, { game = 'poe1' } = {}) {
  const normalizedGame = game === 'poe2' ? 'poe2' : 'poe1';
  const states = {
    corrupted: bool(item.corrupted),
    mirrored: bool(item.mirrored) || (item.flags || []).includes('Mirrored'),
    fractured: bool(item.fractured) || (item.mods || []).some((mod) => mod?.type === 'fractured'),
    synthesized: (item.flags || []).some((flag) => /^Synthesised Item$/i.test(String(flag))) ||
      (item.mods || []).some((mod) => mod?.synthesized === true)
  };
  const warnings = [];
  const unverified = [];
  const mods = Array.isArray(item.mods) ? item.mods : [];
  const affixInfo = item.affixes && typeof item.affixes === 'object' ? item.affixes : null;
  const affixes = affixInfo
    ? {
        prefixes: Number(affixInfo.prefixes) || 0,
        suffixes: Number(affixInfo.suffixes) || 0,
        maxPrefixes: Number(affixInfo.maxPrefixes) || 0,
        maxSuffixes: Number(affixInfo.maxSuffixes) || 0,
        emptyPrefixes: Number(affixInfo.emptyPrefixes) || 0,
        emptySuffixes: Number(affixInfo.emptySuffixes) || 0,
        crafted: mods.filter((mod) => mod?.type === 'crafted').length,
        fractured: mods.filter((mod) => mod?.type === 'fractured').length,
        known: true
      }
    : { known: false };
  if (!affixes.known && /rare|magic/i.test(String(item.rarity || ''))) {
    unverified.push('Open prefix/suffix slots need advanced item text; they were not inferred from the plain tooltip.');
  }
  const totalSockets = Array.isArray(item.sockets) ? item.sockets.length : null;
  const socketableMods = mods.filter((mod) =>
    mod && (mod.type === 'rune' || mod.type === 'augment' || /rune|soul\s*core/i.test(String(mod.label || '')))
  );
  const socketables = socketableMods.map((mod) => ({
    text: String(mod.text || ''),
    display: String(mod.display || mod.text || ''),
    type: mod.type || '',
    label: mod.label || '',
    affix: mod.affix || '',
    affixId: mod.affixId ?? null,
    tier: mod.tier ?? null
  }));
  const sockets = {
    total: totalSockets,
    empty: null,
    filled: null,
    known: totalSockets !== null,
    socketables
  };
  if (socketables.length) {
    warnings.push('Installed socketable effects detected; socket count alone is not socketable-value equivalence.');
  }

  const isGem = /gem/i.test(String(item.itemClass || '')) || Number.isFinite(Number(item.gemLevel));
  let gem = null;
  if (isGem) {
    const corruptionBonus = Number(item.gemCorruptionLevelBonus) || 0;
    const current = Number.isFinite(Number(item.gemLevel)) ? Number(item.gemLevel) : null;
    const base = Number.isFinite(Number(item.gemLevelFromGem))
      ? Number(item.gemLevelFromGem)
      : current !== null
        ? current - corruptionBonus
        : null;
    const maxBase = Math.max(1, Number(item.gemMaxLevel) || 20);
    const maxSource = Number(item.gemMaxLevel) || item.gemLevelMax ? 'tooltip' : 'default-20';
    const potential = maxBase + corruptionBonus;
    gem = {
      baseLevel: base,
      currentEffectiveLevel: current,
      corruptionLevelBonus: corruptionBonus,
      maxBaseLevel: maxBase,
      maxBaseLevelSource: maxSource,
      potentialLevel: potential,
      upgradeable: base !== null && base < maxBase,
      maxed: Boolean(item.gemLevelMax) || (base !== null && base >= maxBase),
      corrupted: states.corrupted,
      quality: Number.isFinite(Number(item.quality)) ? Number(item.quality) : null,
      transfigured: bool(item.gemTransfigured),
      vaal: bool(item.gemVaal),
      imbued: bool(item.gemImbued)
    };
    if (maxSource !== 'tooltip') {
      unverified.push('Maximum base gem level was not printed; using the standard level 20 cap until the gem category limit is verified.');
    }
    if (corruptionBonus < 0) {
      unverified.push('A negative corruption level modifier is detected. Listing comparison cannot distinguish its sign from trade tooltip data alone.');
    }
    if (states.corrupted) {
      warnings.push('Corrupted: normal quality and socket modification no longer apply.');
    }
  }
  if (normalizedGame === 'poe2' && states.corrupted && !gem) {
    warnings.push('Corrupted equipment: enchant/socket/variant outcomes are not classified by Item Intelligence yet.');
  }
  if (states.mirrored) warnings.push('Mirrored: the item cannot be modified normally.');
  if (states.fractured) warnings.push('Fractured modifiers are locked through ordinary rerolls.');
  if (states.synthesized) warnings.push('Synthesized implicits are a separate equivalence class from ordinary implicits.');

  return {
    version: 1,
    game: normalizedGame,
    category: isGem ? 'gem' : item.itemClass || 'item',
    states,
    influences: Array.isArray(item.influences) ? item.influences.slice() : [],
    affixes,
    sockets,
    socketables,
    gem,
    warnings,
    unverified
  };
}

function getItemIntelligence(item = {}, context = {}) {
  const key = `${context.game === 'poe2' ? 'poe2' : 'poe1'}|${String(item.raw || '')}|${item.gemLevel || ''}|${item.quality || ''}`;
  if (cache.has(key)) {
    const hit = cache.get(key);
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const value = buildItemIntelligence(item, context);
  cache.set(key, value);
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  return value;
}

module.exports = { buildItemIntelligence, getItemIntelligence };
