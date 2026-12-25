import { stripPobFormatting, summarizePobItem } from './pob-parser.js';

const FLAG_PATTERN = /^(Corrupted|Mirrored|Unidentified|Twice Corrupted|Split|Fractured Item|Synthesised Item)$/i;
const PROPERTY_PATTERN =
  /^(Quality|Armour|Evasion(?: Rating)?|Energy Shield|Ward|Physical Damage|Elemental Damage|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Damage|Critical Strike Chance|Attacks per Second|Weapon Range|Stack Size|Spirit)$/i;
const MOD_TAG_TYPES = {
  crafted: 'crafted',
  enchant: 'enchant',
  enchanted: 'enchant',
  fractured: 'fractured',
  scourge: 'scourge',
  veiled: 'veiled',
  delve: 'delve',
  rune: 'rune',
  augment: 'rune',
  soulcore: 'rune',
  desecrated: 'desecrated',
  sanctified: 'sanctified',
  perfect: 'perfect'
};
// Trade's raw item has a value-less "[Dagger]" property for weapons and
// shields. It becomes the type label above the properties. Armour, jewellery
// and other classes do not carry that label.
const TYPE_TAG_CLASSES = new Set([
  'Bow', 'Claw', 'Crossbow', 'Dagger', 'FishingRod', 'Flail', 'Focus', 'One Hand Axe',
  'One Hand Mace', 'One Hand Sword', 'Quiver', 'Rune Dagger', 'Sceptre', 'Shield', 'Buckler',
  'CrestShield', 'Targe', 'TowerShield', 'Spear', 'Staff', 'Thrusting One Hand Sword',
  'Two Hand Axe', 'Two Hand Mace', 'Two Hand Sword', 'Wand', 'Warstaff'
]);

/** Remove PoB's inline colour/font markup without losing the words. */
export function plainPobItemText(value) {
  return stripPobFormatting(String(value || ''))
    .replace(/<rgb\([^>]*\)>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksLikeNote(line) {
  const withoutKnownTags = String(line || '').replace(/\{(?:crafted|enchant|enchanted|fractured|scourge|veiled|delve|rune|augment|soulcore|desecrated|sanctified|perfect)\}/gi, '');
  return /<(?:b|u|i|em|strong|rgb)\b/i.test(line) || /[{}]/.test(withoutKnownTags) || String(line).length > 220;
}

function modTypeFor(line, fallback) {
  const tags = [...String(line).matchAll(/\{([^{}]+)\}/g)].map((match) => match[1].toLowerCase());
  const suffix = (plainPobItemText(line).match(/\(([^()]+)\)\s*$/) || [])[1]?.toLowerCase() || '';
  return tags.map((tag) => MOD_TAG_TYPES[tag]).find(Boolean) || MOD_TAG_TYPES[suffix] || fallback;
}

function modDisplayText(line) {
  const withoutTag = String(line).replace(
    /\{\s*(?:crafted|enchant|enchanted|fractured|scourge|veiled|delve|rune|augment|soulcore|desecrated|sanctified|perfect)\s*\}/gi,
    ''
  );
  return plainPobItemText(withoutTag).replace(/\s*\((?:crafted|enchant|enchanted|fractured|scourge|veiled|delve|rune|augment|soulcore|desecrated|sanctified|perfect)\)\s*$/i, '');
}

function cleanPropertyValue(value) {
  return String(value || '')
    .replace(/\s*\((?:augmented|unveiled|fractured|crafted|implicit)\)\s*$/i, '')
    .trim();
}

function requirementValues(value) {
  const parts = String(value || '').split(',').map((part) => part.trim()).filter(Boolean);
  const requirements = [];
  for (const part of parts) {
    let match = /^Level\s+(\d+)$/i.exec(part);
    if (match) {
      requirements.push({ name: 'Level', values: [match[1]] });
      continue;
    }
    match = /^(\d+)\s+(Str(?:ength)?|Dex(?:terity)?|Int(?:elligence)?)$/i.exec(part);
    if (!match) continue;
    const prefix = match[2].slice(0, 3).toLowerCase();
    requirements.push({ name: prefix[0].toUpperCase() + prefix.slice(1), values: [match[1]] });
  }
  return requirements;
}

function requirementList(requirements) {
  const labels = [['level', 'Level'], ['strength', 'Str'], ['dexterity', 'Dex'], ['intelligence', 'Int']];
  return labels
    .filter(([key]) => Number.isFinite(Number(requirements?.[key])) && Number(requirements[key]) > 0)
    .map(([key, name]) => ({ name, values: [String(requirements[key])] }));
}

function numericValue(value) {
  if (value && typeof value === 'object') return Number(value.max ?? value.min) || 0;
  return Number(value) || 0;
}

function averageRange(value) {
  const match = /(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/.exec(String(value || '').replace(/,/g, ''));
  return match ? (Number(match[1]) + Number(match[2])) / 2 : null;
}

function propertyNumber(properties, pattern) {
  const property = properties.find((entry) => pattern.test(String(entry.name || '')));
  if (!property) return null;
  const number = /-?\d+(?:\.\d+)?/.exec(String(property.values?.[0] || '').replace(/,/g, ''));
  return number ? Number(number[0]) : null;
}

/**
 * Mobalytics' native export omits the clipboard's property lines, and PoB item
 * blocks have no "Item Class:" header. Fill those structural fields from the
 * shipped base-item metadata; keep any explicit values already in the item.
 */
function addBaseProperties(properties, baseDetail, displayMods) {
  if (!baseDetail) return;
  const base = baseDetail.properties || {};
  const texts = displayMods.map((mod) => mod.text);
  const has = (pattern) => properties.some((property) => pattern.test(String(property.name || '')));
  const add = (name, value) => { if (!has(new RegExp(`^${name}$`, 'i'))) properties.push({ name, values: [value] }); };
  const hasWeaponProperties = has(/^(Physical Damage|Elemental Damage|Critical Hit Chance|Attacks per Second)$/i);

  if (!hasWeaponProperties && (base.attack_time || base.physical_damage_max)) {
    let increasedPhysical = 0;
    let increasedAttackSpeed = 0;
    let increasedCritical = 0;
    const added = {
      Physical: { min: 0, max: 0 },
      Fire: { min: 0, max: 0 },
      Cold: { min: 0, max: 0 },
      Lightning: { min: 0, max: 0 },
      Chaos: { min: 0, max: 0 }
    };
    for (const text of texts) {
      let match = /^Adds\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+(Physical|Fire|Cold|Lightning|Chaos)\s+Damage$/i.exec(text);
      if (match) {
        const bucket = added[match[3][0].toUpperCase() + match[3].slice(1).toLowerCase()];
        bucket.min += Number(match[1]);
        bucket.max += Number(match[2]);
        continue;
      }
      match = /^(\d+(?:\.\d+)?)%\s+increased\s+(Physical Damage|Attack Speed|Critical Hit Chance)$/i.exec(text);
      if (!match) continue;
      if (/physical/i.test(match[2])) increasedPhysical += Number(match[1]);
      else if (/attack speed/i.test(match[2])) increasedAttackSpeed += Number(match[1]);
      else increasedCritical += Number(match[1]);
    }
    const basePhysMin = numericValue(base.physical_damage_min);
    const basePhysMax = numericValue(base.physical_damage_max);
    if (basePhysMax) {
      const minimum = Math.round((basePhysMin + added.Physical.min) * (1 + increasedPhysical / 100));
      const maximum = Math.round((basePhysMax + added.Physical.max) * (1 + increasedPhysical / 100));
      add('Physical Damage', `${minimum}-${maximum}`);
    }
    for (const [name, bucket] of Object.entries(added)) {
      if (name === 'Physical' || !bucket.max) continue;
      add(`${name} Damage`, `${Math.round(bucket.min)}-${Math.round(bucket.max)}`);
    }
    if (base.critical_strike_chance) {
      const critical = (Number(base.critical_strike_chance) / 100) * (1 + increasedCritical / 100);
      add('Critical Hit Chance', `${critical.toFixed(2)}%`);
    }
    if (base.attack_time) {
      const attacks = (1000 / Number(base.attack_time)) * (1 + increasedAttackSpeed / 100);
      add('Attacks per Second', attacks.toFixed(2));
    }
  }

  const defenceBase = {
    Armour: numericValue(base.armour),
    'Evasion Rating': numericValue(base.evasion),
    'Energy Shield': numericValue(base.energy_shield),
    Ward: numericValue(base.ward)
  };
  if (Object.values(defenceBase).some(Boolean)) {
    const flat = { Armour: 0, 'Evasion Rating': 0, 'Energy Shield': 0, Ward: 0 };
    const increased = { Armour: 0, 'Evasion Rating': 0, 'Energy Shield': 0, Ward: 0 };
    for (const text of texts) {
      let match = /^\+(\d+(?:\.\d+)?)\s+to\s+(?:maximum\s+)?(Evasion Rating|Energy Shield|Ward|Armour)$/i.exec(text);
      if (match) {
        const key = Object.keys(flat).find((name) => name.toLowerCase() === match[2].toLowerCase());
        if (key) flat[key] += Number(match[1]);
        continue;
      }
      match = /^(\d+(?:\.\d+)?)%\s+increased\s+(.+)$/i.exec(text);
      if (!match) continue;
      const scope = match[2].toLowerCase();
      if (!/(^|\b)(armour|evasion|energy shield|ward)/.test(scope) || /(damage|attack|critical)/.test(scope)) continue;
      if (/armour/.test(scope)) increased.Armour += Number(match[1]);
      if (/evasion/.test(scope)) increased['Evasion Rating'] += Number(match[1]);
      if (/energy shield/.test(scope)) increased['Energy Shield'] += Number(match[1]);
      if (/ward/.test(scope)) increased.Ward += Number(match[1]);
    }
    for (const [name, baseValue] of Object.entries(defenceBase)) {
      if (!baseValue && !flat[name] && !increased[name]) continue;
      const value = Math.round((baseValue + flat[name]) * (1 + increased[name] / 100));
      if (value) add(name, String(value));
    }
  }
  if (base.spirit && !has(/^Spirit$/i)) add('Spirit', String(base.spirit));
}

function statsFromProperties(properties) {
  const attacksPerSecond = propertyNumber(properties, /^Attacks per Second$/i);
  if (!attacksPerSecond) return undefined;
  const physical = properties.find((entry) => /^Physical Damage$/i.test(String(entry.name || '')));
  const physicalAverage = physical ? averageRange(physical.values?.[0]) : null;
  let elementalAverage = 0;
  let hasElemental = false;
  for (const property of properties) {
    if (!/^(Elemental|Fire|Cold|Lightning|Chaos) Damage$/i.test(String(property.name || ''))) continue;
    const value = averageRange(property.values?.[0]);
    if (value === null) continue;
    hasElemental = true;
    elementalAverage += value;
  }
  const stats = {};
  if (physicalAverage !== null) stats.pdps = Number((physicalAverage * attacksPerSecond).toFixed(1));
  if (hasElemental) stats.edps = Number((elementalAverage * attacksPerSecond).toFixed(1));
  if (stats.pdps || stats.edps) stats.dps = Number(((stats.pdps || 0) + (stats.edps || 0)).toFixed(1));
  return Object.keys(stats).length ? stats : undefined;
}

/**
 * Turn one PoB item into the listing view consumed by the shared Price Check
 * GGG item-detail renderer. Build-guide annotations after the actual mods are
 * not item information and are discarded. Optional baseDetail supplies the
 * base item's class/properties/requirements when the export omitted them.
 */
export function pobItemPreviewListing(entry, baseDetail = null) {
  const summary = entry?.summary || summarizePobItem(entry?.raw || '');
  const lines = String(entry?.raw || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const itemClassLine = lines.find((line) => /^Item Class:/i.test(line));
  const reportedClass = itemClassLine ? itemClassLine.replace(/^Item Class:\s*/i, '').trim() : '';
  const rarityIndex = lines.findIndex((line) => /^Rarity:/i.test(line));
  const after = lines.slice(rarityIndex >= 0 ? rarityIndex + 1 : 0);
  let cursor = 0;
  if (after[cursor] === summary.name) cursor += 1;
  if (summary.baseType !== summary.name && after[cursor] === summary.baseType) cursor += 1;
  const tail = after.slice(cursor).filter((line) => line !== '--------' && !/^Item Class:/i.test(line));
  const implicitHeader = tail.findIndex((line) => /^Implicits:\s*\d+\s*$/i.test(line));
  const implicitCount = implicitHeader >= 0
    ? Math.max(0, Number(tail[implicitHeader].replace(/^Implicits:\s*/i, '')) || 0)
    : 0;
  let metadataLines = implicitHeader >= 0 ? tail.slice(0, implicitHeader) : tail;
  let modCandidates = implicitHeader >= 0 ? tail.slice(implicitHeader + 1) : [];
  // Clipboard-shaped text (separator-delimited) is accepted too: the first
  // section after the headers is metadata, then implicit/explicit modifiers.
  if (implicitHeader < 0 && tail.includes('--------')) {
    const firstSeparator = tail.indexOf('--------');
    metadataLines = tail.slice(0, firstSeparator);
    modCandidates = tail.slice(firstSeparator + 1).filter((line) => line !== '--------');
  }
  const flags = [];
  const properties = [];
  const requirements = [];
  let itemLevel;

  for (const line of metadataLines) {
    if (FLAG_PATTERN.test(line)) {
      if (!flags.includes(line)) flags.push(line);
    } else if (/^Item Level:\s*\d+/i.test(line)) {
      itemLevel = Number((line.match(/^Item Level:\s*(\d+)/i) || [])[1]);
    } else if (/^Unique ID:|^Base ID:|^(?:Prefix|Suffix|Rune ID):/i.test(line)) {
      // PoB bookkeeping, not part of the item panel.
    } else if (/^LevelReq:\s*\d+/i.test(line)) {
      requirements.push({ name: 'Level', values: [(line.match(/^LevelReq:\s*(\d+)/i) || [])[1]] });
    } else if (/^(?:Requires:|Requires Level\s+)\s*\S/i.test(line)) {
      const value = line.replace(/^Requires:?\s*/i, '');
      if (!requirements.length) requirements.push(...requirementValues(value));
    } else if (/^Quality:\s*[+-]?\d+/i.test(line)) {
      const quality = Number((line.match(/Quality:\s*([+-]?\d+)/i) || [])[1]);
      if (quality) properties.push({ name: 'Quality', values: [`+${quality}%`] });
    } else if (/^Sockets:/i.test(line)) {
      properties.push({ name: 'Sockets', values: [line.replace(/^Sockets:\s*/i, '')] });
    } else {
      const colon = line.indexOf(':');
      if (colon > 0) {
        const name = line.slice(0, colon).trim();
        if (PROPERTY_PATTERN.test(name)) {
          properties.push({ name, values: [cleanPropertyValue(line.slice(colon + 1))] });
        }
      }
    }
  }
  for (const line of modCandidates) if (FLAG_PATTERN.test(line) && !flags.includes(line)) flags.push(line);
  const plainMods = modCandidates.filter((line) => !FLAG_PATTERN.test(line));
  const noteStart = plainMods.findIndex(looksLikeNote);
  const modLines = noteStart >= 0 ? plainMods.slice(0, noteStart) : plainMods;
  const implicitLines = modLines.slice(0, implicitCount);
  const explicitLines = modLines.slice(implicitCount);
  const toDisplayMod = (line, fallback, index) => ({
    text: modDisplayText(line),
    type: modTypeFor(line, fallback),
    key: `pob-${fallback}-${index}`
  });
  const displayMods = [
    ...implicitLines.map((line, index) => toDisplayMod(line, 'implicit', index)),
    ...explicitLines.map((line, index) => toDisplayMod(line, 'explicit', index))
  ].filter((mod) => mod.text);
  addBaseProperties(properties, baseDetail, displayMods);
  if (!requirements.length && baseDetail?.requirements) {
    requirements.push(...requirementList(baseDetail.requirements));
  }
  const className = baseDetail?.itemClass || reportedClass.replace(/s$/, '');
  const tags = className && TYPE_TAG_CLASSES.has(className) ? [className] : [];
  const stats = statsFromProperties(properties);
  return {
    rarity: summary.rarity,
    name: summary.name,
    typeLine: summary.baseType || summary.name,
    baseType: summary.baseType || summary.name,
    itemClass: reportedClass,
    ilvl: Number.isFinite(itemLevel) ? itemLevel : undefined,
    corrupted: flags.some((flag) => /corrupt/i.test(flag)),
    preview: { properties, requirements, tags },
    displayMods,
    ...(stats ? { stats } : {})
  };
}
