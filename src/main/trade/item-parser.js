'use strict';

/**
 * Clipboard item parser (Path of Exile 1 text format).
 *
 * Two flavours of clipboard text exist depending on whether "Advanced Mod
 * Descriptions" is enabled:
 *
 *   +49(43-50) to Strength
 *   { Prefix Modifier "of the Titan" (Tier: 2) — Attribute }
 *   +49(43-50) to Strength
 *
 * The second is gold: it carries the affix's real roll range and tier, which is
 * exactly what the sliders should be bounded by. Both are parsed here.
 */

const SEPARATOR = /^-{4,}$/;
const MOD_SUFFIX = /\((implicit|crafted|enchant|fractured|scourge|veiled|delve|perfect|rune|augment|added\s+rune|sanctified|desecrated|soul\s*core)\)\s*$/i;
const RANGE = /^(.*?)\((\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\)(.*)$/;
const ADVANCED_HEADER = /^\{.*\}$/;
const { classifyModHeader } = require('./mod-headers');
const poeDb = require('../data/poe-db');

// Numberless modifiers are legitimate ("Cannot be Frozen", the Ceinture of
// Benevolence flask line). Flavour text is excluded by requiring modifier-ish
// words rather than a digit.
const NUMBERLESS_MOD =
  /\b(cannot|can not|unaffected|avoid|avoids|immune|ignores?|apply|applies|linked|non-unique|utility|you use|reach|always|never|grants?|allocates?|counts as|treated as|instead|no |all |enemies|enemy|monsters?|skills?|attacks?|spells?|projectiles?|chained|reflects?|suppress\w*|steals?|leech\w*|penetrat\w*|block\w*|movement|aura|curse|charges?|flasks?|totems?|minions?|trigger|maximum|minimum|resistances?)\b/i;

const METADATA = [
  /^Item Class:/i,
  /^Rarity:/i,
  /^Quality:/i,
  /^Armour:/i,
  /^Evasion Rating:/i,
  /^Energy Shield:/i,
  /^Ward:/i,
  /^Requirements:/i,
  /^Level:/i,
  /^Str:/i,
  /^Dex:/i,
  /^Int:/i,
  /^Sockets:/i,
  /^Item Level:/i,
  /^Note:/i,
  /^Stack Size:/i,
  /^Map Tier:/i,
  /^Area Level:/i,
  /^Experience:/i,
  /^Next Level:/i,
  /^Corrupted$/i,
  /^Mirrored$/i,
  /^Split$/i,
  /^Unidentified$/i,
  /^Identified$/i,
  /^Synthesised Item$/i,
  /^Unmodifiable$/i,
  /^Has \d+ /i,
  /^Take this to /i
];

function isMetadata(line) {
  return METADATA.some((pattern) => pattern.test(line));
}

function extractValues(text) {
  const values = [];
  const regex = /-?\d+(?:\.\d+)?/g;
  let match;
  while ((match = regex.exec(text)) !== null) values.push(Number(match[0]));
  return values;
}

function parseSockets(line) {
  const body = line.replace(/^Sockets:\s*/i, '').trim();
  if (!body) return [];
  return body.split(/\s+/).filter(Boolean);
}

/**
 * True when the clipboard carries the game's advanced headers for every mod.
 * In that case the header itself is authoritative for implicit/explicit/support
 * and the unique's trade layout does not need a live GGG lookup.
 */
function hasReliableAdvancedMods(item) {
  return Boolean(
    item &&
      item.advanced === true &&
      Array.isArray(item.mods) &&
      item.mods.length > 0 &&
      item.mods.every((mod) => mod && mod.type && mod.type !== 'unknown')
  );
}

/** Socket groups are space-separated; links use '-' inside a group. */
function parseSocketGroups(line) {
  return parseSockets(line).map((group) => group.split('-').filter(Boolean));
}

/** "{ Fractured Prefix Modifier "of the Titan" (Tier: 2) — Attribute }" */
function parseAdvancedHeader(line) {
  const tier = /\(Tier:\s*(\d+)\)/i.exec(line);
  const affix = /Modifier\s+"([^"]+)"/i.exec(line);
  const affixType = /\bprefix modifier\b/i.test(line)
    ? 'prefix'
    : /\bsuffix modifier\b/i.test(line)
      ? 'suffix'
      : null;

  let type = 'explicit';
  let label = 'explicit';
  const classified = classifyModHeader(line);
  if (classified.type !== 'unknown') {
    type = classified.type;
    label = classified.label;
  } else if (/searing exarch|eater of worlds/i.test(line)) {
    // Eldritch implicits are implicit stats on the trade site, but the item card
    // should say which influence they came from.
    type = 'implicit';
    label = 'eldritch';
  } else if (/\bimplicit\b/i.test(line)) {
    type = 'implicit';
    label = 'implicit';
  } else if (/\bfractured\b/i.test(line)) {
    type = 'fractured';
    label = 'fractured';
  } else if (/master crafted|crafted/i.test(line)) {
    type = 'crafted';
    label = 'crafted';
  } else if (/\benchant\b/i.test(line)) {
    type = 'enchant';
    label = 'enchant';
  } else if (/\bscourge\b/i.test(line)) {
    type = 'scourge';
    label = 'scourge';
  } else if (/\bveiled\b/i.test(line)) {
    type = 'veiled';
    label = 'veiled';
  } else if (/\bdelve\b/i.test(line)) {
    type = 'delve';
    label = 'delve';
  } else if (ADVANCED_HEADER.test(line)) {
    // A new client header we have never seen. Keep it visible, but never turn
    // it into an explicit trade filter until its type is known.
    type = 'unknown';
    label = 'unknown';
  }

  return {
    tier: tier ? Number(tier[1]) : null,
    affix: affix ? affix[1] : null,
    affixType,
    type,
    label
  };
}

/**
 * "+49(43-50) to Strength" → clean text "+49 to Strength", bounds {43,50}
 */
/**
 * "+49(43-50) to Strength" → clean text "+49 to Strength", bounds {43,50}
 * "Adds 6(5-6) to 9(9-10) Physical Damage" → "Adds 6 to 9 Physical Damage",
 * bounds {5,10}. Every rolled range is stripped, not just the first.
 */
function splitRange(text) {
  const bands = [];
  const clean = String(text)
    // Signed ranges exist: "applies an extra -5(-6--4)% to Fire Resistance".
    .replace(/\(\s*(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)\s*\)/g, (_match, low, high) => {
      const min = Number(low);
      const max = Number(high);
      if (Number.isFinite(min) && Number.isFinite(max)) {
        bands.push({ min: Math.min(min, max), max: Math.max(min, max) });
      }
      return '';
    })
    // A single parenthesised number is an annotation, not a range:
    // "+1(50)% Surpassing chance…" prints the roll followed by the threshold.
    .replace(/\(\s*\d+(?:\.\d+)?\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!bands.length) return { text: clean, bounds: null, bands: [] };
  return {
    text: clean,
    bounds: {
      min: bands.reduce((sum, band) => Math.min(sum, band.min), Number.POSITIVE_INFINITY),
      max: bands.reduce((sum, band) => Math.max(sum, band.max), Number.NEGATIVE_INFINITY)
    },
    bands
  };
}

/**
 * Trade filters for "Adds X to Y" use the average damage, so its range is the
 * average of the per-endpoint bands. A single band on the high endpoint (the
 * common "Adds 1 to 230(210-250)" print) must not become a minimum of 210.
 */
function effectiveStatBounds(bands, values, text) {
  if (!Array.isArray(bands) || !bands.length) return null;
  if (values.length === 1) return bands[0];
  if (values.length === 2 && bands.length >= 2) {
    // EE2 averages the two endpoint rolls (and each endpoint's bounds)
    // regardless of the printed wording; "Adds" is not the only two-roll
    // template ("Allies in your Presence deal # to # …", "Trigger Level # …").
    return {
      min: (bands[0].min + bands[1].min) / 2,
      max: (bands[0].max + bands[1].max) / 2
    };
  }
  if (values.length === 2 && /^Adds\b/i.test(text)) {
    if (bands.length >= 2) {
      return {
        min: (bands[0].min + bands[1].min) / 2,
        max: (bands[0].max + bands[1].max) / 2
      };
    }
    return {
      min: (values[0] + bands[0].min) / 2,
      max: (values[0] + bands[0].max) / 2
    };
  }
  return {
    min: bands.reduce((sum, band) => Math.min(sum, band.min), Number.POSITIVE_INFINITY),
    max: bands.reduce((sum, band) => Math.max(sum, band.max), Number.NEGATIVE_INFINITY)
  };
}

/**
 * @param {string} raw clipboard text
 * @returns {{ok: boolean, reason?: string, item?: object}}
 */
function normalizeNamePunctuation(value) {
  return String(value || '')
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .trim();
}

function parseItem(raw, { game = 'poe1' } = {}) {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, reason: 'empty' };

  const lines = raw.split(/\r?\n/).map((line) => line.trimEnd());
  const firstLine = lines.find((line) => line.trim().length > 0) || '';

  if (!/^Item Class:/i.test(firstLine) && !/^Rarity:/i.test(firstLine.trim())) {
    return { ok: false, reason: 'not-an-item' };
  }

  const item = {
    raw,
    itemClass: '',
    rarity: 'normal',
    name: '',
    baseType: '',
    typeLine: '',
    itemLevel: null,
    quality: null,
  corrupted: false,
  mirrored: false,
  sanctified: false,
    sockets: [],
    socketGroups: [],
    links: 0,
    mods: [],
    influences: [],
    flags: [],
    grantedSkills: [],
    veiledMods: [],
    blueprint: null,
    defences: null,
    weapon: null
  };

  const sections = [];
  let current = [];
  for (const line of lines) {
    if (SEPARATOR.test(line.trim())) {
      sections.push(current);
      current = [];
    } else {
      current.push(line);
    }
  }
  sections.push(current);

  const header = sections[0] || [];
  const nameLines = [];
  let unusableWarning = false;

  for (const line of header) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^Item Class:/i.test(trimmed)) item.itemClass = trimmed.replace(/^Item Class:\s*/i, '').trim();
    else if (/^Rarity:/i.test(trimmed)) item.rarity = trimmed.replace(/^Rarity:\s*/i, '').trim().toLowerCase();
    else if (/^You cannot use this item\b/i.test(trimmed)) unusableWarning = true;
    else nameLines.push(trimmed);
  }

  // A requirement failure inserts this warning into the header's separator
  // section, before the actual name/base lines in the following section.
  // Promote those two lines so the warning can never become the unique name.
  if (unusableWarning && nameLines.length === 0) {
    const following = sections[1] || [];
    let promoted = 0;
    for (let index = 0; index < following.length && promoted < 2; index++) {
      if (!following[index].trim()) continue;
      nameLines.push(following[index].trim());
      following[index] = '';
      promoted++;
    }
  }

  if (item.rarity === 'rare' || item.rarity === 'unique' || item.rarity === 'magic') {
    // Magic items print the affixed name and then the base type, exactly like
    // rares. Using the magic name as a trade base type is always wrong.
    item.name = normalizeNamePunctuation(nameLines[0] || '');
    item.baseType = normalizeNamePunctuation(nameLines[1] || item.name);
  } else {
    item.baseType = normalizeNamePunctuation(nameLines[0] || '');
  }

  // Variant prefixes are not part of the unique's trade name: "Foulborn Great
  // Old One's Ward" is listed on the trade site as "Great Old One's Ward" with a
  // variant flag. Searching the prefixed name returns nothing.
  if (item.rarity === 'unique' && item.name) {
    const variant = /^(Foulborn|Vestigial)\s+(.+)$/i.exec(item.name);
    if (variant) {
      item.variant = variant[1].toLowerCase();
      item.name = variant[2];
    }
  }

  // Viscera print a slot line ("Upper Limb") instead of a base type, and their trade
  // type drops the tier word: "Lesser Pocked Arm" is listed as "Pocked Arm".
  if (/^viscera$/i.test(item.itemClass || '')) {
    const slot = sections
      .flat()
      .map((line) => line.trim())
      .find((line) => /^(Head|Upper Limb|Lower Limb|Body|Torso|Arm|Leg)$/i.test(line));
    if (slot) {
      const key = /head/i.test(slot)
        ? 'head'
        : /upper limb|arm/i.test(slot)
          ? 'arm'
          : /lower limb|leg/i.test(slot)
            ? 'leg'
            : 'body';
      item.visceraSlot = key;
      item.visceraSlotLabel = slot;
    }
    const tiered = /^(?:Lesser|Greater|Grand|Superior|Exceptional)\s+(.+)$/i.exec(item.baseType || '');
    item.tradeBase = tiered ? tiered[1] : item.baseType;
  }

  item.typeLine = item.baseType || item.name;

  // Gems: the gem's own level is in the property block (section 2), before the
  // "Requirements:" block which may also print a bare "Level: N". Equipment has
  // no property block; section 2 is Requirements, so only gems may read this.
  const classlessGem = item.rarity === 'gem' && !item.itemClass;
  // PoE2's classless "Rarity: Gem" clipboard form is used for Meta Skill Gems
  // (Mirage Archer etc). Give them the trade class so pricing selects
  // gem.metagem and keeps the property-derived gem level.
  if (classlessGem) item.itemClass = 'Meta Skill Gems';
  const isGem = /\bgems?\b/i.test(String(item.itemClass || '')) || item.rarity === 'gem';
  const properties = sections[1] || [];
  if (isGem) {
    let parsedLevel = null;
    let levelFromGem = null;
    let levelBonus = 0;
    for (const line of properties) {
      const trimmed = line.trim();
      // PoE2 prints extra annotations here: "Level: 21 (augmented)".
      const level = /^Level:\s*(\d+)(?:\s*\(([^)]*)\))?/i.exec(trimmed);
      if (level) {
        parsedLevel = Number(level[1]);
        if (/max/i.test(level[2] || '')) item.gemLevelMax = true;
      }
    }
    // A corrupted gem can gain +1 level from corruption. The game's Level
    // property includes it, and the breakdown is printed immediately below:
    //   20 Levels from Gem (Max)
    //   +1 Level from Corruption (augmented)
    // Sum the breakdown when present so the price check asks GGG for the
    // actual total level (for example gem_level 21), not just the base 20.
    for (const match of raw.matchAll(/^(\d+)\s+Levels?\s+from\s+Gem(?:\s*\(([^)]*)\))?/gim)) {
      levelFromGem = Number(match[1]);
      item.gemLevelFromGem = levelFromGem;
      if (/max/i.test(match[2] || '')) item.gemLevelMax = true;
    }
    for (const match of raw.matchAll(/^([+-]\d+)\s+Levels?\s+from\s+(.+)$/gim)) {
      if (/^gem\b/i.test(match[2].trim())) continue;
      levelBonus += Number(match[1]);
      if (/corruption/i.test(match[2])) {
        item.gemCorruptionLevelBonus = Number(match[1]);
      }
    }
    if (levelFromGem !== null) {
      item.gemLevel = levelFromGem + levelBonus;
    } else if (parsedLevel !== null) {
      item.gemLevel = parsedLevel;
      // If there is no base-gem breakdown but a separate positive bonus is
      // printed and the Level line was not annotated as already augmented,
      // include it as well.
      if (levelBonus && !/^Level:\s*\d+\s*\(augmented\)/im.test(raw)) {
        item.gemLevel += levelBonus;
      }
    }
  }
  if (/^Transfigured$/im.test(raw)) item.gemTransfigured = true;
  if (/^Vaal$/im.test(raw) || /^Vaal\s+/i.test(item.name || '') || /^Vaal\s+/i.test(item.baseType || '')) {
    item.gemVaal = true;
  }
  const supportLines = [...raw.matchAll(/^Supported by Level (\d+) (.+)$/gim)];
  if (supportLines.length) {
    item.gemImbued = true;
    item.gemSupports = supportLines.map((match) => ({
      level: Number(match[1]),
      name: match[2].trim()
    }));
    item.gemSupport = item.gemSupports[0];
  }
  const gemMaxLevel = /^Gem Max Level:\s*(\d+)/im.exec(raw);
  if (gemMaxLevel) item.gemMaxLevel = Number(gemMaxLevel[1]);
  const experience = /^(?:Gem\s+)?Experience:\s*(\d+(?:\.\d+)?)\s*%/im.exec(raw);  if (experience) item.gemExperience = Number(experience[1]);

  // Item property block: defences for armour and the damage line for weapons.
  // These are not mods, so the trade stat resolver never sees them.
  const integer = (text) => Number(String(text).replace(/,/g, ''));
  const damagePairs = (text) => {
    const pairs = [];
    for (const match of String(text).matchAll(/(\d[\d,]*(?:\.\d+)?)\s*-\s*(\d[\d,]*(?:\.\d+)?)/g)) {
      const min = Number(match[1].replace(/,/g, ''));
      const max = Number(match[2].replace(/,/g, ''));
      if (Number.isFinite(min) && Number.isFinite(max)) pairs.push([min, max]);
    }
    return pairs;
  };
  const defences = {};
  const weapon = { physical: [], elemental: [], chaos: [], aps: null, crit: null };

  for (const line of properties) {
    const trimmed = line.trim();
    let match = /^Armour:\s*([\d,]+)/i.exec(trimmed);
    if (match) defences.armour = integer(match[1]);
    match = /^Evasion Rating:\s*([\d,]+)/i.exec(trimmed);
    if (match) defences.evasion = integer(match[1]);
    match = /^Energy Shield:\s*([\d,]+)/i.exec(trimmed);
    if (match) defences.energyShield = integer(match[1]);
    match = /^Ward:\s*([\d,]+)/i.exec(trimmed);
    if (match) defences.ward = integer(match[1]);
    match = /^Runic Ward:\s*([\d,]+)/i.exec(trimmed);
    if (match) defences.ward = integer(match[1]);
    match = /^(?:Chance to Block|Block(?: chance)?):\s*(\d+(?:\.\d+)?)/i.exec(trimmed);
    if (match) defences.block = Number(match[1]);
    match = /^Spirit:\s*([\d,]+)/i.exec(trimmed);
    if (match) defences.spirit = integer(match[1]);
    match = /^Physical Damage:\s*(.+)$/i.exec(trimmed);
    if (match) weapon.physical.push(...damagePairs(match[1]));
    // PoE2 prints either one combined "Elemental Damage" line or separate
    // Fire/Cold/Lightning lines depending on the copy mode.
    match = /^(?:Elemental|Fire|Cold|Lightning) Damage:\s*(.+)$/i.exec(trimmed);
    if (match) weapon.elemental.push(...damagePairs(match[1]));
    match = /^Chaos Damage:\s*(.+)$/i.exec(trimmed);
    if (match) weapon.chaos.push(...damagePairs(match[1]));
    match = /^Attacks per Second:\s*(\d+(?:\.\d+)?)/i.exec(trimmed);
    if (match) weapon.aps = Number(match[1]);
    match = /^Reload Time:\s*(\d+(?:\.\d+)?)/i.exec(trimmed);
    if (match) weapon.reload = Number(match[1]);
    match = /^Critical (?:Strike|Hit) Chance:\s*(\d+(?:\.\d+)?)%/i.exec(trimmed);
    if (match) weapon.crit = Number(match[1]);
  }

  if (Object.keys(defences).length) item.defences = defences;
  if (weapon.physical.length || weapon.elemental.length || weapon.chaos.length || Number.isFinite(weapon.reload)) {
    const buildWeapon = (physicalPairs) => {
      const pairSum = (pairs) =>
        pairs.reduce((sum, [min, max]) => sum + (min + max) / 2, 0);
      const physicalDpsValue = pairSum(physicalPairs);
      const elemental = pairSum(weapon.elemental);
      const chaos = pairSum(weapon.chaos);
      const aps = weapon.aps;
      if (!Number.isFinite(aps) || aps <= 0) return null;
      const round = (value) => Math.round(value * 100) / 100;
      return {
        physical: physicalPairs,
        elemental: weapon.elemental,
        chaos: weapon.chaos,
        aps,
        crit: weapon.crit,
        reload: weapon.reload,
        dps: round((physicalDpsValue + elemental) * aps),
        pdps: round(physicalDpsValue * aps),
        edps: round(elemental * aps),
        cdps: round(chaos * aps)
      };
    };
    item.weapon = buildWeapon(weapon.physical);
  }

  for (const line of lines) {
    const trimmed = line.trim();
    const influence = /^(Shaper|Elder|Crusader|Hunter|Redeemer|Warlord|Searing Exarch|Eater of Worlds) Item$/i.exec(trimmed);
    if (influence) {
      const name = influence[1].toLowerCase().replace(/\s+/g, '_');
      if (!item.influences.includes(name)) item.influences.push(name);
      continue;
    }
    if (/^Item Level:/i.test(trimmed)) item.itemLevel = Number(trimmed.replace(/^Item Level:\s*/i, '')) || null;
    // Maps print their tier inside the type line: "Ceremonial Map (Tier 11)".
    const mapTier = /\(Tier (\d+)\)/i.exec(trimmed);
    if (mapTier && /map|waystone/i.test(item.itemClass || '')) item.mapTier = Number(mapTier[1]);
    const waystoneTier = /^Waystone Tier:\s*(\d+)/i.exec(trimmed);
    if (waystoneTier) item.mapTier = Number(waystoneTier[1]);
    const areaLevel = /^Area Level:\s*(\d+)/i.exec(trimmed);
    if (areaLevel) item.areaLevel = Number(areaLevel[1]);
    const revives = /^Revives:\s*(\d+)/i.exec(trimmed);
    if (revives) item.mapRevives = Number(revives[1]);
    const stack = /^Stack Size:\s*(\d+)\s*\/\s*(\d+)$/i.exec(trimmed);
    if (stack) {
      item.stackSize = Number(stack[1]);
      item.stackMax = Number(stack[2]);
    }
    if (/^Mercenary Level:/i.test(trimmed)) {
      item.mercenaryLevel = Number(trimmed.replace(/^Mercenary Level:\s*/i, '')) || null;
    }
    if (/^Build:/i.test(trimmed)) item.mercenaryBuild = trimmed.replace(/^Build:\s*/i, '').trim();
    if (!item.blueprint && /blueprint/i.test(item.itemClass || '')) {
      item.blueprint = { jobs: {} };
    }
    if (/^Blueprints?$/i.test(trimmed)) {
      item.blueprint = item.blueprint || { jobs: {} };
    }
    const reveal = /^(Wings Revealed|Escape Routes Revealed|Reward Rooms Revealed):\s*(\d+)\s*\/\s*(\d+)/i.exec(
      trimmed
    );
    if (reveal) {
      item.blueprint = item.blueprint || { jobs: {} };
      const key = {
        'wings revealed': 'wings',
        'escape routes revealed': 'escapeRoutes',
        'reward rooms revealed': 'rewardRooms'
      }[reveal[1].toLowerCase()];
      if (key) item.blueprint[key] = { revealed: Number(reveal[2]), max: Number(reveal[3]) };
    }
    const job = /^Requires\s+(Lockpicking|Brute Force|Perception|Demolition|Counter-Thaumaturgy|Trap Disarmament|Agility|Deception|Engineering)(?:\s*\(Level\s*(\d+))?/i.exec(
      trimmed
    );
    if (job) {
      item.blueprint = item.blueprint || { jobs: {} };
      const key = job[1].toLowerCase().replace(/[^a-z]+/g, '_');
      item.blueprint.jobs[key] = Number(job[2]) || 0;
    }
    if (/^Quality:/i.test(trimmed)) {
      const match = trimmed.match(/([+-]?\d+)%/);
      if (match) item.quality = Number(match[1]);
    }
    if (/^Sockets:/i.test(trimmed)) {
      const groups = parseSocketGroups(trimmed);
      item.socketGroups = groups;
      item.sockets = groups.flat();
      item.links = groups.reduce((max, group) => Math.max(max, group.length), 0);
    }
    const granted = /^Grants Skill:\s*(?:Level\s+(\d+)\s+)?(.+)$/i.exec(trimmed);
    if (granted) {
      const skill = {
        name: granted[2].trim(),
        level: granted[1] ? Number(granted[1]) : null
      };
      if (!item.grantedSkills.some((entry) => entry.name === skill.name && entry.level === skill.level)) {
        item.grantedSkills.push(skill);
      }
    }
    if (/^Corrupted$/i.test(trimmed)) item.corrupted = true;
    if (/^Twice Corrupted$/i.test(trimmed)) {
      item.corrupted = true;
      item.twiceCorrupted = true;
    }
  if (/^Mirrored$/i.test(trimmed)) item.mirrored = true;
  if (/^Sanctified$/i.test(trimmed)) item.sanctified = true;
    const hiveblood = /^Requires\s+(\d+)\s*(?:\(unmet\)\s*)?Hiveblood/i.exec(trimmed);
    if (hiveblood) item.hiveblood = Number(hiveblood[1]);
    const grows = /Can grow into an? (.+?) item on the Genesis Tree/i.exec(trimmed);
    if (grows) item.growsInto = grows[1];
    const mapProp = /^(Item Quantity|Item Rarity|Monster Pack Size|Atlas Drops|Waystone Drop Chance|Monster Effectiveness|Monster Rarity):\s*([+-]?\d+(?:\.\d+)?)%/i.exec(
      trimmed
    );
    if (mapProp) {
      item.mapBonus = item.mapBonus || {};
      const key = {
        'item quantity': 'map_iiq',
        'item rarity': 'map_iir',
        'monster pack size': 'map_packsize',
        'atlas drops': 'map_bonus',
        'waystone drop chance': 'map_bonus',
        'monster effectiveness': 'map_magic_monsters',
        'monster rarity': 'map_rare_monsters'
      }[mapProp[1].toLowerCase()];
      if (key) item.mapBonus[key] = Number(mapProp[2]);
    }
    const mapArea = /^Map Area:\s*(.+)$/i.exec(trimmed);
    if (mapArea) item.mapArea = mapArea[1].trim();
    const reward = /^Reward:\s*(.+)$/i.exec(trimmed);
    if (reward) item.reward = reward[1].trim();
    if (/^(Split|Unidentified|Unidentified \(Tier \d+\)|Synthesised Item|Unmodifiable)$/i.test(trimmed)) item.flags.push(trimmed);
    if (/^Unidentified$/i.test(trimmed)) item.unidentified = true;
    const unidentifiedTier = /^Unidentified\s*\(Tier\s+(\d+)\)$/i.exec(trimmed);
    if (unidentifiedTier) {
      item.unidentified = true;
      item.unidentifiedTier = Number(unidentifiedTier[1]);
    }
    if (/^Fractured Item$/i.test(trimmed)) item.fractured = true;
  }

  const levelIndex = sections.findIndex((section) => section.some((line) => /^Item Level:/i.test(line.trim())));
  let modStart = levelIndex >= 0 ? levelIndex + 1 : sections.length - 1;
  if (levelIndex < 0) {
    // OCR/manual snippets can omit "Item Level:". When advanced mod headers are
    // present, start at the first header block instead of the last section so
    // unique modifiers are not silently dropped (and replaced by a cached
    // layout's variant).
    const advancedStart = sections.findIndex(
      (section, index) => index > 0 && section.some((line) => ADVANCED_HEADER.test(line.trim()))
    );
    if (advancedStart >= 0) modStart = advancedStart;
  }

  // If advanced descriptions are present, every mod has a label above it. Then
  // only labelled lines are mods — flavour text, flask descriptions and the
  // parenthetical explanations are ignored instead of being searched for.
  const advanced = sections
    .slice(modStart)
    .some((section) => section.some((line) => ADVANCED_HEADER.test(line.trim())));

  // Without advanced headers PoE still prints the base implicit as the very first
  // mod line. Everything after it is the unique's or the rare's own modifier —
  // marking the whole first block implicit (as an earlier version did) turned
  // unique mods into implicit stats the trade site does not have.
  //
  // Some bases print more than one implicit line (Breach rings, special rings,
  // amulets). Use the base database's implicit count instead of assuming one.
  const baseInfo = game === 'poe1' ? poeDb.baseInfo(item.baseType) : null;
  const baseImplicitKnown = Boolean(baseInfo);
  const baseImplicitCount = baseInfo && baseInfo.implicit
    ? String(baseInfo.implicit).split(/\r?\n/).filter((line) => line.trim()).length
    : 0;
  let implicitLeft = baseImplicitCount;
  let firstModLine = !advanced;
  let affixGroup = 0;
  let pendingCondition = null;
  let inParenthetical = false;

  for (let index = modStart; index < sections.length; index += 1) {
    let currentHeader = null;
    let veiledBlock = false;
    for (const line of sections[index]) {
      const trimmed = line.trim();
      if (!trimmed || isMetadata(trimmed)) continue;
      // Classless Meta Skill Gems have descriptive paragraphs that are not
      // modifiers. Their level/quality come from properties, not stat rows.
      if (classlessGem) continue;
      if (/^(Shaper|Elder|Crusader|Hunter|Redeemer|Warlord|Searing Exarch|Eater of Worlds) Item$/i.test(trimmed)) continue;
      if (/^(Place into|Right click|Can be exchanged|This item|Grand Spectrum)/i.test(trimmed)) continue;
      const socketedSupport = /^Socketed Gems are Supported by Level \d+/i.test(trimmed);
      // Annotated lines can sit before the first advanced header (a socketed
      // rune or instilled enchant, e.g. "48% increased Physical Damage (rune)").
      // Do not discard any source-tagged line merely because it lacks a header.
      const socketedRune = MOD_SUFFIX.test(trimmed);
      const grantedSkill = /^Grants Skill:/i.test(trimmed);

      if (ADVANCED_HEADER.test(trimmed)) {
        currentHeader = { ...parseAdvancedHeader(trimmed), group: affixGroup++ };
        veiledBlock = currentHeader.type === 'veiled';
        pendingCondition = null;
        inParenthetical = false;
        continue;
      }

      if (inParenthetical) {
        if (/\)\s*$/.test(trimmed)) inParenthetical = false;
        continue;
      }
      if (/^\(/.test(trimmed)) {
        inParenthetical = !/\)\s*$/.test(trimmed);
        continue;
      }

      // Veiled affixes are printed as one or more "Desecrated Prefix/Suffix"
      // placeholders under a "Veiled" header. They are not stat text and must
      // not be matched as Desecrated modifiers; preserve their count and let
      // the query use the trade site's veiled/unrevealed filter instead.
      const veiledMarker = /^(?:(?:Desecrated|Unrevealed|Veiled)\s+(Prefix|Suffix)(?:\s+Modifier)?|(Prefix|Suffix)\s+Modifier)$/i.exec(trimmed);
      if (veiledMarker) {
        const side = String(veiledMarker[1] || veiledMarker[2]).toLowerCase();
        item.mods.push({
          text: trimmed,
          display: trimmed,
          condition: null,
          type: 'veiled',
          annotated: false,
          values: [],
          bounds: null,
          unscalable: true,
          tier: currentHeader ? currentHeader.tier : null,
          affix: currentHeader ? currentHeader.affix : 'Veiled',
          affixType: currentHeader ? currentHeader.affixType : side,
          affixId: currentHeader && currentHeader.group !== undefined ? currentHeader.group : null,
          label: 'veiled',
          veiled: true
        });
        item.veiledMods.push(side);
        veiledBlock = true;
        if (currentHeader) {
          currentHeader.type = 'veiled';
          currentHeader.label = 'veiled';
        }
        continue;
      }
      if (veiledBlock) continue;

      // Conditional unique modifiers print a condition line followed by the
      // actual stat (Pure Talent). The condition is context, not a filter.
      if (/^While your Passive Skill Tree connects to .+ starting location, you gain:$/i.test(trimmed)) {
        pendingCondition = trimmed;
        continue;
      }

      // Socketed support lines are printed without an advanced header even in
      // advanced item text. Keep them; they are real trade stats.
      if (advanced && !currentHeader && !socketedSupport && !socketedRune && !grantedSkill) continue;
      if (/^["']/.test(trimmed)) continue;

      // Without advanced descriptions there is no reliable way to tell a mod
      // from a description line ("Right click to drink…", flavour text). Mods
      // carry a number/leading sign, match a known numberless-mod pattern, or
      // (for PoE1) exist in the local modifier database — which is how
      // numberless corruption outcomes such as "Glancing Blows" survive even
      // when they sit alone in their own implicit block.
      if (!advanced && !/\d/.test(trimmed) && !/^[+-]/.test(trimmed)) {
        // If a section contains at least one clear modifier line, every other
        // line in that same mod block is part of the clipboard's stat block.
        // Numberless lines (conditional rules, keyword lines, unique effects)
        // must be carried through for resolution/visible-unmatched rather than
        // silently discarded by the numeric heuristic.
        const sectionHasModSignal = item.rarity === 'unique' && sections[index].some((candidate) => {
          const lineText = candidate.trim();
          return /\d/.test(lineText) || /^[+-]/.test(lineText) || NUMBERLESS_MOD.test(lineText);
        });
        const knownPoe1Mod = game === 'poe1' && poeDb.classifyText(trimmed).length > 0;
        const corruptedImplicitBlock = Boolean(item.corrupted) && index === modStart;
        // Logbook areas can print numberless identity lines such as
        // "Area contains an additional Underground Area"; keep those so the
        // trade presence filter can be built.
        const logbookNumberless =
          game === 'poe1' && /^Area contains an additional .+/i.test(trimmed);
        // PoE2 unique metadata/effect lines are printed inside the modifier
        // block without numbers (Timeless jewels: Historic, Conquest,
        // instability; desecration info). They are part of the clipboard
        // information and must be retained for explicit matched/unmatched
        // reporting instead of silently disappearing.
        const uniqueInfoLine = /^(?:Passives in radius are Conquered by\b|Desecration makes this item unstable$|Historic$|Can be Desecrated \d+ Times\.?$|Item becomes Unstable when Desecrated$|Grants (?:Lesser|Moderate|Greater) .+ Affinity$)/i.test(trimmed);
        if (
          !NUMBERLESS_MOD.test(trimmed) &&
          !knownPoe1Mod &&
          !corruptedImplicitBlock &&
          !logbookNumberless &&
          !uniqueInfoLine &&
          !sectionHasModSignal
        ) {
          continue;
        }
      }

      const suffixMatch = trimmed.match(MOD_SUFFIX);
      const withoutSuffix = suffixMatch ? trimmed.replace(MOD_SUFFIX, '').trim() : trimmed;
      if (!withoutSuffix) continue;

      // "Unscalable Value" means the number is not modified by scaling effects,
      // not that the printed roll is unfilterable. Numberless effects such as
      // "Raven-Touched — Unscalable Value" stay presence-only, but a real roll
      // with a printed range like 70(60-80)% keeps its value and bounds just
      // like any other numeric modifier.
      // Socketed supports also print that suffix but do have a real level filter.
      const hasUnscalableSuffix = /—\s*Unscalable Value\s*$/i.test(withoutSuffix);
      const unscalable =
        (!socketedSupport && hasUnscalableSuffix) ||
        /random Passive Skills|when Anointed/i.test(withoutSuffix);
      const cleanedBase =
        hasUnscalableSuffix || socketedSupport
          ? withoutSuffix.replace(/—\s*Unscalable Value\s*$/i, '').trim()
          : withoutSuffix;
      const cleaned = cleanedBase.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();

      const { text, bands } = splitRange(cleaned);
      const numericUnscalable = hasUnscalableSuffix && bands.length > 0;
      const values = unscalable && !numericUnscalable ? [] : extractValues(text);
      let bounds = unscalable && !numericUnscalable ? null : effectiveStatBounds(bands, values, text);
      if (!bounds && !unscalable && item.rarity === 'unique') {
        // Old unique advanced lines use "(100)" for a fixed parenthesized
        // range value (e.g. "+119(100) to Spirit"). EE2 expands that source
        // bound to the higher printed roll.
        const fixedBand = /\(\s*(-?\d+(?:\.\d+)?)\s*\)/.exec(cleaned);
        if (fixedBand) {
          const value = Number(fixedBand[1]);
          if (Number.isFinite(value)) bounds = { min: value, max: value };
        }
      }
      // A twice-corrupted item prints both corruption outcomes in the first mod
      // block. They are both implicit, not one implicit followed by an explicit.
      const implicitSection = !advanced && index === modStart;
      // Breach rings print two base implicits; the second one is the
      // "Cannot roll Modifiers of Non-… Damage Types" line. Without advanced
      // headers it would otherwise be taken for an explicit modifier.
      const specialImplicit = /^Cannot roll Modifiers of Non-.+Damage Types$/i.test(text);
      const useBaseImplicit = !advanced && index === modStart && baseImplicitKnown;
      const sectionType =
        (item.twiceCorrupted && implicitSection) ||
        (item.corrupted && implicitSection && !advanced) ||
        specialImplicit ||
        (useBaseImplicit ? implicitLeft > 0 : firstModLine && game !== 'poe2')
          ? 'implicit'
          : null;
      if (useBaseImplicit && implicitLeft > 0) implicitLeft -= 1;
      const suffixLabel = suffixMatch ? suffixMatch[1].toLowerCase().replace(/\s+/g, '') : null;
      const suffixType =
        suffixLabel === 'soulcore' || suffixLabel === 'augment' || suffixLabel === 'addedrune'
          ? 'rune'
          : suffixLabel;
      if (firstModLine) firstModLine = false;
      item.mods.push({
        text,
        display: cleaned,
        condition: pendingCondition,
        type:
          suffixType ||
          sectionType ||
          (socketedSupport
            ? 'support'
            : grantedSkill && !currentHeader
              ? 'skill'
              : currentHeader
                ? currentHeader.type
                : 'explicit'),
        annotated: Boolean(suffixMatch),
        values,
        bounds,
        unscalable,
        tier: currentHeader ? currentHeader.tier : null,
        affix: currentHeader ? currentHeader.affix : null,
        affixType: currentHeader ? currentHeader.affixType : null,
        affixId: currentHeader && currentHeader.group !== undefined ? currentHeader.group : null,
        label: currentHeader ? currentHeader.label : suffixLabel
      });
    }
  }

  // Every printed modifier line stays separate here, including wrapped
  // modifier text and hybrid affixes. The resolver's data-driven sequence
  // matcher joins only spans that match an official trade stat; the parser
  // must not guess continuations from punctuation, casing or affix headers.

  item.fractured = item.mods.some((mod) => mod.type === 'fractured');
  item.isVeiled = item.veiledMods.length > 0 || item.mods.some((mod) => mod.type === 'veiled');
  // Explicit modifiers on Relic bases use GGG's Sanctum stat family. Keep
  // implicit/crafted/fractured sources untouched; only plain explicit rolls on
  // this item class are rerouted by category, as in EE2.
  if (/^(?:Sanctified\s+)?Relics?$/i.test(String(item.itemClass || '').trim())) {
    for (const mod of item.mods) {
      if (mod.type === 'explicit') mod.type = 'sanctified';
    }
  }

  // Open affix slots matter for rares and magics. Only advanced headers name the
  // prefix/suffix, so leave this unknown when the copy has no affix metadata.
  if (item.rarity === 'rare' || item.rarity === 'magic') {
    const known = new Map();
    const hybridKeys = new Set();
    for (const mod of item.mods) {
      if (
        (mod.affixType === 'prefix' || mod.affixType === 'suffix') &&
        mod.affix &&
        /\bincreased\b.*\band\b/i.test(String(mod.text || ''))
      ) {
        hybridKeys.add(`${mod.affixType}:${mod.affix}:${mod.tier ?? ''}`);
      }
    }
    for (const mod of item.mods) {
      if ((mod.affixType !== 'prefix' && mod.affixType !== 'suffix') || mod.affixId === null) continue;
      // Advanced-format hybrid modifiers print one header per stat line, with
      // the same affix name and tier. They occupy ONE prefix/suffix slot, not
      // one slot per printed line. Group those headers by their affix identity
      // instead of counting each line's header id separately.
      const candidateKey = `${mod.affixType}:${mod.affix}:${mod.tier ?? ''}`;
      const affixKey = hybridKeys.has(candidateKey)
        ? candidateKey
        : `${mod.affixType}:${mod.affixId}`;
      known.set(affixKey, mod.affixType);
    }
    if (known.size) {
      const isJewel = /jewel/i.test(item.itemClass || '') || /cluster jewel/i.test(item.baseType || '');
      const max = item.rarity === 'magic' ? 1 : isJewel ? 2 : item.rarity === 'rare' ? 3 : 1;
      const prefixes = [...known.values()].filter((type) => type === 'prefix').length;
      const suffixes = [...known.values()].filter((type) => type === 'suffix').length;
      item.affixes = {
        prefixes,
        suffixes,
        maxPrefixes: max,
        maxSuffixes: max,
        emptyPrefixes: Math.max(0, max - prefixes),
        emptySuffixes: Math.max(0, max - suffixes)
      };
    }
  }

  // Gems, currency, cards and fragments carry their information in properties and
  // description blocks, not in mod lines — an empty mod list is normal for them.
  const emptyModsAllowed =
    item.unidentified ||
    ['unique', 'normal', 'gem', 'currency', 'divination card'].includes(item.rarity) ||
    /currency|fragment|divination|map item|gem/i.test(item.itemClass || '') ||
    /^(Large|Medium|Small) Cluster Jewel$/i.test(item.baseType || '');
  if (!item.mods.length && !emptyModsAllowed) {
    return { ok: false, reason: 'no-mods', item };
  }

  item.advanced = advanced;
  item.rawText = raw;
  return { ok: true, item };
}

function isMercenaryWarrant(item) {
  return /mercenary warrant/i.test((item && item.baseType) || '');
}

/**
 * Warrants print "Item Class: Map Fragments" but must never take the bulk-currency
 * route; keep this decision in one place so routing order cannot regress silently.
 */
function shouldPriceAsCurrency(item, game = 'poe1') {
  if (isMercenaryWarrant(item)) return false;
  if (item.rarity === 'currency' || item.rarity === 'divination card') return true;
  if (/^(map fragments|misc map items)$/i.test(item.itemClass || '')) return true;
  // Runes, soul cores and augments are PoE2 item classes. Never let those rules
  // claim a PoE1 weapon such as a Rune Dagger.
  if (game === 'poe2') {
    return /^(?:augments?|runes?|omens?|essences?|delirium|soul\s*cores?|idols?|vault\s*keys?|reliquary\s*keys?)$/i.test(
      item.itemClass || ''
    );
  }
  // PoE1 currency classes that do not always print Rarity: Currency.
  return /^(?:cursed ducat|embers of the allflame|delve socketable currency|incubators?)$/i.test(
    item.itemClass || ''
  );
}

module.exports = {
  parseItem,
  extractValues,
  isMetadata,
  splitRange,
  isMercenaryWarrant,
  shouldPriceAsCurrency,
  hasReliableAdvancedMods
};
