'use strict';

const META =
  /^(item class|rarity|quality|sockets|item level|requires|level|str|dex|int|physical damage|elemental damage|fire damage|cold damage|lightning damage|chaos damage|attacks per second|critical strike chance|critical hit chance|weapon range|armour|evasion|energy shield|radius|limited to|stack size|right click|can be exchanged|note:|price:|seller:|account|listed|corrupted|twice corrupted|mirrored|unidentified|split|synthesised|fractured|unmodifiable)/i;

const UI_NOISE =
  /(price check|stat filters|listings|buyable now|open in browser|covens|unknown reason|not priced|mercenary|build:|ilvl|days? ago|^in$|^q$|^e$|^r$|^t$|@(?:From|To)\s|^you have entered|^item filter loaded|^last update:|^version:|^name:\s|^global\s|^local\s|^party\s|^guild\s|^[A-Za-z0-9_]{2,24}:\s)/i;

const PROPERTY_LINE =
  /^(quality|armour|evasion rating|energy shield|ward|physical damage|elemental damage|fire damage|cold damage|lightning damage|chaos damage|critical strike chance|critical hit chance|attacks per second|weapon range|item level|sockets)\s*:/i;

// PoE 2 advanced tooltips replace the "Item Class:" line with e.g.
// "ONE HAND SWORD: ITEM LEVEL 11". OCR may mangle LEVEL ("LEvu", "LEVEl").
const ADVANCED_HEADER =
  /^([A-Za-z][A-Za-z '\/-]{2,32}?)\s*:\s*item\s*l[e3v][a-z]{0,4}\s*[:;]?\s*(\d+)\s*$/i;
const ITEM_LEVEL_LINE = /item\s*l[e3v][a-z]{0,4}\s*[:;]?\s*(\d+)/i;
const SPLIT_VALUE =
  /^[+-]?\d+(?:\.\d+)?(?:\s*[-\u2013]\s*\d+(?:\.\d+)?)?%?$/;
const SPLIT_PROPERTY =
  /^(quality|armour|evasion rating|energy shield|ward|physical damage|elemental damage|fire damage|cold damage|lightning damage|chaos damage|critical strike chance|critical hit chance|attacks per second|weapon range|item level)\s*:\s*$/i;

// Tooltip class labels → trade/matrix class names. The matrix base lookup is
// preferred when available; this covers OCR-only/untracked bases and advanced
// headers.
const CLASS_ALIASES = {
  'one hand sword': 'One Hand Swords',
  'one handed sword': 'One Hand Swords',
  'two hand sword': 'Two Hand Swords',
  'two handed sword': 'Two Hand Swords',
  'one hand axe': 'One Hand Axes',
  'one handed axe': 'One Hand Axes',
  'two hand axe': 'Two Hand Axes',
  'two handed axe': 'Two Hand Axes',
  'one hand mace': 'One Hand Maces',
  'one handed mace': 'One Hand Maces',
  'two hand mace': 'Two Hand Maces',
  'two handed mace': 'Two Hand Maces',
  'body armour': 'Body Armours',
  'body armor': 'Body Armours',
  helmet: 'Helmets',
  gloves: 'Gloves',
  boots: 'Boots',
  shield: 'Shields',
  focus: 'Foci',
  bow: 'Bows',
  crossbow: 'Crossbows',
  dagger: 'Daggers',
  claw: 'Claws',
  wand: 'Wands',
  sceptre: 'Sceptres',
  staff: 'Staves',
  quarterstaff: 'Quarterstaves',
  'quarter staff': 'Quarterstaves',
  spear: 'Spears',
  flail: 'Flails',
  trap: 'Traps',
  'trap tool': 'Traps',
  amulet: 'Amulets',
  ring: 'Rings',
  belt: 'Belts',
  jewel: 'Jewels',
  'life flask': 'Life Flasks',
  'mana flask': 'Mana Flasks',
  'utility flask': 'Utility Flasks',
  flask: 'Flasks',
  charm: 'Charms',
  waystone: 'Waystones',
  tablet: 'Tablets',
  map: 'Maps',
  'expedition logbook': 'Expedition Logbooks',
  logbook: 'Expedition Logbooks',
  quiver: 'Quivers',
  tincture: 'Tinctures'
};

const STAT_WORDS =
  /(life|mana|damage|resistance|resistances|attack|attacks|speed|critical|armour|evasion|energy shield|attribute|strength|dexterity|intelligence|stun|block|leech|regenerat|skill|skills|projectile|spell|minion|totem|curse|aura|charge|flask|ailment|poison|bleed|ignite|freeze|shock|accuracy|recovery|rarity|quantity|gems?|maximum|all elemental)/i;

const CAP_WORDS = new Set([
  'life',
  'mana',
  'energy',
  'shield',
  'armour',
  'evasion',
  'physical',
  'fire',
  'cold',
  'lightning',
  'chaos',
  'elemental',
  'damage',
  'attack',
  'attacks',
  'speed',
  'resistance',
  'resistances',
  'skills',
  'skill',
  'projectile',
  'projectiles',
  'spell',
  'spells',
  'melee',
  'weapon',
  'weapons',
  'enemy',
  'enemies',
  'players',
  'player',
  'minions',
  'minion',
  'totems',
  'totem',
  'traps',
  'mines',
  'duration',
  'radius',
  'strength',
  'dexterity',
  'intelligence',
  'attributes',
  'critical',
  'bonus',
  'strike',
  'chance',
  'multiplier',
  'accuracy',
  'stun',
  'block',
  'recovery',
  'leech',
  'regeneration',
  'ailments',
  'poison',
  'bleed',
  'ignite',
  'freeze',
  'shock',
  'curse',
  'auras',
  'buffs',
  'charges',
  'charge',
  'flask',
  'gems',
  'gem',
  'rating',
  'movement',
  'bow',
  'bows',
  'arrow',
  'arrows',
  'quiver',
  'hit'
]);

const META_CLASS = {
  currency: 'Currency',
  card: 'Divination Cards',
  gem: 'Gems',
  flask: 'Flasks',
  jewel: 'Jewels',
  map: 'Maps',
  tincture: 'Tinctures',
  heistequipment: 'Heist Equipment',
  heistmission: 'Heist Missions',
  logbook: 'Expedition Logbooks',
  sanctum: 'Sanctum Relics',
  corpse: 'Itemised Corpses',
  idol: 'Idols',
  graft: 'Grafts',
  wombgift: 'Wombgifts',
  enshrouded: 'Enshrouded Items',
  chart: 'Charts',
  viscera: 'Viscera'
};

const SPECIAL_GROUPS = new Set(['currency', 'card', 'gem']);

const CLASS_SUFFIXES = [
  [/\b(body armours?|body armour)$/i, 'Body Armours'],
  [/\b(two handed swords?|two hand swords?)$/i, 'Two Handed Swords'],
  [/\b(one handed swords?|one hand swords?)$/i, 'One Handed Swords'],
  [/\b(thrusting one handed swords?|thrusting swords?)$/i, 'Thrusting One Handed Swords'],
  [/\b(quivers?)$/i, 'Quivers'],
  [/\b(crossbows?|bows?)$/i, 'Bows'],
  [/\b(staves?|quarterstaves?)$/i, 'Staves'],
  [/\b(wands?)$/i, 'Wands'],
  [/\b(sceptres?)$/i, 'Sceptres'],
  [/\b(daggers?)$/i, 'Daggers'],
  [/\b(claws?)$/i, 'Claws'],
  [/\b(axes?)$/i, 'Axes'],
  [/\b(maces?)$/i, 'Maces'],
  [/\b(spears?)$/i, 'Spears'],
  [/\b(helmets?)$/i, 'Helmets'],
  [/\b(gloves?)$/i, 'Gloves'],
  [/\b(boots?)$/i, 'Boots'],
  [/\b(shields?|bucklers?)$/i, 'Shields'],
  [/\b(garb|robe|vest|coat|jacket|tunic|regalia|brigandine|cuirass|ringmail|chainmail|lamellar|armour|plate|scale|mail)$/i, 'Body Armours'],
  [/\b(circlet|helmet|mask|hood|cap|burgonet|sallet|great helm)$/i, 'Helmets'],
  [/\b(rings?)$/i, 'Rings'],
  [/\b(amulets?)$/i, 'Amulets'],
  [/\b(belts?)$/i, 'Belts'],
  [/\b(jewels?)$/i, 'Jewels'],
  [/\b(flasks?)$/i, 'Flasks'],
  [/\b(waystones?)$/i, 'Waystones'],
  [/\b(tablets?)$/i, 'Tablets'],
  [/\b(maps?)$/i, 'Maps']
];

function clean(line) {
  return String(line || '')
    .replace(/\s+/g, ' ')
    .replace(/[|]/g, 'I')
    .trim();
}

function norm(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/['\u2018\u2019\u02bc`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function classForBase(base) {
  for (const [pattern, className] of CLASS_SUFFIXES) {
    if (pattern.test(base)) return className;
  }
  return '';
}

function isNoise(line) {
  return !line || META.test(line) || UI_NOISE.test(line) || /^[-=_.·—–]{3,}$/.test(line) || /:$/.test(line) || line.length > 90;
}

function isModLine(line) {
  if (!line || line.length > 120) return false;
  if (!/[A-Za-z]/.test(line)) return false;
  // Property / metadata lines are handled separately.
  if (META.test(line) || PROPERTY_LINE.test(line)) return false;

  // OCR frequently truncates a word ("DAMAG", "PAMAGE") or misses a letter, so a
  // roll-looking line or a mod verb is enough. The user can untick noise later.
  if (/^[+-]?\d/.test(line) || /%/.test(line)) return true;
  if (
    /\b(adds|increased|reduced|gain|regenerate|leech|chance to|per enemy|with attacks|to maximum|to all|stun|duration|used when|charges reach|recharge|grants|immunity|cannot|apply|linked|targets|non-unique|utility|attacks fire|area of effect|socketed gems are supported|supported by level|gems are supported|additional|lasts|parried)\b/i.test(
      line
    )
  ) {
    return true;
  }
  return false;
}

function tidyMod(line) {
  return String(line)
    .replace(/^[.·•*\s]+/, '')
    // Windows OCR sometimes reads "14%" as "140/6" (or "Ä40/6") on the
    // highlighted rune line. Normalise that shape back to a percentage.
    .replace(/^[ÄA](?=\d)/, '1')
    .replace(/^(\d{2,3})0\s*\/\s*[56]\s+(?=increased\b)/i, '$1% ')
    .replace(/(\d+)\s*[Kk](?:l|I)?ncreased/gi, '$1% increased')
    .replace(/[|]/g, 'I')
    // Critical Damage Bonus is often garbled by OCR ("CQITICAL DAÜÄCE BONUS",
    // "DAMAGEBONUS"). Rebuild the known phrase while keeping the rolled values.
    .replace(/\bto\s+.*?(?:critical|crit).*?bon[a-z]*\s*$/i, 'to Critical Damage Bonus')
    .replace(/\s+[\/;),]+$/, '')
    .trim();
}

function titleCase(value) {
  return String(value)
    .toLowerCase()
    .replace(/['’]?[a-z]+/g, (word) => {
      if (!word) return word;
      return word[0].toUpperCase() + word.slice(1);
    });
}

function titleCaseName(value) {
  const small = new Set(['of', 'the', 'and', 'a', 'an']);
  let index = 0;
  return String(value)
    .toLowerCase()
    .replace(/[a-z][a-z'’]*/g, (word) => {
      const keep = index === 0 || !small.has(word);
      index += 1;
      return keep ? word[0].toUpperCase() + word.slice(1) : word;
    });
}

function sentenceCase(value) {
  const startsWithWord = /^[A-Za-z]/.test(value);
  let index = 0;
  return String(value)
    .toLowerCase()
    .replace(/[a-z]+/g, (word) => {
      const first = index === 0 && startsWithWord;
      index += 1;
      if (first || CAP_WORDS.has(word)) return word[0].toUpperCase() + word.slice(1);
      return word;
    });
}

function normalizeOcrLines(rawLines) {
  const lines = rawLines.map(clean).filter(Boolean);
  // OCR often splits "CRITICAL HIT CHANCE:" / "5.00%" or "ATTACKS PER SECOND:"
  // / "1.45" onto two lines. Re-join label + value pairs before classifying.
  const mergedLines = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const next = lines[index + 1];
    if (SPLIT_PROPERTY.test(line) && next && SPLIT_VALUE.test(next)) {
      mergedLines.push(`${line} ${next}`);
      index += 1;
      continue;
    }
    mergedLines.push(line);
  }
  return mergedLines;
}

/** Pull only useful modifier lines out of an OCR crop (e.g. the bottom half of
 * a tooltip). Used to recover lines the full-tooltip OCR missed. */
function extractOcrModLines(rawLines) {
  const lines = normalizeOcrLines(rawLines);
  const out = [];
  for (const line of lines) {
    if (/^requires\b/i.test(line)) continue;
    if (PROPERTY_LINE.test(line) || META.test(line) || UI_NOISE.test(line) || /:$/.test(line)) continue;
    if (!isModLine(line)) continue;
    const cleaned = tidyMod(line);
    if (!cleaned || /'&|�/.test(cleaned)) continue;
    // Reject short OCR garbage ("4 l-5) iviaina") while keeping real mods and
    // implicit-style lines such as "Parried Debuff lasts ...".
    if ((cleaned.match(/[A-Za-z]{3,}/g) || []).length < 2) continue;
    out.push(sentenceCase(cleaned));
  }
  return out;
}

const FEATURE_STOP = new Set([
  'adds', 'to', 'for', 'an', 'a', 'the', 'of', 'and', 'in', 'on', 'per', 'with', 'while',
  'if', 'that', 'by', 'from', 'damage', 'increased', 'reduced', 'gain', 'grants', 'more',
  'less', 'skill', 'skills', 'attack', 'attacks', 'this', 'your', 'you', 'while', 'each'
]);

function modFeatures(value) {
  const words = String(value || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return new Set(words.filter((word) => !FEATURE_STOP.has(word)));
}

/** Append OCR mod lines that the chosen full-tooltip attempt missed, skipping
 * duplicate/garbled variants of lines already present. */
function mergeOcrModLines(text, extraLines) {
  const base = String(text || '').replace(/\s+$/, '');
  if (!base || !Array.isArray(extraLines) || !extraLines.length) return base;
  const existing = base
    .split(/\r?\n/)
    .map(modFeatures)
    .filter((set) => set.size);
  const appended = [];
  for (const raw of extraLines) {
    const line = clean(raw);
    if (!line) continue;
    const features = modFeatures(line);
    if (features.size < 1) continue;
    const covered = existing.some((set) => {
      const overlap = [...features].filter((word) => set.has(word)).length;
      return overlap === features.size || overlap / Math.min(features.size, set.size) >= 0.6;
    });
    if (covered) continue;
    existing.push(features);
    appended.push(line);
  }
  return appended.length ? `${base}\n${appended.join('\n')}` : base;
}

/**
 * In-game tooltips have no Item Class/Rarity lines. Find the base type, require
 * actual mod lines around it (so stash labels and UI panels are rejected), then
 * rebuild the item text the normal parser understands.
 */
function buildItemText(
  rawLines,
  {
    bases = new Set(),
    uniques = new Set(),
    uniquesByBase = new Map(),
    meta = new Map(),
    classOfBase = null,
    forcedName = '',
    forcedRarity = '',
    info = null
  } = {}
) {
  const lines = normalizeOcrLines(rawLines);
  if (!lines.length) throw new Error('No text recognised on screen.');

  const explicitClassLine = lines.find((line) => /^item class[:\s]/i.test(line)) || '';
  const explicitRarityLine = lines.find((line) => /^rarity[:\s]/i.test(line)) || '';
  let explicitClass = explicitClassLine.replace(/^item class[:\s]+/i, '').trim();
  // PoE 2 advanced tooltip header, e.g. "ONE HAND SWORD: ITEM LEVEL 11".
  const advancedHeaderLine = lines.map((line) => ADVANCED_HEADER.exec(line)).find(Boolean) || null;
  const advancedClassRaw = advancedHeaderLine ? advancedHeaderLine[1].trim() : '';
  const advancedItemLevel = advancedHeaderLine ? Number(advancedHeaderLine[2]) : null;
  const canonicalAdvancedClass = advancedClassRaw
    ? CLASS_ALIASES[norm(advancedClassRaw)] || titleCase(advancedClassRaw)
    : '';
  let explicitRarity = '';
  const explicitMatch = /rarity[:\s]+([a-z ]+)/i.exec(explicitRarityLine);
  if (explicitMatch) {
    const value = explicitMatch[1].trim().toLowerCase();
    if (['unique', 'rare', 'magic', 'normal', 'currency'].includes(value)) explicitRarity = value;
  }

  const baseKeys = new Map();
  for (const base of bases) {
    const key = norm(base);
    if (key && !baseKeys.has(key)) baseKeys.set(key, base);
  }
  const baseList = [...baseKeys.entries()].sort((a, b) => b[0].length - a[0].length);

  const candidates = [];
  for (let index = 0; index < lines.length; index += 1) {
    const lineKey = norm(lines[index]);
    let base = baseKeys.get(lineKey) || '';
    let embedded = false;

    // Magic items print "<prefix> <base> of <suffix>" as one line, so the base is
    // embedded rather than on its own line.
    if (!base && !isNoise(lines[index]) && !isModLine(lines[index])) {
      const found = baseList.find(([key]) => {
        if (key.length < 5) return false;
        return (
          lineKey.startsWith(`${key} `) ||
          lineKey.endsWith(` ${key}`) ||
          lineKey.includes(` ${key} `)
        );
      });
      if (found) {
        base = found[1];
        embedded = true;
      }
    }
    if (!base) continue;

    let stats = 0;
    let requiresNearby = false;
    let blockEnded = false;
    for (let next = index + 1; next < lines.length && next <= index + 45; next += 1) {
      const line = lines[next];
      if (/^requires\b/i.test(line)) {
        requiresNearby = true;
        continue;
      }
      if (isModLine(line)) {
        stats += 1;
        continue;
      }
      if (stats > 0 && (isNoise(line) || !isModLine(line))) {
        blockEnded = true;
        break;
      }
    }

    let name = embedded ? lines[index] : '';
    if (!embedded && (stats > 0 || requiresNearby)) {
      for (let previous = index - 1; previous >= 0 && previous >= index - 3; previous -= 1) {
        const line = lines[previous];
        if (isNoise(line) || isModLine(line)) continue;
        if (/^[A-Za-z][A-Za-z' -]{1,48}$/.test(line)) {
          name = line;
          break;
        }
        break;
      }
    }

    const group = (meta.get(base.toLowerCase()) || {}).group || '';
    candidates.push({ index, base, name, stats, requiresNearby, blockEnded, embedded, group });
  }

  candidates.sort(
    (a, b) =>
      b.stats - a.stats ||
      Number(a.embedded) - Number(b.embedded) ||
      Number(b.requiresNearby) - Number(a.requiresNearby)
  );
  const choice = candidates[0];

  if (!choice) {
    throw new Error('No item tooltip found on screen. Hover the item so its tooltip is visible.');
  }
  const special = SPECIAL_GROUPS.has(choice.group);
  if (!explicitClass && !advancedClassRaw && !explicitRarity && choice.stats < 1 && !choice.requiresNearby) {
    if (special) {
      // Currency/card/gem labels in a stash are one line; a real tooltip carries a
      // description or property lines. Refuse the bare label.
      const hasDescription = lines
        .slice(choice.index + 1, choice.index + 8)
        .some(
          (line) =>
            !isNoise(line) &&
            !META.test(line) &&
            !isModLine(line) &&
            !/^\d+$/.test(line)
        );
      if (!hasDescription) {
        throw new Error('No item tooltip found on screen. Hover the item so its tooltip is visible.');
      }
    }
    // One-line equipment is a normal/white item; price its base type.
  }

  const { base } = choice;
  let name = choice.name ? (choice.embedded ? titleCaseName(choice.name) : titleCase(choice.name)) : '';
  if (name && norm(name) === norm(base)) name = '';
  if (forcedName) name = forcedName;
  const uniqueNames = new Set([...uniques].map((value) => String(value).toLowerCase()));
  const uniqueByLower = new Map([...uniques].map((value) => [String(value).toLowerCase(), String(value)]));
  const strippedUnique = name.replace(/^(Foulborn|Vestigial)\s+/i, '');
  const knownUnique =
    name &&
    (uniqueNames.has(name.toLowerCase()) || uniqueNames.has(strippedUnique.toLowerCase()));
  // Use the trade index's canonical casing for the name (Ceinture of Benevolence,
  // not the OCR title-case "Of").
  const canonicalUnique =
    uniqueByLower.get(name.toLowerCase()) || uniqueByLower.get(strippedUnique.toLowerCase());
  if (knownUnique && canonicalUnique && !/^(Foulborn|Vestigial)\s+/i.test(name)) {
    name = canonicalUnique;
  }
  let rarity;
  if (explicitRarity) rarity = explicitRarity;
  else if (choice.group === 'currency') rarity = 'currency';
  else if (choice.group === 'card') rarity = 'divination card';
  else if (choice.group === 'gem') rarity = 'gem';
  else if (choice.embedded) rarity = knownUnique ? 'unique' : 'magic';
  else rarity = knownUnique ? 'unique' : name ? 'rare' : 'normal';
  if (forcedRarity) rarity = forcedRarity;
  const itemClass =
    explicitClass ||
    canonicalAdvancedClass ||
    (typeof classOfBase === 'function' ? classOfBase(base) || '' : '') ||
    classForBase(base) ||
    META_CLASS[choice.group] ||
    (rarity === 'currency' ? 'Currency' : '');
  const displayName =
    rarity === 'normal' || rarity === 'currency' || rarity === 'divination card' || rarity === 'gem'
      ? base
      : name || base;

  if (info) {
    info.name = name;
    info.base = base;
    info.group = choice.group;
    info.rarity = rarity;
    info.baseIndex = choice.index;
    info.nameIndex = choice.embedded
      ? choice.index
      : choice.name && !forcedName
        ? choice.index - 1
        : forcedName
          ? choice.index - 1
          : -1;
    info.uniquesByBase = uniquesByBase;
  }

  const mods = [];
  let misses = 0;
  for (let index = choice.index + 1; index < lines.length && index <= choice.index + 45; index += 1) {
    const line = lines[index];
    if (/^requires\b/i.test(line)) continue;
    if (isModLine(line)) {
      const cleaned = tidyMod(line);
      if (cleaned && !/'&|�/.test(cleaned)) mods.push(sentenceCase(cleaned));
      misses = 0;
      continue;
    }
    if (!mods.length) continue;
    // Tooltips are not a strict property-then-mods block after OCR: a missed colon
    // can make a property look like a mod and vice versa. Skip metadata instead of
    // ending the list, or one interleaved property line drops every later affix.
    if (PROPERTY_LINE.test(line) || META.test(line)) continue;
    if (UI_NOISE.test(line)) break;
    misses += 1;
    if (misses >= 2) break;
  }

  const header = [`Item Class: ${itemClass}`, `Rarity: ${rarity[0].toUpperCase()}${rarity.slice(1)}`];
  if (rarity !== 'normal') header.push(displayName);
  header.push(base);

  // OCR used to throw away the property lines along with other metadata. Without
  // them a body armour has no Armour/Evasion/ES filter and a weapon has no DPS
  // filter. Keep only lines from the tooltip itself, before the separator.
  const properties = [];
  const levelLine = lines.map((line) => ITEM_LEVEL_LINE.exec(line)).find(Boolean);
  // Item Level is easy for OCR to miss with a colon or place outside the first
  // twenty lines. Scan the whole capture explicitly; dust depends on it.
  if (levelLine) properties.push(`Item Level: ${levelLine[1]}`);
  else if (Number.isFinite(advancedItemLevel)) properties.push(`Item Level: ${advancedItemLevel}`);
  for (let index = choice.index + 1; index < lines.length && index <= choice.index + 45; index += 1) {
    const line = lines[index];
    if (/^requires\b/i.test(line) || ITEM_LEVEL_LINE.test(line)) continue;
    if (PROPERTY_LINE.test(line) && !isModLine(line)) {
      properties.push(line.replace(/^([A-Za-z ]+);\s*/, '$1: '));
    }
  }

  // Corrupted / mirrored / split / unidentified flags are metadata, but the
  // price checker needs them: dropping Corrupted made a corrupted unique
  // (for example a Pale Sovereign's Demand) search the wrong, uncorrupted
  // market. Preserve the flags as canonical trailing lines so parseItem sees
  // exactly what the game printed.
  const flagCanonical = {
    corrupted: 'Corrupted',
    'twice corrupted': 'Twice Corrupted',
    mirrored: 'Mirrored',
    split: 'Split',
    unidentified: 'Unidentified',
    'synthesised item': 'Synthesised Item',
    unmodifiable: 'Unmodifiable',
    'fractured item': 'Fractured Item'
  };
  const flagLines = [];
  for (const line of lines) {
    const match = /^(Corrupted|Twice Corrupted|Mirrored|Split|Unidentified|Synthesised Item|Unmodifiable|Fractured Item)$/i.exec(line);
    if (!match) continue;
    const canonical = flagCanonical[match[1].toLowerCase()] || match[1];
    if (!flagLines.includes(canonical)) flagLines.push(canonical);
  }

  return [
    ...header,
    '--------',
    ...properties,
    '--------',
    ...mods,
    ...(flagLines.length ? ['--------', ...flagLines] : [])
  ].join('\n');
}

module.exports = {
  buildItemText,
  extractOcrModLines,
  mergeOcrModLines,
  clean,
  norm,
  classForBase
};
