'use strict';

/**
 * Trade stat index.
 *
 * The trade API speaks in stat ids ("explicit.stat_3299347043"); the clipboard
 * speaks in human text ("+94 to maximum Life"). This module downloads the
 * official stat list once, caches it, and resolves one to the other.
 *
 * Nothing here guesses silently: every resolution reports exact / fuzzy / none,
 * and unmatched mods become optional filters instead of vanishing.
 */

const fs = require('node:fs');
const path = require('node:path');
const { request } = require('./http');
const { gameConfig, normalizeGame } = require('./game');

const STATS_URL = 'https://www.pathofexile.com/api/trade/data/stats';
const CACHE_FILE = 'trade-stats-poe1.json';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
let aliasesCache = null;

// Printed area-mod wordings that the official table spells differently (often
// with a sign flip and an "in Map"/"in Area" suffix). Each pair is template to
// official template with one numeric placeholder; the printed roll is negated.
const NEGATED_WORDING_PATTERNS = require('./negated-wording-aliases.json').map(
  ([from, to]) => {
    const parts = from.split('#');
    const escaped = parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return {
      pattern: new RegExp(`^${escaped[0]}(-?\\d+(?:\\.\\d+)?)${escaped[1]}$`, 'i'),
      to
    };
  }
);
const POSITIVE_WORDING_PATTERNS = require('./positive-wording-aliases.json').map(
  ([from, to]) => {
    const parts = from.split('#');
    const escaped = parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return {
      pattern:
        parts.length === 1
          ? new RegExp(`^${escaped[0]}$`, 'i')
          : new RegExp(`^${escaped[0]}(-?\\d+(?:\\.\\d+)?)${escaped[1]}$`, 'i'),
      to
    };
  }
);

let ee2Poe2MetadataCache = null;
function ee2Poe2MetadataForResolver() {
  if (ee2Poe2MetadataCache) return ee2Poe2MetadataCache;
  try {
    ee2Poe2MetadataCache = require('./ee2-poe2-stat-metadata.json');
  } catch {
    ee2Poe2MetadataCache = {};
  }
  return ee2Poe2MetadataCache;
}

// EE2's stats.ndjson picks one option ID when GGG publishes several same-text
// optionized entries. These are the unambiguous allocation collisions in the
// current PoE2 trade dictionary (the other option IDs are legacy duplicates).
const OPTIONIZED_STAT_PREFERENCE = new Map([
  // EE2 resolves duplicate matcher strings with Array.find(), so the first
  // matcher value wins. Its renderer table lists |19183 / |1155 first.
  ['allocates strike true', '19183'],
  ['allocates devastation', '1155'],
  ['# to level of all skeletal sniper skills', '160'],
  ['# to level of all herald of blood skills', '186'],
  ['# to level of all tamed companion skills', '193'],
  ['added small passive skills grant: #% increased effect of your curses', '55']
]);

let aptFixedValueWordingsCache = null;
function loadAptFixedValueWordings() {
  if (aptFixedValueWordingsCache) return aptFixedValueWordingsCache;
  try {
    aptFixedValueWordingsCache = require('./apt-fixed-value-wordings.json').entries || {};
  } catch {
    aptFixedValueWordingsCache = {};
  }
  return aptFixedValueWordingsCache;
}

let aptMatcherWordingsCache = null;
function loadAptMatcherWordings() {
  if (aptMatcherWordingsCache) return aptMatcherWordingsCache;
  try {
    aptMatcherWordingsCache = require('./apt-matcher-wordings.json').entries || {};
  } catch {
    aptMatcherWordingsCache = {};
  }
  return aptMatcherWordingsCache;
}

let aptNegatedPolarityWordingsCache = null;
function loadAptNegatedPolarityWordings() {
  if (aptNegatedPolarityWordingsCache) return aptNegatedPolarityWordingsCache;
  try {
    aptNegatedPolarityWordingsCache =
      require('./apt-negated-polarity-wordings.json').entries || {};
  } catch {
    aptNegatedPolarityWordingsCache = {};
  }
  return aptNegatedPolarityWordingsCache;
}

let ee2Poe2FallbackWordingsCache = null;
function loadEe2Poe2FallbackWordings() {
  if (ee2Poe2FallbackWordingsCache) return ee2Poe2FallbackWordingsCache;
  try {
    ee2Poe2FallbackWordingsCache =
      require('./ee2-poe2-fallback-wordings.json').entries || {};
  } catch {
    ee2Poe2FallbackWordingsCache = {};
  }
  return ee2Poe2FallbackWordingsCache;
}

// APT uses these alternate wordings for an official stat whose text differs;
// generic matching otherwise picks another similar line. Verified by the
// all-APT-matcher probe (12,881 concrete matcher/type cases).
const APT_WORDING_OVERRIDES = new Set([
  'arrows pierce # additional targets',
  'grants immunity to poison for # seconds if used while poisoned',
  'grants immunity to shock for # seconds if used while shocked',
  'monsters take #% increased damage'
]);

/** Offline aliases generated from PoB mods + the trade stat table. */
function loadAliases() {
  if (aliasesCache) return aliasesCache;
  aliasesCache = {};
  try {
    const file = path.join(__dirname, '..', '..', '..', 'data', 'poe1', 'pob', 'mod-aliases.json');
    aliasesCache = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    /* alias cache is optional */
  }
  return aliasesCache;
}

/** Types that can appear on an item, in preference order per mod kind. */
const TYPE_PREFERENCE = {
  // GGG's explicit stat family includes ordinary explicit rolls plus crafted,
  // fractured and desecrated modifiers (and normal unveiled veiled rolls).
  // Searching the explicit id therefore finds all player-equivalent copies:
  // a 100 Life amulet is the same roll whether it was rolled, crafted or
  // desecrated. Keep implicit and the special source families as late fallbacks
  // only for legacy texts with no normal explicit-family counterpart.
  explicit: [
    'explicit',
    'fractured',
    'crafted',
    'desecrated',
    'sanctum',
    'implicit',
    'scourge',
    'veiled',
    'delve'
  ],
  implicit: ['implicit', 'enchant'],
  enchant: ['enchant', 'implicit'],
  rune: ['rune', 'implicit', 'explicit'],
  desecrated: ['desecrated', 'explicit'],
  sanctum: ['sanctum', 'explicit'],
  sanctified: ['sanctum', 'explicit'],
  fractured: ['fractured', 'explicit', 'crafted'],
  crafted: ['crafted', 'explicit'],
  scourge: ['scourge', 'explicit'],
  veiled: ['veiled', 'explicit'],
  delve: ['delve', 'explicit']
};

/** "#" for anything numeric (signs kept), lowercase, single spaces. */
function normalizeText(text) {
  return String(text || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    // The game can print an unfilled option suffix such as
    // "Necromantic Talisman()" on rolled unique modifiers. Official trade
    // templates never contain empty parentheses; removing them lets the
    // printed name match its optionized stat without changing the roll.
    .replace(/\(\s*\)/g, '')
    .toLowerCase()
    .replace(/\d+(?:\.\d+)?/g, '#')
    // "-5% ... Resistance" and "+#% ... Resistance" are the same stat: the sign is
    // part of the printed roll, not the stat identity.
    .replace(/[-+](?=#)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([%:])\s*/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Same canonical punctuation/spacing as normalizeText, but keeps literal
 * numbers. Official templates contain both editable "#" placeholders and
 * literal constants ("per 20 Dexterity", "for 10 seconds"); turning both into
 * "#" creates avoidable collisions between different stats.
 */
function normalizeLiteralText(text) {
  return String(text || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\(\s*\)/g, '')
    .toLowerCase()
    .replace(/[-+](?=\d|#)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([%:])\s*/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

function addSimpleWordVariants(variants, key) {
  if (/\breduced\b/.test(key)) variants.push(key.replace(/\breduced\b/, 'increased'));
  if (/\bincreased\b/.test(key)) variants.push(key.replace(/\bincreased\b/, 'reduced'));
  if (/\bmore\b/.test(key)) variants.push(key.replace(/\bmore\b/g, 'less'));
  if (/\bless\b/.test(key)) variants.push(key.replace(/\bless\b/g, 'more'));
  if (/\bfaster\b/.test(key)) variants.push(key.replace(/\bfaster\b/g, 'slower'));
  if (/\bslower\b/.test(key)) variants.push(key.replace(/\bslower\b/g, 'faster'));
  if (/\bgain\b/.test(key)) variants.push(key.replace(/\bgain\b/g, 'lose'));
  if (/\blose\b/.test(key)) variants.push(key.replace(/\blose\b/g, 'gain'));
  if (/\battack skills\b/.test(key)) variants.push(key.replace(/\battack skills\b/g, 'attacks'));
  if (/\battacks\b/.test(key)) variants.push(key.replace(/\battacks\b/g, 'attack skills'));
  // The game prints plural units for rolls above one while some official trade
  // stat templates are singular (and vice versa). Try simple forms for one
  // word at a time; dictionary lookup remains authoritative.
  for (const match of key.matchAll(/[a-z]{3,}/g)) {
    const word = match[0];
    const forms = new Set();
    if (word.endsWith('ies')) forms.add(`${word.slice(0, -3)}y`);
    if (word.endsWith('es')) forms.add(word.slice(0, -2));
    if (word.endsWith('s') && !word.endsWith('ss')) forms.add(word.slice(0, -1));
    if (!word.endsWith('s')) {
      forms.add(/[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`);
      if (/(?:s|x|z|ch|sh)$/.test(word)) forms.add(`${word}es`);
    }
    for (const form of forms) {
      if (form && form !== word) {
        variants.push(`${key.slice(0, match.index)}${form}${key.slice(match.index + word.length)}`);
      }
    }
  }
}

function maskedNumericKeys(key) {
  const matches = [...key.matchAll(/\d+(?:\.\d+)?/g)];
  if (!matches.length || matches.length > 6) return [key];
  const out = [];
  for (let mask = 0; mask < 1 << matches.length; mask += 1) {
    let candidate = key;
    for (let index = matches.length - 1; index >= 0; index -= 1) {
      if (!(mask & (1 << index))) continue;
      const match = matches[index];
      candidate = `${candidate.slice(0, match.index)}#${candidate.slice(match.index + match[0].length)}`;
    }
    out.push(candidate);
  }
  // Prefer preserving the most literal constants before masking them. This is
  // what distinguishes "per 20 Dexterity" from "per 10 Dexterity" while still
  // allowing a true placeholder match when no literal template exists.
  return [...new Set(out)].sort(
    (a, b) => (b.match(/\d/g) || []).length - (a.match(/\d/g) || []).length
  );
}

/**
 * Lookup candidates that keep literal numbers where possible. A printed number
 * may be either a roll placeholder or a literal constant; try masked forms in
 * descending literal specificity and let the official index decide.
 */
function literalKeyVariants(text) {
  const raw = String(text || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\(\s*-?\d+(?:\.\d+)?\s*-\s*-?\d+(?:\.\d+)?\s*\)/g, '#')
    .replace(/\(\s*\d+(?:\.\d+)?\s*\)/g, '');
  const key = normalizeLiteralText(raw);
  const variants = [key];
  addSimpleWordVariants(variants, key);
  const worded = raw.replace(
    /\b\d+(?:\s*\([^)]*\))?\s+additional times?\b/i,
    'an additional time'
  );
  if (worded !== raw) variants.push(normalizeLiteralText(worded));
  const rareChests = raw.replace(
    /\bMap contains\s+\d+(?:\s*\([^)]*\))?\s+additional Rare Chests\b/i,
    'Map contains an additional Rare Chest'
  );
  if (rareChests !== raw) variants.push(normalizeLiteralText(rareChests));
  return [...new Set(variants.flatMap(maskedNumericKeys))];
}

/**
 * Common worded fixed values from the game that the trade site stores as a
 * numeric 100% chance. These are small independent wording rules, not a copy
 * of EE2's generated matcher table.
 */
function wordedValueStat(text) {
  const value = String(text || '').trim();
  const fixed = new Map([
    ['always poison on hit', '#% chance to Poison on Hit'],
    ['always poison on hit with attacks', '#% chance to Poison on Hit with Attacks'],
    ['always poison on hit with this weapon', '#% chance to Poison on Hit with this weapon'],
    ['blind enemies on hit', '#% Global chance to Blind Enemies on Hit'],
    ['blind enemies on hit with attacks', '#% chance to Blind Enemies on Hit with Attacks'],
    ['gain a power charge on critical hit', '#% chance to gain a Power Charge on Critical Hit'],
    ['curse enemies with enfeeble on block', '#% chance to Curse Enemies with Enfeeble on Block'],
    ['gain arcane surge when you deal a critical hit', '#% chance to Gain Arcane Surge when you deal a Critical Hit'],
    ['intimidate enemies for 4 seconds on hit', '#% chance to Intimidate Enemies for 4 seconds on Hit'],
    ['intimidate enemies in your presence on kill', '#% chance to Intimidate enemies in your Presence on kill'],
    ['maim on hit', '#% chance to Maim on Hit'],
    ['avoid projectiles', '#% chance to avoid Projectiles'],
    ['build an additional combo on hit', '#% chance to build an additional Combo on Hit'],
    ['gain volatility on kill', '#% chance to gain Volatility on Kill'],
    ['gain an additional random charge when you gain a charge', '#% chance to gain an additional random Charge when you gain a Charge'],
    ['always inflict bleeding', '#% chance to inflict Bleeding'],
    ['inflict exposure on hit', '#% chance to inflict Exposure on Hit'],
    ['gain an additional charge when you gain a charge', '#% chance when you gain a Charge to gain an additional Charge'],
    ['gain an additional frenzy charge when you gain a frenzy charge', '#% chance when you gain a Frenzy Charge to gain an additional Frenzy Charge'],
    ['gain an additional power charge when you gain a power charge', '#% chance when you gain a Power Charge to gain an additional Power Charge'],
    ['gain an additional endurance charge when you gain an endurance charge', '#% chance when you gain an Endurance Charge to gain an additional Endurance Charge'],
    ['current energy shield also grants elemental damage reduction', '#% of Current Energy Shield also grants Elemental Damage reduction'],
    ['evasion rating also grants chaos damage reduction', '#% of Evasion Rating also grants Chaos Damage reduction'],
    ['evasion rating also grants elemental damage reduction', '#% of Evasion Rating also grants Elemental Damage reduction'],
    ['skill mana costs converted to life costs', '#% of Skill Mana Costs Converted to Life Costs'],
    ['attacks always maim on hit', 'Attacks have #% chance to Maim on Hit'],
    ['attacks inflict bleeding', 'Attacks have #% chance to inflict Bleeding'],
    ['attacks with this weapon inflict exposure', 'Attacks with this Weapon have #% chance to inflict Exposure'],
    ['ambushing hits with this weapon inflict bleeding', 'Ambushing Hits with this weapon have #% chance to inflict Bleeding'],
    ['grenades activate a second time', 'Grenades have #% chance to activate a second time'],
    ['hits ignore enemy monster physical damage reduction', 'Hits have #% chance to ignore Enemy Monster Physical Damage Reduction'],
    ['hits treat enemy monster elemental resistance values as inverted', 'Hits have #% chance to treat Enemy Monster Elemental Resistance values as inverted'],
    ['projectile attacks chain an additional time', 'Projectile Attacks have #% chance to Chain'],
    ['projectiles fork', 'Projectiles have #% chance to Fork'],
    ["projectiles fork if you've dealt a melee hit in the past eight seconds", "Projectiles have #% chance to Fork if you've dealt a Melee Hit in the past eight seconds"],
    ['spells inflict withered for 4 seconds on hit', 'Spells have a #% chance to inflict Withered for 4 seconds on Hit'],
    ['when you gain a key gain another', 'When you gain a Key #% chance to gain another'],
    ['map contains an additional breach', 'Map has #% chance to contain an additional Breach'],
    ['map contains four additional abysses', 'Map has #% chance to contain four additional Abysses'],
    ['map contains three additional breaches', 'Map has #% chance to contain three additional Breaches'],
    ['abyss cracks spawn all monsters as at least magic', 'Abyss Cracks have #% chance to spawn all Monsters as at least Magic'],
    ['abyss pits spawn all monsters as at least magic', 'Abyss Pits have #% chance to spawn all Monsters as at least Magic'],
    ['skills to retain 40% of glory on use', '#% chance for Skills to retain 40% of Glory on use'],
    ['trigger skills refund half of energy spent', '#% chance for Trigger skills to refund half of Energy Spent'],
    ['your keys to upgrade on completing a floor', '#% chance for each of your Keys to upgrade on completing a Floor'],
    ['shocking enemies creates shocked ground', '#% chance on Shocking Enemies to created Shocked Ground'],
    ['aggravate bleeding on targets you critically hit with attacks', '#% chance to Aggravate Bleeding on targets you Critically Hit with Attacks'],
    ['cannot gain afflictions', '#% chance to Avoid gaining an Affliction'],
    ['when collecting an elemental infusion, gain an additional elemental infusion of the same type', '#% chance when collecting an Elemental Infusion to gain an additional Elemental Infusion of the same type'],
    ['when collecting an elemental infusion, gain another different elemental infusion', '#% chance when collecting an Elemental Infusion to gain another different Elemental Infusion'],
    ['benefits from consuming frenzy charges for your skills are doubled', 'Benefits from consuming Frenzy Charges for your Skills have #% chance to be doubled'],
    ['areas which contain breaches contain an additional breach', 'Map has #% chance to contain an additional Breach'],
    ['your maps which contain breaches contain an additional breach', 'Map has #% chance to contain an additional Breach'],
    ['area contains four additional abysses', 'Map has #% chance to contain four additional Abysses'],
    ['areas which contain breaches contain three additional breaches', 'Map has #% chance to contain three additional Breaches'],
    ['your maps which contain breaches contain three additional breaches', 'Map has #% chance to contain three additional Breaches'],
    ['monsters steal power, frenzy and endurance charges on hit', 'Monsters have #% chance to steal Power, Frenzy and Endurance charges on Hit'],
    ['projectile attacks fire two additional projectiles while moving', 'Projectile Attacks have a #% chance to fire two additional Projectiles while moving'],
    ['skills from corrupted gems have mana costs converted to life costs', 'Skills from Corrupted Gems have #% of Mana Costs Converted to Life Costs']
  ]);
  const hit = fixed.get(value.toLowerCase());
  if (hit) return { text: hit, value: 100 };
  const fixedValue = new Map([
    ['no physical damage', { text: '#% increased Physical Damage', value: -100 }],
    ['no strength requirement', { text: '#% increased Strength Requirement', value: -100 }],
    ['magnitudes of curses you inflict are zero', { text: '#% more Curse Magnitudes', value: -100 }],
    ['attacks cannot inflict bleeding', { text: 'Attacks have #% chance to inflict Bleeding', value: 0 }],
    ['can have a second instilled modifier', { text: 'Can have # additional Instilled Modifiers', value: 1 }],
    ['you can apply one fewer curse', { text: 'You can apply # additional Curses', value: -1 }],
    ['you can apply an additional curse', { text: 'You can apply # additional Curses', value: 1 }]
  ]);
  const special = fixedValue.get(value.toLowerCase());
  if (special) return special;
  const avoid = /^Avoid (Chaos|Cold|Fire|Lightning|Physical) Damage from Hits$/i.exec(value);
  if (avoid) {
    return {
      text: `#% chance to Avoid ${avoid[1]} Damage from Hits`,
      value: 100
    };
  }
  const numberlessNegated = new Map([
    ['chance to block attack damage is unlucky', 'Chance to Block Damage is Lucky'],
    ['critical hit chance is unlucky against parried enemies', 'Critical Hit chance is Lucky against Parried enemies'],
    ['lightning damage of enemies hitting you is unlucky', 'Lightning Damage of Enemies Hitting you is Lucky'],
    ['lightning damage of enemies hitting you is unlucky during effect', 'Lightning Damage of Enemies Hitting you is Lucky during effect'],
    ['physical damage of enemies hitting you is unlucky', 'Physical Damage of Enemies Hitting you is Lucky']
  ]);
  const numberless = numberlessNegated.get(value.toLowerCase());
  if (numberless) return { text: numberless };
  const abyssEffectiveness =
    /^Abyssal Monsters have (\d+(?:\.\d+)?)% increased Effectiveness for each closed Pit$/i.exec(
      value
    );
  if (abyssEffectiveness) {
    return {
      text: 'Abyssal Monsters have #% increased Effectiveness for each closed Pit, up to 100%',
      value: Number(abyssEffectiveness[1])
    };
  }
  // EE2's negate matchers: the printed wording is the opposite of the official
  // trade stat, so the numeric roll is sent negated.
  const negated = [
    [
      /^Lose (\d+(?:\.\d+)?) Life when you Block$/i,
      (m) => ({ text: '# Life gained when you Block', value: -Number(m[1]) })
    ],
    [
      /^Lose (\d+(?:\.\d+)?) Mana when you Block$/i,
      (m) => ({ text: '# Mana gained when you Block', value: -Number(m[1]) })
    ],
    [
      /^Lose (\d+(?:\.\d+)?)% of maximum Life on Kill$/i,
      (m) => ({ text: 'Recover #% of maximum Life on Kill', value: -Number(m[1]) })
    ],
    [
      /^Lose (\d+(?:\.\d+)?)% of Life when you Block$/i,
      (m) => ({ text: 'Recover #% of Life when you Block', value: -Number(m[1]) })
    ],
    [
      /^(While .*?, )?Your Hits treat (Fire|Cold|Lightning) Resistance as (\d+(?:\.\d+)?)% higher than actual value$/i,
      (m) => ({
        text: `${m[1] || ''}Damage Penetrates #% ${m[2]} Resistance`,
        value: -Number(m[3])
      })
    ],
    [
      /^Removes (\d+(?:\.\d+)?) of your Life per Enemy Hit$/i,
      (m) => ({ text: 'Grants # Life per Enemy Hit', value: -Number(m[1]) })
    ],
    [
      /^Removes (\d+(?:\.\d+)?) of your Life and Mana per Enemy Hit$/i,
      (m) => ({ text: 'Grants # Life and Mana per Enemy Hit', value: -Number(m[1]) })
    ],
    [
      /^Removes (\d+(?:\.\d+)?) of your Mana per Enemy Hit$/i,
      (m) => ({ text: 'Grants # Mana per Enemy Hit', value: -Number(m[1]) })
    ],
    [
      /^Can have (\d+) fewer Traps? placed at a time$/i,
      (m) => ({ text: 'Can have up to # additional Trap placed at a time', value: -Number(m[1]) })
    ],
    [
      /^Retaliation Skills become Usable for (\d+(?:\.\d+)?)% shorter$/i,
      (m) => ({ text: 'Retaliation Skills become Usable for #% longer', value: -Number(m[1]) })
    ],
    [
      /^Alert Level reduces by (\d+(?:\.\d+)?)% per second$/i,
      (m) => ({ text: 'Alert Level increases by #% per second', value: -Number(m[1]) })
    ],
    [
      /^Require (\d+(?:\.\d+)?) fewer enemies to be Surrounded$/i,
      (m) => ({ text: 'Require # additional enemies to be Surrounded', value: -Number(m[1]) })
    ],
    [
      /^Skills have a (\d+(?:\.\d+)?)% shorter Perfect Timing window$/i,
      (m) => ({ text: 'Skills have a #% longer Perfect Timing window', value: -Number(m[1]) })
    ]
  ];
  for (const [pattern, build] of negated) {
    const hit = pattern.exec(value);
    // These are direct semantic inversions where the printed number itself is
    // the opposite sign ("3 fewer" → trade value -3), unlike the reduced →
    // increased aliases below which are handled by group.negated.
    if (hit) return { ...build(hit), negatesPrintedRoll: true };
  }
  for (const { pattern, to } of NEGATED_WORDING_PATTERNS) {
    const hit = pattern.exec(value);
    if (hit) return { text: to.replace(/#/g, hit[1]), value: -Number(hit[1]) };
  }
  for (const { pattern, to } of POSITIVE_WORDING_PATTERNS) {
    const hit = pattern.exec(value);
    if (hit) {
      const amount = hit[1] === undefined ? 1 : Number(hit[1]);
      return { text: to.replace(/#/g, String(amount)), value: amount };
    }
  }
  if (/^Has \d+(?:\.\d+)? to \d+(?:\.\d+)? Fire damage, \d+(?:\.\d+)? to \d+(?:\.\d+)? per Boss's Face Broken$/i.test(value)) {
    return { text: value.replace(/Fire damage/i, 'Physical damage') };
  }
  if (
    /^When you Reload, triggers Gemini Surge to alternately\s+gain \d+ Cold Surges or \d+ Fire Surges$/i.test(
      value
    )
  ) {
    return { text: value.replace(/\bSurges\b/g, 'Surge') };
  }
  const guard = /^Gain Guard equal to \d+(?:\.\d+)?% of Current Runic Ward for (\d+(?:\.\d+)?) seconds when Effect ends$/i.exec(
    value
  );
  if (guard) {
    return {
      text: `Gain Guard equal to Current Runic Ward for ${guard[1]} seconds when Effect ends`,
      values: [Number(guard[1])]
    };
  }
  if (/^You can only Socket .+ Jewels? in this item$/i.test(value) && /\b(?:Ruby|Emerald|Sapphire)\b/i.test(value)) {
    return { text: 'You can only Socket # Ruby Jewel in this item' };
  }
  if (
    /^Wind Skills which can be boosted by Elemental Ground Surfaces have:\s*\d+(?:\.\d+)?% chance to count as being boosted by /i.test(
      value
    )
  ) {
    return {
      text: 'Wind Skills which can be boosted by Elemental Ground Surfaces have #% chance\nto count as being boosted by Ignited Ground'
    };
  }
  return null;
}

function tokenSet(text) {
  return new Set(normalizeText(text).split(/[^a-z#%:]+/).filter(Boolean));
}

function jaccard(a, b) {
  let shared = 0;
  for (const token of a) if (b.has(token)) shared += 1;
  return shared / (a.size + b.size - shared || 1);
}

function tokenList(text) {
  return normalizeText(text).split(/[^a-z#%:]+/).filter(Boolean);
}

function editDistance(a, b, limit) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  const previous = new Array(b.length + 1);
  const current = new Array(b.length + 1);
  for (let index = 0; index <= b.length; index += 1) previous[index] = index;
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    let rowMin = current[0];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      rowMin = Math.min(rowMin, current[j]);
    }
    if (rowMin > limit) return limit + 1;
    for (let j = 0; j <= b.length; j += 1) previous[j] = current[j];
  }
  return previous[b.length];
}

/** Token similarity tolerant of the small character swaps Windows OCR makes. */
function ocrSimilarity(text, candidate) {
  const left = tokenList(text);
  const right = tokenList(candidate);
  if (!left.length || !right.length) return 0;
  const used = new Set();
  let matches = 0;
  for (const token of left) {
    let bestIndex = -1;
    let bestDistance = Infinity;
    for (let index = 0; index < right.length; index += 1) {
      if (used.has(index)) continue;
      const limit = token.length >= 6 ? 2 : 1;
      const distance = editDistance(token, right[index], limit);
      if (distance < bestDistance && distance <= limit) {
        bestDistance = distance;
        bestIndex = index;
      }
    }
    if (bestIndex >= 0) {
      used.add(bestIndex);
      matches += 1;
    }
  }
  return matches / Math.max(left.length, right.length);
}


/** Mercenary skills and support gems, matched by their printed name. */
function buildMercenaryIndex(groups) {
  const byName = new Map();
  const byBase = new Map();
  for (const group of groups) {
    if (group.id !== 'mercenary') continue;
    for (const entry of group.entries || []) {
      const kind = String(entry.id).includes('.support_') ? 'support' : 'skill';
      const item = { id: entry.id, text: entry.text, kind };
      byName.set(item.text.toLowerCase(), item);
      const base = item.text.replace(/\s*\(Tier \d+\)$/i, '').toLowerCase();
      if (!byBase.has(base)) byBase.set(base, []);
      byBase.get(base).push(item);
    }
  }
  return { byName, byBase };
}

function buildIndex(groups) {
  const byText = new Map();
  const byLiteral = new Map();
  const byId = new Map();
  for (const group of groups) {
    for (const entry of group.entries || []) {
      byId.set(entry.id, { ...entry, type: group.id });
      const key = normalizeText(entry.text);
      const candidate = { id: entry.id, text: entry.text, type: group.id };
      if (key) {
        if (!byText.has(key)) byText.set(key, []);
        byText.get(key).push(candidate);
      }
      const literalKey = normalizeLiteralText(entry.text);
      if (literalKey) {
        if (!byLiteral.has(literalKey)) byLiteral.set(literalKey, []);
        byLiteral.get(literalKey).push(candidate);
      }
    }
  }
  // resolveMod historically receives only the by-text Map. Attach the literal
  // index to it so existing callers gain disambiguation without changing their
  // signature or copying every entry.
  byText.literalIndex = byLiteral;
  return { byText, byId, mercenary: buildMercenaryIndex(groups) };
}

function cachePath(cacheDir, game = 'poe1') {
  return path.join(cacheDir, `trade-stats-${gameConfig(game).cache}.json`);
}

function readCache(cacheDir, game = 'poe1') {
  try {
    const file = cachePath(cacheDir, game);
    if (!fs.existsSync(file)) return null;
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!parsed || !Array.isArray(parsed.groups)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(cacheDir, payload, game = 'poe1') {
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(cachePath(cacheDir, game), JSON.stringify(payload), 'utf8');
  } catch (error) {
    console.warn('[nyxih] could not cache trade stats:', error.message);
  }
}

/**
 * @returns {Promise<{groups: object[], fetchedAt: number, index: Map, count: number, fromCache: boolean, game: string}>}
 */
async function loadStats({ cacheDir, maxAge = MAX_AGE_MS, force = false, game = 'poe1' } = {}) {
  game = normalizeGame(game);
  // PoE2 patches change stat ids and texts; never keep a pre-patch stat table
  // for a week after a content update.
  const effectiveMaxAge = game === 'poe2' ? Math.min(maxAge, 12 * 60 * 60 * 1000) : maxAge;
  const cached = force ? null : readCache(cacheDir, game);
  const fresh = cached && Date.now() - cached.fetchedAt < effectiveMaxAge;

  if (fresh) {
    const index = buildIndex(cached.groups);
    return {
      groups: cached.groups,
      fetchedAt: cached.fetchedAt,
      index: index.byText,
      byId: index.byId,
      mercenary: index.mercenary,
      count: count(index.byText),
      fromCache: true,
      game
    };
  }

  const { json } = await request(`${gameConfig(game).data}/stats`, { policy: 'data' });
  const groups = json.result || [];
  if (!groups.length) throw new Error('Trade stat list came back empty.');
  const payload = { fetchedAt: Date.now(), groups };
  writeCache(cacheDir, payload, game);
  const index = buildIndex(groups);
  return {
    groups,
    fetchedAt: payload.fetchedAt,
    index: index.byText,
    byId: index.byId,
    mercenary: index.mercenary,
    count: count(index.byText),
    fromCache: false,
    game
  };
}

function count(index) {
  let total = 0;
  for (const entries of index.values()) total += entries.length;
  return total;
}

/**
 * Clipboard text and trade stat text disagree about leading "+" all the time:
 * the game writes "37 to maximum Life" where the trade site says "+# to maximum
 * Life". Both variants are tried before falling back to fuzzy matching.
 */
function signVariants(text) {
  const key = normalizeText(text);
  const variants = [key];
  // Clipboard lines carry roll ranges "(27-31)%" while trade stat text is "#%".
  const collapsed = key.replace(/\(#+\)/g, '#').replace(/#+-#+/g, '#');
  if (collapsed !== key) variants.push(collapsed);
  if (key.startsWith('+')) variants.push(key.slice(1).trim());
  else variants.push(`+${key}`);
  addSimpleWordVariants(variants, key);
  // Fixed-count stats can be worded differently on the trade site: the Ritual
  // Tablet "of Prayers" suffix prints "3(1-3) additional times" while the trade
  // stat is "an additional time" (no editable # value).
  const worded = String(text || '').replace(
    /\b\d+(?:\s*\([^)]*\))?\s+additional times?\b/i,
    'an additional time'
  );
  if (worded !== String(text || '')) variants.push(normalizeText(worded));
  // Ritual Tablets print "Map contains 3(2-3) additional Rare Chests" while
  // GGG's only matching trade stat is the presence wording "Map contains an
  // additional Rare Chest". The printed count is not a tradeable value.
  const rareChests = String(text || '').replace(
    /\bMap contains\s+\d+(?:\s*\([^)]*\))?\s+additional Rare Chests\b/i,
    'Map contains an additional Rare Chest'
  );
  if (rareChests !== String(text || '')) variants.push(normalizeText(rareChests));
  return [...new Set(variants)];
}

/**
 * Resolve one clipboard mod line to a trade stat.
 * @param {{text: string, type: string}} mod
 * @returns {{id: string, text: string, type: string, confidence: 'exact'|'fuzzy'|'none'} | null}
 */
/**
 * Equipment rolls are local by default: "Adds 2 to 59 Lightning Damage" on a wand
 * is the weapon's own damage pool, and the trade site indexes it as
 * "Adds # to # Lightning Damage (Local)" — a different stat id from the global
 * version of the same text. 93 stats have such a local twin.
 */
function preferLocalVariant(hit, index, requestedType = null) {
  if (!hit || !hit.text || /\(Local\)/i.test(hit.text)) return hit;
  const localKey = normalizeText(`${hit.text} (Local)`);
  const candidates = index.get(localKey);
  if (!candidates || !candidates.length) return hit;

  const wanted = requestedType ? candidates.find((entry) => entry.type === requestedType) : null;
  if (wanted) return { ...wanted, confidence: hit.confidence };
  const sameType = candidates.find((entry) => entry.type === hit.type);
  if (sameType) return { ...sameType, confidence: hit.confidence };
  // Never move a stat into a different type bucket just to get a local twin.
  return requestedType ? hit : { ...candidates[0], confidence: hit.confidence };
}

/**
 * Direct lookup of the requested type's "(Local)" twin.
 *
 * Resolving the global text first loses the requested type whenever the local
 * twin only exists for that type (implicit Armour, rune/enchant/crafted rolls):
 * the global hit is `explicit.*`, so swapping to "(Local)" kept `explicit.*`.
 */
function localTwinFor(text, index, requestedType) {
  if (!requestedType) return null;
  const variants = signVariants(text);
  const plain = normalizeText(text).replace(/\s*\(local\)$/i, '');
  variants.push(plain);
  for (const key of new Set(variants)) {
    const localKey = `${key.replace(/\s*\(local\)$/i, '')} (local)`;
    const candidates = index.get(localKey) || [];
    const hit = candidates.find((entry) => entry.type === requestedType);
    if (hit) return hit;
  }
  return null;
}

/**
 * PoE2 has three identical "#% more Spell Damage" trade stats (wand, staff and
 * focus). Text lookup cannot tell them apart; use the item context when it is
 * available. Returns the numeric stat hash or null.
 */
function contextualStatHash(text, options = {}) {
  const normalized = normalizeText(text)
    .replace(/\(#+\)/g, '#')
    .replace(/#+-#+/g, '#')
    .replace(/\breduced\b/g, 'increased')
    .replace(/\bless\b/g, 'more');
  const name = String(options.itemName || '').trim().toLowerCase();
  const classText = String(options.itemClass || '').trim().toLowerCase();
  const weaponClass =
    /^(?:bows?|claws?|crossbows?|daggers?|flails?|one hand (?:axes?|maces?|swords?)|quarterstaves?|sceptres?|spears?|staves?|talismans?|two hand (?:axes?|maces?|swords?)|wands?|fishing rods?)$/i.test(
      classText
    );
  if (normalized === '#% increased spirit') {
    return /\bsceptres?\b/.test(classText) ? '3984865854' : '1416406066';
  }
  if (normalized === 'recover #% of maximum mana on kill') {
    return /^(?:shields?|targes?)$/i.test(classText) ? '1030153674' : '1604736568';
  }
  if (normalized === 'dazes on hit') {
    return weaponClass ? '2933846633' : '3146310524';
  }
  if (normalized === '# to spirit' && options.requestedType === 'rune') {
    return /\bbody armours?\b/.test(classText) ? '2704225257' : '3981240776';
  }
  if (
    normalized ===
    'every # seconds, gain a random non-damaging shrine buff for # seconds'
  ) {
    return /\btwo hand maces?\b/.test(classText) ? '2879778895' : '2625554454';
  }
  if (normalized === 'enemies in your presence are blinded') {
    if (name === 'sandstorm visage') return '1464727508';
    if (name === 'vestige of darkness') return '2080373320';
  }
  const weaponTwins = {
    '#% increased attack speed': ['210067635', '681332047'],
    '# to accuracy rating': ['691932474', '803737631'],
    '# to all attributes': ['2897413282', '1379411836'],
    '#% increased critical hit chance': ['2375316951', '587431675'],
    '#% chance to impale enemies on hit with attacks': ['725880290', '3739863694'],
    '#% chance to intimidate enemies for # seconds on hit': ['2089652545', '78985352'],
    '#% chance to poison on hit': ['3885634897', '795138349'],
    '#% of physical attack damage leeched as life': ['55876295', '3593843976'],
    '#% of physical attack damage leeched as mana': ['669069897', '3237948413'],
    'adds # to # chaos damage': ['2223678961', '3531280422'],
    'adds # to # cold damage': ['1037193709', '2387423236'],
    'adds # to # fire damage': ['709508406', '321077055'],
    'adds # to # lightning damage': ['3336890334', '1334060246'],
    'adds # to # physical damage': ['1940865751', '960081730']
  };
  if (weaponTwins[normalized]) return weaponTwins[normalized][weaponClass ? 0 : 1];
  const armourClass =
    /^(?:body armours?|helmets?|gloves?|boots?|(?:tower |crest )?shields?|targes?)$/i.test(classText);
  const armourTwins = {
    '# to armour': ['3484657501', '809229260'],
    '# to evasion rating': ['53045048', '2144192055'],
    '# to maximum energy shield': ['4052037485', '3489782002'],
    '#% increased block chance': ['2481353198', '4147897060'],
    '#% increased armour': ['1062208444', '2866361420'],
    '#% increased evasion rating': ['124859000', '2106365538']
  };
  if (armourTwins[normalized]) return armourTwins[normalized][armourClass ? 0 : 1];
  if (normalized === '#% increased duration') {
    if (/flasks?$/i.test(classText)) return '1256719186';
    if (/^charms?$/i.test(classText)) return '2541588185';
    return null;
  }
  if (normalized === '#% increased cooldown recovery rate') {
    return /^tinctures?$/i.test(classText) ? '239144' : '1004011302';
  }
  if (normalized === '#% increased effect') {
    return /^tinctures?$/i.test(classText) ? '3529940209' : '2448920197';
  }
  if (normalized === '#% increased time before lockdown') {
    return /^heist (?:gear|tools?|cloaks?|brooches?)$/i.test(classText)
      ? '2435922859'
      : '429193272';
  }
  if (normalized === 'guards take #% increased damage') {
    return /relics?$/i.test(classText) ? '408585189' : '873692616';
  }
  // EE2's ItemCategory.Tablet is named "TowerAugment"; the clipboard class is
  // "Tablet"/"Tablets" (Nyxih's matrix category is "TowerAugmentation").
  const towerAugmentation = /^(?:tablets?|toweraugment(?:ation)?)$/i.test(classText);
  if (normalized === '#% increased experience gain') {
    return towerAugmentation ? '57434274' : '3666934677';
  }
  if (normalized === '#% increased rarity of items found' && towerAugmentation) {
    return '2306002879';
  }
  if (
    normalized === '#% increased gold found in this area' ||
    normalized === '#% increased gold found in map' ||
    normalized === '#% increased gold found in your maps'
  ) {
    return towerAugmentation ? '1276056105' : '1133965702';
  }
  if (/^has # charm slots?$/.test(normalized)) {
    return /^belts?$/i.test(classText) ? '2582079000' : '1416292992';
  }
  if (
    normalized ===
    '#% increased rarity of items found your other modifiers to rarity of items found do not apply'
  ) {
    return /^(?:body armours?|gloves?)$/i.test(classText) ? '2261942307' : '1602191394';
  }
  if (normalized === 'grants skill: level # lightning bolt') {
    return /^amulets?$/i.test(classText) ? 'skill.unique_breach_lightning_bolt' : 'skill.lightning_bolt';
  }
  if (normalized === 'grants skill: level # blink') {
    return /^body armours?$/i.test(classText) ? 'skill.blink' : 'skill.blink_reservation';
  }
  if (normalized === 'grants skill: level # decompose') {
    return /^boots?$/i.test(classText) ? 'skill.corpse_cloud_triggered' : 'skill.corpse_cloud';
  }
  // Unique-only exceptions where the printed class does not match the trade
  // stat's class bucket (verified against PoB 1.0 trade hashes / 1.0 data):
  // Dusk Vigil (Ashen Staff) uses the wand "more Spell Damage" stat, and the
  // two "more Spell Fire Damage" uniques use different IDs.
  if (normalized === '#% more spell damage' && name === 'dusk vigil') return '586295982';
  if (normalized === '#% more spell fire damage' || normalized === '#% less spell fire damage') {
    if (name === 'ashcaller') return '1727490735';
    if (name === 'the searing touch') return '2819922232';
    const fireHints = [options.itemClass, options.baseType, ...(options.itemTags || [])]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (/\b(?:wand|wands)\b/.test(fireHints)) return '1727490735';
    if (/\b(?:staff|staves|stave)\b/.test(fireHints)) return '2819922232';
    return null;
  }
  if (normalized !== '#% more spell damage' && normalized !== '#% less spell damage') return null;
  const hints = [options.itemClass, options.baseType, ...(options.itemTags || [])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  if (/\b(?:wand|wands)\b/.test(hints)) return '586295982';
  if (/\b(?:staff|staves|stave)\b/.test(hints)) return '2886964002';
  if (/\b(?:focus|foci)\b/.test(hints)) return '3217704906';
  return null;
}

/**
 * @param {object} mod parsed mod
 * @param {Map} index stats index
 * @param {string|null} prefer mod type preference
 * @param {{preferLocal?: boolean, game?: 'poe1'|'poe2', ocr?: boolean, fuzzyPool?: Set, exactOnly?: boolean}} options
 *   exactOnly keeps the lookup inside the official index (plus the resolver's
 *   exact wording special cases): offline aliases and fuzzy guesses are skipped.
 *   It is used when extending a candidate across several printed lines.
 */
function resolveMod(mod, index, prefer = null, options = {}) {
  if (
    options.game === 'poe2' &&
    normalizeText(mod.text) === '#% chance to daze on hit'
  ) {
    // EE2's generated matcher table accepts the chance wording for the
    // numberless "Dazes on Hit" trade stat.
    mod = { ...mod, text: 'Dazes on Hit' };
  }
  const jewelSocket = /^You can only Socket (Emerald|Ruby|Sapphire) Jewels in this item$/i.exec(
    String(mod.text || '').trim()
  );
  if (options.game === 'poe2' && jewelSocket) {
    const ids = {
      Emerald: 'explicit.stat_3598729471',
      Ruby: 'explicit.stat_4031148736',
      Sapphire: 'explicit.stat_21302430'
    };
    return {
      id: ids[jewelSocket[1]],
      text: String(mod.text).trim(),
      type: 'explicit',
      confidence: 'exact'
    };
  }
  const hitsBreak = /^Hits Break (\d+(?:\.\d+)?) Armour$/i.exec(String(mod.text || '').trim());
  if (options.game === 'poe2' && hitsBreak) {
    return {
      id: 'explicit.stat_289086688',
      text: 'Breaks # Armour on Hit',
      type: 'explicit',
      confidence: 'exact'
    };
  }
  if (options.game === 'poe2') {
    const exact = String(mod.text || '').trim();
    const requested = prefer || mod.type || "explicit";
    const type = ["explicit", "fractured", "desecrated"].includes(requested)
      ? requested
      : "explicit";
    if (/^\d+(?:\.\d+)?% to Monster Critical Damage Bonus$/i.test(exact)) {
      return {
        id: `${type}.stat_57326096`,
        text: "Monsters have #% Critical Damage Bonus",
        type,
        confidence: "exact"
      };
    }
    if (/^\d+(?:\.\d+)? to maximum number of Summoned Ballista Totems$/i.test(exact)) {
      return {
        id: `${type}.stat_1823942939`,
        text: "# to Ballista Totem Limit",
        type,
        confidence: "exact"
      };
    }
  }
  // PoE2 trap bases print "Trap Rearm time is 4 seconds", while the trade
  // implicit template is singular ("Trap Rearm time is # second").
  if (/^Trap Rearm time is\s+\d+(?:\.\d+)?\s+seconds$/i.test(String(mod.text || '').trim())) {
    mod = { ...mod, text: String(mod.text).replace(/\bseconds\b/i, 'second') };
  }
  // Doedre's Tenure prints "Spells have +0.1 seconds to Total Cast Time" while
  // the trade stat template is singular ("... # second ..."). Normalize the
  // unit word so the explicit stat resolves instead of falling just below the
  // fuzzy threshold and appearing as read-but-not-filterable.
  if (/^Spells have\s+[+-]?\d+(?:\.\d+)?\s+seconds to Total Cast Time$/i.test(String(mod.text || '').trim())) {
    mod = { ...mod, text: String(mod.text).replace(/\bseconds\b/i, 'second') };
  }
  const onslaughtKill = /^Gain Onslaught for (4|10) seconds on Kill$/i.exec(
    String(mod.text || '').trim()
  );
  if (options.game !== 'poe2' && onslaughtKill) {
    // APT's value-100 matcher for the chance-to-gain Onslaught wording.
    if (!Array.isArray(mod.values) || !mod.values.length) mod.values = [100];
    mod = {
      ...mod,
      text: `#% chance to gain Onslaught for ${onslaughtKill[1]} seconds on Kill`
    };
  }
  const local = Boolean(options.preferLocal);
  const preferred = TYPE_PREFERENCE[prefer || mod.type] || TYPE_PREFERENCE.explicit;
  const requestedType = prefer || mod.type || 'explicit';
  if (options.game === 'poe2' && ['sanctum', 'sanctified'].includes(requestedType)) {
    const sanctumAliases = {
      '#% increased monster damage': 'sanctum.stat_1890519597',
      '#% maximum player resistances': 'sanctum.stat_3376488707',
      '#% increased movement speed': 'sanctum.stat_1416455556',
      '#% reduced movement speed': 'sanctum.stat_1416455556',
      'players have #% increased movement speed': 'sanctum.stat_1416455556',
      'players have #% reduced movement speed': 'sanctum.stat_1416455556'
    };
    const aliasId = sanctumAliases[normalizeText(mod.text)];
    if (aliasId) {
      return {
        id: aliasId,
        text: index.get(normalizeText(mod.text))?.find((entry) => entry.id === aliasId)?.text || mod.text,
        type: 'sanctum',
        confidence: 'exact'
      };
    }
  }
  const strictFamily = Boolean(mod.annotated) && requestedType !== 'explicit';
  const finish = (hit) => (local ? preferLocalVariant(hit, index, requestedType) : hit);
  if (
    options.game !== 'poe2' &&
    requestedType === 'explicit' &&
    String(mod.text || '').trim() ===
      'Gain an Endurance Charge every # seconds while Stationary'
  ) {
    return finish({
      id: 'explicit.stat_3331206505',
      text: 'Gain an Endurance Charge each second while Stationary',
      type: 'explicit',
      confidence: 'exact'
    });
  }
  if (strictFamily && requestedType === 'desecrated' && normalizeText(mod.text) === 'recover #% of maximum mana on kill') {
    return { id: 'desecrated.stat_1604736568', text: 'Recover #% of maximum Mana on Kill (Jewel)', type: 'desecrated', confidence: 'exact' };
  }

  if (local) {
    const direct = localTwinFor(String(mod.text || ''), index, requestedType);
    if (direct) return { ...direct, confidence: 'exact' };
  }

  // The game prints some integer mods as words. The trade site indexes the
  // numeric template, so "an additional Target" is "# additional Targets" (1).
  if (
    requestedType === 'explicit' &&
    /^Projectiles Pierce an additional Target$/i.test(String(mod.text || '').trim())
  ) {
    if (!Array.isArray(mod.values) || !mod.values.length) mod.values = [1];
    return {
      id: 'explicit.stat_2067062068',
      text: 'Projectiles Pierce # additional Targets',
      type: 'explicit',
      confidence: 'exact'
    };
  }

  // PoE 2 rune wording: "fire an additional Arrow" is the fixed 1-arrow
  // version of the trade stat "fire # additional Arrows". The singular/worded
  // line has no number for the normal text lookup to anchor on.
  if (/^Bow Attacks fire an additional Arrow$/i.test(String(mod.text || '').trim())) {
    if (!Array.isArray(mod.values) || !mod.values.length) mod.values = [1];
    const candidates = index.get(normalizeText('Bow Attacks fire # additional Arrows')) || [];
    for (const type of preferred) {
      const hit = candidates.find((entry) => entry.type === type);
      if (hit) return finish({ ...hit, confidence: 'exact' });
    }
    const fallback = candidates.find((entry) => entry.type === requestedType) || candidates[0];
    if (fallback) return finish({ ...fallback, confidence: 'exact' });
  }

  // Socketed support gems print "... Concentrated Effect Support". The trade
  // site exposes several variants; the searchable one is usually the
  // explicit.effect_* stat with the full printed text.
  if (/^Socketed Gems are Supported by Level/i.test(String(mod.text || '').trim())) {
    const supportKey = normalizeText(mod.text);
    const supportCandidates = index.get(supportKey) || [];
    const sameFamily = supportCandidates.filter((entry) => entry.type === requestedType);
    const support =
      requestedType === 'explicit'
        ? supportCandidates.find((entry) => /^explicit\.effect_/.test(entry.id)) ||
          supportCandidates.find((entry) => /^explicit\.indexable_support_/.test(entry.id)) ||
          supportCandidates.find((entry) => entry.type === 'explicit')
        : sameFamily.find((entry) => /\.effect_/.test(entry.id)) || sameFamily[0];
    if (support) {
      const supportAlternatives = [
        ...new Set(
          supportCandidates
            .filter(
              (entry) =>
                entry.type === support.type &&
                normalizeLiteralText(entry.text) === normalizeLiteralText(support.text)
            )
            .map((entry) => entry.id)
        )
      ];
      return finish({
        ...support,
        confidence: 'exact',
        ...(supportAlternatives.length > 1 ? { alternatives: supportAlternatives } : {})
      });
    }
  }

  // EE2 selects the Shield stat for "Recover #% of maximum Mana on Kill" and
  // the jewel-suffixed twin for every other class. The jewel twin's official
  // text carries " (Jewel)", so look it up explicitly when the printed line
  // omits that qualifier.
  if (
    requestedType === 'explicit' &&
    normalizeText(mod.text) === 'recover #% of maximum mana on kill' &&
    !/(?:shield|targe)/i.test(String(options.itemClass || ''))
  ) {
    const jewelCandidates = index.get(normalizeText(`${mod.text} (Jewel)`)) || [];
    const jewelHit = jewelCandidates.find((entry) => entry.type === 'explicit');
    if (jewelHit) return finish({ ...jewelHit, confidence: 'exact' });
  }
  const contextHash = contextualStatHash(mod.text, { ...options, requestedType });
  if (
    options.game !== 'poe2' &&
    /^tinctures?$/i.test(String(options.itemClass || '')) &&
    normalizeText(mod.text) ===
      'melee strike skills deal splash damage to surrounding targets'
  ) {
    // APT's Tincture select uses the value-0 short matcher for the official
    // longer #% reduced Area of Effect stat.
    const tinctureHit = (
      index.get(
        normalizeText(
          'Melee Strike Skills deal Splash Damage to surrounding targets, with #% reduced Area of Effect'
        )
      ) || []
    ).find((entry) => entry.type === 'explicit');
    if (tinctureHit) return finish({ ...tinctureHit, confidence: 'exact' });
  }
  if (options.game !== 'poe2') {
    const aptFixed = loadAptFixedValueWordings()[normalizeText(mod.text)];
    if (aptFixed) {
      const type =
        [requestedType, ...preferred].find((candidate) => aptFixed.ids[candidate]?.length) ||
        Object.keys(aptFixed.ids).find((candidate) => aptFixed.ids[candidate]?.length);
      const id = type ? aptFixed.ids[type][0] : null;
      if (id) {
        if (!Array.isArray(mod.values) || !mod.values.length) mod.values = [aptFixed.value];
        return finish({ id, text: mod.text, type, confidence: 'exact' });
      }
    }
    if (APT_WORDING_OVERRIDES.has(normalizeText(mod.text))) {
      const aptMatcher = loadAptMatcherWordings()[normalizeText(mod.text)];
      if (aptMatcher) {
        const type =
          [requestedType, ...preferred].find((candidate) => aptMatcher.ids[candidate]?.length) ||
          Object.keys(aptMatcher.ids).find((candidate) => aptMatcher.ids[candidate]?.length);
        const id = type ? aptMatcher.ids[type][0] : null;
        if (id) return finish({ id, text: mod.text, type, confidence: 'exact' });
      }
    }
  }
  const chooseExact = (candidates) => {
    if (!candidates.length) return null;
    let hit = null;
    let resolvedByContext = false;
    if (contextHash) {
      const contextualCandidates = candidates.filter(
        (entry) =>
          String(entry.id || '') === contextHash ||
          String(entry.id || '').endsWith(`stat_${contextHash}`)
      );
      let contextual = contextualCandidates.find((entry) => entry.type === requestedType);
      // APT select groups can deliberately choose another trade family for a
      // context (Guard damage on a relic → sanctum.stat_*, non-heist
      // Lockdown → enchant.stat_*). Accept a unique matching context ID then.
      if (
        !contextual &&
        requestedType === 'explicit' &&
        contextualCandidates.length === 1
      ) {
        contextual = contextualCandidates[0];
      }
      if (
        !contextual &&
        contextualCandidates.length > 0 &&
        candidates.every((other) => other.type === contextualCandidates[0].type)
      ) {
        contextual = contextualCandidates[0];
      }
      if (contextual) {
        hit = contextual;
        resolvedByContext = true;
      }
    }
    // Clipboard family annotations are authoritative: a line explicitly
    // marked (desecrated)/(implicit)/(enchant)/(fractured)/... must resolve
    // inside that family or fail visibly — never borrow a lookalike stat from
    // another family. Unannotated lines use the normal explicit preference.
    if (!hit && strictFamily) {
      const strictHit = candidates.find((entry) => entry.type === requestedType);
      if (strictHit) hit = strictHit;
      else return null;
    }
    if (!hit) {
      for (const type of preferred) {
        const preferredHit = candidates.find((entry) => entry.type === type);
        if (preferredHit) {
          hit = preferredHit;
          break;
        }
      }
    }
    if (!hit) hit = candidates[0];
    const optionId = OPTIONIZED_STAT_PREFERENCE.get(normalizeText(hit.text));
    if (optionId) {
      const optionHit = candidates.find(
        (entry) => entry.type === hit.type && String(entry.id).endsWith(`|${optionId}`)
      );
      if (optionHit) {
        hit = optionHit;
        resolvedByContext = true;
      }
    }
    const alternatives =
      options.game === 'poe2'
        ? ee2Poe2MetadataForResolver().tradeIdAlternatives?.[
            `${hit.type}:${hit.id}`
          ] || []
        : [
            ...new Set(
              candidates
                .filter(
                  (entry) =>
                    entry.type === hit.type &&
                    normalizeLiteralText(entry.text) === normalizeLiteralText(hit.text)
                )
                .map((entry) => entry.id)
            )
          ];
    return {
      ...hit,
      confidence: 'exact',
      ...(resolvedByContext || alternatives.length < 2 ? {} : { alternatives })
    };
  };
  // Class-qualified official duration templates: flasks and charms both print
  // "#% increased Duration", but the trade stats carry " (Flask)" / " (Charm)".
  {
    const normalized = normalizeText(mod.text);
    const classText = String(options.itemClass || '');
    let qualifier = null;
    if (normalized === '#% increased duration') {
      if (/flasks?$/i.test(classText)) qualifier = ' (Flask)';
      else if (/^charms?$/i.test(classText)) qualifier = ' (Charm)';
    }
    if (qualifier) {
      const hit = chooseExact(index.get(normalizeText(`${mod.text}${qualifier}`)) || []);
      if (hit) return finish(hit);
    }
  }
  // Tower Augmentation area mods use different trade stats from ordinary map
  // mods; two of them only exist in the official table with a qualifier.
  if (/^(?:tablets?|toweraugment(?:ation)?)$/i.test(String(options.itemClass || ''))) {
    const normalized = normalizeText(mod.text)
      .replace(/\breduced\b/g, 'increased')
      .replace(/\bless\b/g, 'more');
    const towerText =
      normalized === '#% increased gold found in this area'
        ? '#% increased Gold found in this Area (Gold Piles)'
        : normalized === '#% increased rarity of items found'
          ? '#% increased Rarity of Items found in Map'
          : null;
    if (towerText) {
      const hit = chooseExact(index.get(normalizeText(towerText)) || []);
      if (hit) return finish(hit);
    }
  }
  // Non-Overseer maps use the "contains # additional ..." bulk-count stat,
  // which cannot be reached from the singular printed wording by literal key.
  if (!/overseer tablet/i.test(String(options.baseType || ''))) {
    const normalized = normalizeText(mod.text);
    const bulkText =
      normalized === 'map contains an additional strongbox'
        ? 'Map contains # additional Strongboxes'
        : normalized === 'map contains an additional azmeri spirit'
          ? 'Map contains # additional Azmeri Spirit'
          : null;
    if (bulkText) {
      const hit = chooseExact(index.get(normalizeText(bulkText)) || []);
      if (hit) return finish(hit);
    }
  }
  // Deflection wording changed in the game UI: current items print
  // "#% to amount of Damage Prevented by Deflection" while the official trade
  // stat is still "Prevent #% of Damage from Deflected Hits". Keep the signed
  // numeric roll (a negative value is a real reduced-deflection roll).
  const deflected = /^(-?\d+(?:\.\d+)?)% to amount of Damage Prevented by Deflection$/i.exec(
    String(mod.text || '').trim()
  );
  if (deflected) {
    const hit = chooseExact(index.get(normalizeText('Prevent #% of Damage from Deflected Hits')) || []);
    if (hit) {
      if (!Array.isArray(mod.values) || !mod.values.length) mod.values = [Number(deflected[1])];
      return finish(hit);
    }
  }
  const deflectedConditional =
    /^(-?\d+(?:\.\d+)?)% to amount of Damage Prevented by Deflection if you haven't Deflected a Hit Recently$/i.exec(
      String(mod.text || '').trim()
    );
  if (deflectedConditional) {
    const hit = chooseExact(
      index.get(
        normalizeText(
          "Prevent #% of Damage from Deflected Hits if you've Deflected no Hits Recently"
        )
      ) || []
    );
    if (hit) {
      if (!Array.isArray(mod.values) || !mod.values.length) {
        mod.values = [Number(deflectedConditional[1])];
      }
      // This printed wording is inverse of the positive "Prevent" stat.
      mod.values = mod.values.map((value) => -value);
      mod.signApplied = true;
      return finish(hit);
    }
  }
  const worded = wordedValueStat(mod.text);
  if (worded) {
    const hit = chooseExact(index.get(normalizeText(worded.text)) || []);
    if (hit) {
      if (Array.isArray(worded.values)) {
        mod.values = worded.values.slice();
      } else if (worded.negatesPrintedRoll) {
        // "Require 3 fewer enemies..." (and the other negated wordings) must
        // replace the positive printed roll, not only fill an empty values
        // array; the parser has already extracted the printed 3.
        mod.values = [worded.value];
        if (mod.bounds) {
          mod.bounds = { min: -Number(mod.bounds.max), max: -Number(mod.bounds.min) };
        }
        mod.signApplied = true;
      } else if (
        worded.value !== undefined &&
        (!Array.isArray(mod.values) || !mod.values.length)
      ) {
        mod.values = [worded.value];
      }
      return finish(hit);
    }
  }
  // Prefer templates that preserve literal constants ("per 20 Dexterity",
  // "for 10 seconds", "100% Arcane Might") before the fully #-generalized
  // index. The old all-# key made different official stats collide and select
  // whichever id happened to appear first in the cache.
  const aptPercentFlagMerge = options.game !== 'poe2'
    ? [
        {
          plain: 'Instant Recovery',
          percent: '#% of Recovery applied Instantly'
        },
        {
          plain: 'Your Chaos Damage Poisons Enemies',
          percent: 'Your Chaos Damage has #% chance to Poison Enemies'
        },
        {
          plain: 'Gain a Flask Charge when you deal a Critical Strike',
          percent: '#% chance to gain a Flask Charge when you deal a Critical Strike'
        },
        {
          plain: 'Gain a Frenzy Charge on Critical Strike',
          percent: '#% chance to gain a Frenzy Charge on Critical Strike'
        },
        {
          plain: 'Curse Enemies with Vulnerability on Hit',
          percent: '#% chance to Curse Enemies with Vulnerability on Hit'
        },
        {
          plain: 'Curse Enemies with Elemental Weakness on Hit',
          percent: '#% chance to Curse Enemies with Elemental Weakness on Hit'
        },
        {
          plain: 'Curse Enemies with Enfeeble on Hit',
          percent: '#% chance to Curse Enemies with Enfeeble on Hit'
        },
        {
          plain: 'Hits ignore Enemy Physical Damage Reduction',
          percent: 'Hits have #% chance to ignore Enemy Physical Damage Reduction'
        },
        {
          plain: 'Curse Enemies with Flammability on Hit',
          percent: '#% chance to Curse Enemies with Flammability on Hit',
          explicitFlagId: 'explicit.stat_338121249',
          explicitPrimaryId: 'explicit.stat_654274615'
        },
        {
          plain: 'Curse Enemies with Temporal Chains on Hit',
          percent: '#% chance to Curse Enemies with Temporal Chains on Hit',
          explicitFlagId: 'explicit.stat_3433724931',
          explicitPrimaryId: 'explicit.stat_4139135963'
        },
        {
          plain: 'Chaos Damage taken does not bypass Energy Shield',
          percent: '#% of Chaos Damage taken does not bypass Energy Shield',
          explicitFlagId: 'explicit.stat_1119465199',
          explicitPrimaryId: 'explicit.stat_1865744989'
        }
      ].find((entry) =>
        normalizeText(mod.text) === normalizeText(entry.plain)
      )
    : null;
  if (aptPercentFlagMerge) {
    const hit = chooseExact(index.get(normalizeText(aptPercentFlagMerge.plain)) || []);
    if (hit) {
      if (!Array.isArray(mod.values) || !mod.values.length) mod.values = [100];
      if (
        hit.type === 'explicit' &&
        aptPercentFlagMerge.explicitFlagId === hit.id &&
        aptPercentFlagMerge.explicitPrimaryId
      ) {
        const primary =
          (index.get(normalizeText(aptPercentFlagMerge.plain)) || []).find(
            (entry) => entry.id === aptPercentFlagMerge.explicitPrimaryId
          ) ||
          {
            id: aptPercentFlagMerge.explicitPrimaryId,
            text: aptPercentFlagMerge.plain,
            type: 'explicit'
          };
        return finish({
          ...primary,
          confidence: 'exact',
          alternatives: [...new Set([hit.id, ...(primary.alternatives || [])])]
        });
      }
      const pctCandidates = index.get(normalizeText(aptPercentFlagMerge.percent)) || [];
      const pct =
        pctCandidates.find((entry) => entry.type === hit.type) ||
        pctCandidates.find((entry) => entry.id !== hit.id);
      if (pct && pct.id !== hit.id) {
        return finish({
          ...pct,
          confidence: 'exact',
          alternatives: [...new Set([hit.id, ...(pct.alternatives || [])])]
        });
      }
    }
  }
  const aptFlagMerge = options.game !== 'poe2'
    ? [
        {
          text: '+40% to Maximum Effect of Shock',
          value: 40,
          primary: '+#% to Maximum Effect of Shock',
          primaryStat: '4264358613',
          altStat: '4007740198'
        },
        {
          text: 'Cast Level 20 Fire Burst on Hit',
          value: 20,
          primary: 'Cast Level # Fire Burst on Hit',
          primaryStat: '1606553462',
          altStat: '1621470436'
        },
        {
          text: 'Enemies Frozen by you take 20% increased Damage',
          value: 20,
          primary: 'Enemies Frozen by you take #% increased Damage',
          primaryStat: '1588094148',
          altStat: '849085925'
        },
        {
          text: 'Grants Immunity to Ignite for 4 seconds if used while Ignited\nRemoves all Burning when used',
          value: 4,
          primary: 'Grants Immunity to Ignite for # seconds if used while Ignited\nRemoves all Burning when used',
          primaryStat: '2361218755',
          altStat: '2695527599'
        },
        {
          text: 'Shocks you inflict spread to other Enemies within 1.5 metres',
          value: 1.5,
          primary: 'Shocks you inflict spread to other Enemies within # metre',
          primaryStat: '424549222',
          altStat: '1640259660'
        }
      ].find((entry) => normalizeText(mod.text) === normalizeText(entry.text))
    : null;
  if (aptFlagMerge && Number(mod.values?.[0]) === aptFlagMerge.value) {
    const allCandidates = [
      ...(index.get(normalizeText(aptFlagMerge.text)) || []),
      ...(index.get(normalizeText(aptFlagMerge.primary)) || [])
    ];
    const primaryCandidates = allCandidates
      .filter((entry) => String(entry.id).endsWith(`stat_${aptFlagMerge.primaryStat}`));
    const hit = allCandidates.find(
      (entry) =>
        String(entry.id).endsWith(`stat_${aptFlagMerge.altStat}`) &&
        entry.type === requestedType
    ) ||
      allCandidates.find((entry) => String(entry.id).endsWith(`stat_${aptFlagMerge.altStat}`));
    const primary =
      primaryCandidates.find((entry) => entry.type === requestedType) ||
      primaryCandidates.find((entry) => entry.type === hit?.type) ||
      primaryCandidates[0];
    if (hit && primary && primary.id !== hit.id) {
      return finish({
        ...primary,
        confidence: 'exact',
        alternatives: [...new Set([hit.id, ...(primary.alternatives || [])])]
      });
    }
  }
  if (options.game === 'poe2') {
    if (/^Your Maps contain\b.*\bStrongbox(?:es)?\b/i.test(String(mod.text || '').trim())) {
      const strongboxHit = chooseExact(
        index.get(normalizeText('Map contains # additional Strongboxes')) || []
      );
      if (strongboxHit) return finish({ ...strongboxHit, confidence: 'exact' });
    }
    const numericMapCount = /^(.*?) (\d+(?:\.\d+)?) additional (Essences?|Shrines?|Strongbox(?:es)?|Abyss(?:es)?|Azmeri Spirits?)$/i.exec(
      String(mod.text || '').trim()
    );
    if (numericMapCount) {
      const singular = {
        Essences: 'Essence',
        Essence: 'Essence',
        Shrines: 'Shrine',
        Shrine: 'Shrine',
        Strongboxes: 'Strongbox',
        Strongbox: 'Strongbox',
        Abysses: 'Abyss',
        Abyss: 'Abyss',
        'Azmeri Spirits': 'Azmeri Spirit',
        'Azmeri Spirit': 'Azmeri Spirit'
      }[numericMapCount[3].replace(/\b(essences|shrines|strongboxes|abysses|azmeri spirits)\b/i, (value) => {
        const lower = value.toLowerCase();
        return lower === 'azmeri spirits'
          ? 'Azmeri Spirits'
          : lower[0].toUpperCase() + lower.slice(1);
      })];
      const prefix = numericMapCount[1]
        .replace(/\bArea contains\b/i, 'Map contains')
        .replace(/\bYour Maps contain\b/i, 'Map contains');
      if (
        /^azmeri spirits?$/i.test(numericMapCount[3]) &&
        !/overseer tablet/i.test(String(options.baseType || ''))
      ) {
        const azmeriHit = chooseExact(
          index.get(
            normalizeText(
              `${prefix} ${numericMapCount[2]} additional Azmeri Spirit`
            )
          ) || []
        );
        if (azmeriHit) {
          const { alternatives: _azmeriAlternatives, ...azmeriClean } = azmeriHit;
          return finish({ ...azmeriClean, confidence: 'exact' });
        }
      }
      const mapCountHit =
        numericMapCount[3].toLowerCase().startsWith('strongbox')
          ? null
          : chooseExact(
              index.get(normalizeText(`${prefix} an additional ${singular}`)) || []
            );
      if (mapCountHit) {
        const { alternatives: _mapAlternatives, ...mapCountClean } = mapCountHit;
        return finish({ ...mapCountClean, confidence: 'exact' });
      }
    }
  }
  if (contextHash && options.game === 'poe2') {
    const contextualKey = normalizeText(
      String(mod.text || '')
        .replace(/\breduced\b/gi, 'increased')
        .replace(/\bless\b/gi, 'more')
    );
    const contextualHit = (index.get(contextualKey) || []).find(
      (entry) =>
        entry.type === requestedType &&
        String(entry.id || '') === String(contextHash) ||
        (entry.type === requestedType &&
          String(entry.id || '').endsWith(`stat_${contextHash}`))
    );
    if (contextualHit) return finish({ ...contextualHit, confidence: 'exact' });
  }
  if (
    options.game === 'poe2' &&
    requestedType === 'implicit' &&
    normalizeText(mod.text) === 'culling strike'
  ) {
    const cullingHit = (index.get(normalizeText('Culling Strike (Local)')) || []).find(
      (entry) => entry.type === 'implicit'
    );
    if (cullingHit) return finish({ ...cullingHit, confidence: 'exact' });
  }
  if (index.literalIndex && /\d/.test(String(mod.text || ''))) {
    for (const key of literalKeyVariants(mod.text)) {
      const keys = / \((?:global|local)\)$/.test(key) ? [key] : [key, `${key} (global)`];
      let hit = null;
      for (const candidateKey of keys) {
        hit = chooseExact(index.literalIndex.get(candidateKey) || []);
        if (hit) break;
      }
      if (hit) return finish(hit);
    }
  }
  for (const key of signVariants(mod.text)) {
    const keys = / \((?:global|local)\)$/.test(key) ? [key] : [key, `${key} (global)`];
    for (const candidateKey of keys) {
      const hit = chooseExact(index.get(candidateKey) || []);
      if (hit) return finish(hit);
    }
  }
  if (options.game === 'poe2') {
    // EE2's generated matcher table carries additional wordings for map and
    // gold area mods ("in your Maps", "in Map", reduced polarity, and the
    // "(Gold Piles)" official suffix). Only use these after the official
    // exact wording above did not resolve, so distinct official stats that
    // share the plain wording keep their normal identity.
    const aliWorded = String(mod.text || '')
      .replace(/\bin your Maps\b/gi, 'in Map')
      .replace(/\bin this Area\b/gi, 'in Map')
      .replace(/\bYour Maps contain\b/gi, 'Map contains')
      .replace(/\bArea contains\b/gi, 'Map contains')
      .replace(/\buses remaining\b/gi, 'use remaining')
      .replace(/\.\s*-?1% to this value when used\s*$/i, '')
      .replace(/\breduced\b/gi, 'increased')
      .replace(/\bless\b/gi, 'more');
    const attempts = new Set();
    if (aliWorded !== String(mod.text || '')) attempts.add(aliWorded);
    {
      const worded = /^(.*?) (\d+(?:\.\d+)?) additional (Essences|Shrines|Strongboxes|Abysses|Azmeri Spirits)$/i.exec(
        aliWorded
      );
      if (worded) {
        const singular = {
          Essences: 'Essence',
          Shrines: 'Shrine',
          Strongboxes: 'Strongbox',
          Abysses: 'Abyss',
          'Azmeri Spirits': 'Azmeri Spirit'
        }[worded[3]];
        const prefix = worded[1]
          .replace(/\bArea contains\b/i, 'Map contains')
          .replace(/\bYour Maps contain\b/i, 'Map contains');
        attempts.add(`${prefix} an additional ${singular}`);
      }
    }
    if (aliWorded !== String(mod.text || '')) {
      const className = String(options.itemClass || '');
      if (/flasks?$/i.test(className)) attempts.add(`${aliWorded} (Flask)`);
      if (/^charms?$/i.test(className)) attempts.add(`${aliWorded} (Charm)`);
    }
    if (/\b(?:increased|reduced)\s+Gold\s+found\s+in\b/i.test(String(mod.text || ''))) {
      const goldText = String(mod.text || '')
        .replace(/\bin your Maps\b/gi, 'in Map')
        .replace(/\bin this Area\b/gi, 'in Map')
        .replace(/\breduced\b/gi, 'increased');
      if (/^(?:tablets?|toweraugment(?:ation)?)$/i.test(String(options.itemClass || ''))) {
        attempts.add(`${goldText} (Gold Piles)`);
      } else {
        attempts.add(goldText.replace(/\bin Map\b/i, 'in this Area'));
      }
    }
    if (/^Lose\s+\d+(?:\.\d+)?% of maximum Mana on Kill$/i.test(String(mod.text || '').trim())) {
      attempts.add(String(mod.text).replace(/^Lose\b/i, 'Recover'));
    }
    if (
      requestedType === 'implicit' &&
      normalizeText(mod.text) === 'culling strike'
    ) {
      attempts.add(`${mod.text} (Local)`);
    }
    for (const aliasText of attempts) {
      if (aliasText === String(mod.text || '')) continue;
      const aliasCandidates = index.get(normalizeText(aliasText)) || [];
      const aliasHit = chooseExact(aliasCandidates);
      if (aliasHit) return finish({ ...aliasHit, confidence: 'exact' });
    }
  }
  // Some advanced clipboard lines append the chosen option in parentheses,
  // e.g. a Timeless tribute prints "tribute to Amanamu(Amanamu-Ulaman)" while
  // the official template ends at "tribute to Amanamu". Only after confirming
  // the parenthesised text is not itself official, try the stem without that
  // annotation (and the first hyphenated option name).
  const trailingOption = /^([\s\S]*\S)\s*\(([^()]*)\)\s*$/.exec(String(mod.text || ''));
  if (trailingOption) {
    const stem = trailingOption[1].trim();
    const firstOption = trailingOption[2].split(/[-–—]/)[0].trim();
    for (const candidateText of new Set([stem, firstOption ? `${stem} (${firstOption})` : ''])) {
      if (!candidateText) continue;
      for (const key of signVariants(candidateText)) {
        const hit = chooseExact(index.get(key) || []);
        if (hit) return finish(hit);
      }
    }
  }
  if (options.game !== 'poe2') {
    // APT's reduced/removes/lose alternate wordings that collide with another
    // official template. The table stores the official opposite-polarity text,
    // so the normal group.negated path supplies the sign exactly once.
    const polarityAlt = loadAptNegatedPolarityWordings()[normalizeText(mod.text)];
    if (polarityAlt) {
      const type =
        [requestedType, ...preferred].find((candidate) => polarityAlt.ids[candidate]) ||
        Object.keys(polarityAlt.ids)[0];
      const id = type ? polarityAlt.ids[type] : null;
      if (id) return finish({ id, text: polarityAlt.text, type, confidence: 'exact' });
    }
    const aptMatcher = loadAptMatcherWordings()[normalizeText(mod.text)];
    if (aptMatcher) {
      const type =
        [requestedType, ...preferred].find((candidate) => aptMatcher.ids[candidate]?.length) ||
        Object.keys(aptMatcher.ids).find((candidate) => aptMatcher.ids[candidate]?.length);
      const id = type ? aptMatcher.ids[type][0] : null;
      if (id) return finish({ id, text: mod.text, type, confidence: 'exact' });
    }
  }
  if (options.game === 'poe2' && !options.itemClass) {
    // Only as a context-free fallback after exact/worded resolution failed.
    // With an item class, selecting a class-qualified twin (for example Flask
    // vs Charm Duration) is the caller's decision, not a wording alias.
    const alt = loadEe2Poe2FallbackWordings()[normalizeText(mod.text)];
    if (alt) {
      const type = alt.ids[requestedType] ? requestedType : null;
      const id = type ? alt.ids[type] : null;
      if (id) {
        const worded = wordedValueStat(mod.text);
        if (worded?.value !== undefined && (!Array.isArray(mod.values) || !mod.values.length)) {
          mod.values = [worded.value];
        }
        return { id, text: alt.text, type, confidence: 'exact' };
      }
    }
  }
  if (strictFamily) return null;

  // A multi-line span is only allowed to resolve through the official index
  // (and the exact wording cases above). Letting the offline aliases or the
  // fuzzy pass assemble a joined stat would invent a match GGG does not list.
  if (options.exactOnly) return null;

  // Offline alias pass: PoB mod text -> trade stat id, built from tradeHashes
  // and the cached trade stat table. This catches worded/legacy variants without
  // any additional GGG request.
  // Offline aliases are generated for PoE1's Path of Building data. Never let
  // them resolve a PoE2 modifier.
  if (options.game !== 'poe2') {
    const aliases = loadAliases();
    for (const key of signVariants(mod.text)) {
      for (const type of preferred) {
        const alias = aliases[`${key}|${type}`];
        if (alias) return { ...alias, confidence: 'local' };
      }
    }
  }

  // Fuzzy matching needs a number to anchor on, otherwise flavour text and
  // descriptions can drift onto unrelated stats. Exact matches above are enough
  // for numberless mods like "Cannot be Frozen".
  if (!/\d/.test(mod.text)) return null;

  // Fuzzy pass: same type family only, best token overlap wins.
  const tokens = tokenSet(mod.text);

  // OCR-only, base-restricted pass. The pool contains only spawnable templates
  // for this item's base, and a clear winner is required.
  if (options.ocr && options.fuzzyPool instanceof Set && options.fuzzyPool.size) {
    let bestPool = null;
    let bestPoolScore = 0;
    let secondPoolScore = 0;
    for (const key of options.fuzzyPool) {
      const entries = index.get(key);
      if (!entries) continue;
      const score = ocrSimilarity(mod.text, key);
      if (score < 0.74) continue;
      for (const entry of entries) {
        if (!preferred.includes(entry.type)) continue;
        if (score > bestPoolScore) {
          secondPoolScore = bestPoolScore;
          bestPoolScore = score;
          bestPool = entry;
        } else if (score > secondPoolScore) {
          secondPoolScore = score;
        }
      }
    }
    if (bestPool && bestPoolScore >= 0.74 && bestPoolScore - secondPoolScore >= 0.06) {
      return finish({ ...bestPool, confidence: 'ocr-fuzzy' });
    }
    return null;
  }

  let best = null;
  let bestScore = 0;
  const allowed = new Set(preferred);

  for (const [text, entries] of index) {
    for (const entry of entries) {
      if (!allowed.has(entry.type)) continue;
      const score = jaccard(tokens, tokenSet(text));
      if (score > bestScore) {
        bestScore = score;
        best = entry;
      }
    }
  }

  if (best && bestScore >= 0.78) return finish({ ...best, confidence: 'fuzzy' });
  return null;
}

module.exports = {
  loadStats,
  resolveMod,
  wordedValueStat,
  normalizeText,
  normalizeLiteralText,
  literalKeyVariants,
  buildIndex,
  contextualStatHash,
  CACHE_FILE,
  MAX_AGE_MS
};
