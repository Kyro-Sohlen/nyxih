'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { normalizeText } = require('./stats');

/**
 * Deterministic, side-effect-free facts about an already parsed item.
 * This layer adds explanations and comparability warnings; it never replaces
 * the trade parser, stat resolver or price calculation.
 */

const MAX_CACHE = 100;
const cache = new Map();
let poolIndex = null;

function uniquePools() {
  if (poolIndex) return poolIndex;
  poolIndex = new Map();
  const dir = path.join(__dirname, '..', '..', '..', 'data', 'poe2', 'unique-mod-pools');
  try {
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.json')) continue;
      const pool = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      if (pool && pool.unique) poolIndex.set(pool.unique, pool);
    }
  } catch {
    // Missing pool data must not break pricing or pretend a pool was known.
  }
  return poolIndex;
}

function uniquePoolFacts(item, game) {
  if (game !== 'poe2' || item.rarity !== 'unique') return null;
  const pool = uniquePools().get(item.name);
  if (!pool) return null;
  const accepted = new Map();
  const accept = (key, modifier) => {
    if (!key) return;
    if (!accepted.has(key)) accepted.set(key, modifier);
  };
  for (const modifier of pool.modifiers || []) {
    accept(modifier.normalized, modifier);
    for (const variant of modifier.mappingVariants || (modifier.mappingVariant ? [modifier.mappingVariant] : [])) {
      accept(variant, modifier);
    }
    for (const part of modifier.parts || []) {
      accept(part.normalized, modifier);
    }
  }
  const matched = [];
  const matchedPoolModifiers = [];
  const unknown = [];
  const rolls = [];
  for (const modifier of item.mods || []) {
    // Base implicits (and annotated implicit lines) are part of the base item,
    // not the unique-specific roll pool. They are still shown as searchable
    // rows by Price Check, but comparing them with the unique pool would
    // falsely report a guaranteed base modifier as an unknown unique roll.
    if (modifier?.type === 'implicit') continue;
    const normalized = normalizeText(modifier?.text || '');
    const poolModifier = normalized ? accepted.get(normalized) : null;
    if (poolModifier) {
      matched.push(modifier.text);
      if (!matchedPoolModifiers.includes(poolModifier)) matchedPoolModifiers.push(poolModifier);
      const rangeList = Array.isArray(poolModifier.ranges) ? poolModifier.ranges : [];
      const range = rangeList.length === 1 ? rangeList[0] : null;
      const actualMatch = String(modifier.text || '').match(/-?\d+(?:\.\d+)?/);
      const actual = actualMatch ? Number(actualMatch[0]) : null;
      const min = Number.isFinite(range?.min) ? range.min : null;
      const max = Number.isFinite(range?.max) ? range.max : null;
      const quality = actual !== null && min !== null && max !== null && max > min
        ? Math.max(0, Math.min(1, (actual - min) / (max - min)))
        : null;
      rolls.push({
        text: modifier.text,
        actual,
        min,
        max,
        quality: quality === null ? null : Math.round(quality * 1000) / 1000,
        isMax: quality !== null && quality === 1,
        rated: range !== null,
        fixed: rangeList.length === 0,
        complex: rangeList.length > 1
      });
  } else if (normalized) unknown.push(modifier.text);
  }
  const ratedRolls = rolls.filter((roll) => roll.quality !== null);
  const rollSummary = {
    rated: ratedRolls.length,
    maxed: ratedRolls.filter((roll) => roll.isMax).length,
    fixed: rolls.filter((roll) => roll.fixed && roll.actual !== null).length,
    complex: rolls.filter((roll) => roll.complex).length,
    averageQuality: ratedRolls.length
      ? Math.round((ratedRolls.reduce((sum, roll) => sum + roll.quality, 0) / ratedRolls.length) * 1000) / 1000
      : null
  };
  return {
    source: pool.source || 'poe2db.tw',
    sourceUrl: pool.sourceUrl || null,
    possibleModifierCount: pool.modifiers?.length || 0,
    acceptedTemplateCount: accepted.size,
    mappedCount: (pool.modifiers || []).filter((modifier) => modifier.tradeStats?.length).length,
    unmappedCount: (pool.modifiers || []).filter((modifier) => !modifier.tradeStats?.length).length,
    matchedCount: matched.length,
    unknownCount: unknown.length,
    unknown,
    rolls,
    rollSummary,
    /**
     * Completeness is about this item, not every alternate outcome the unique
     * could have rolled. Once all current non-implicit modifiers matched the
     * pool and each matched template has an official trade stat, this check is
     * fully mapped. Unused alternate pool outcomes are not shown as warnings.
     */
    complete: unknown.length === 0 && matchedPoolModifiers.every((modifier) => modifier.tradeStats?.length)
  };
}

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
  const sockets = {
    total: totalSockets,
    empty: null,
    filled: null,
    known: totalSockets !== null
  };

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
    gem,
    uniquePool: uniquePoolFacts(item, normalizedGame),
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
