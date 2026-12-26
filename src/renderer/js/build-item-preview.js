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

function mobalyticsModifierType(modifiers) {
  const known = new Set(['rune', 'bonded', 'enchant', 'fractured', 'desecrated', 'crafted', 'forgemarked', 'sanctified']);
  const found = (Array.isArray(modifiers) ? modifiers : [])
    .map((value) => String(value || '').toLowerCase())
    .find((value) => known.has(value));
  return found || 'explicit';
}

/** Build the shared listing fields from Mobalytics' authoritative equipment data. */
function mobalyticsPreviewFields(item) {
  const properties = [];
  const pendingDamage = new Map();
  let ilvl;
  for (const stat of Array.isArray(item.stats) ? item.stats : []) {
    const originalName = String(stat?.name || '').trim();
    const value = String(stat?.value ?? '').trim();
    if (!originalName || !value) continue;
    if (/^Item Level$/i.test(originalName)) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) ilvl = parsed;
      continue;
    }
    let match = /^Minimum\s+(.+?)\s+Damage$/i.exec(originalName);
    if (match) {
      pendingDamage.set(match[1].toLowerCase(), { name: `${match[1]} Damage`, min: value });
      continue;
    }
    match = /^Maximum\s+(.+?)\s+Damage$/i.exec(originalName);
    if (match) {
      const pending = pendingDamage.get(match[1].toLowerCase());
      if (pending) {
        properties.push({ name: pending.name, values: [`${pending.min}-${value}`] });
        pendingDamage.delete(match[1].toLowerCase());
        continue;
      }
    }
    properties.push({ name: /^Quality\b/i.test(originalName) ? 'Quality' : originalName, values: [value] });
  }
  const requirements = (Array.isArray(item.requirements) ? item.requirements : [])
    .map((entry) => ({ name: String(entry?.name || '').trim(), values: [String(entry?.value ?? '').trim()] }))
    .filter((entry) => entry.name && entry.values[0]);
  const descriptions = (list, fallbackType) =>
    (Array.isArray(list) ? list : [])
      .map((entry) => ({
        text: plainPobItemText(entry?.description),
        type: fallbackType === 'implicit' ? 'implicit' : mobalyticsModifierType(entry?.modifiers)
      }))
      .filter((entry) => entry.text);
  return {
    properties,
    requirements,
    ilvl,
    implicitDescriptions: descriptions(item.implicitDescriptions, 'implicit'),
    explicitDescriptions: descriptions(item.explicitDescriptions, 'explicit')
  };
}

/**
 * Turn one PoB item into the listing view consumed by the shared Price Check
 * GGG item-detail renderer. `authoritative` is Mobalytics' equipment object
 * (final stats/requirements/descriptions); it is preferred over raw text.
 * `baseDetail` only contributes static type-label and base-implicit data.
 * Build-guide commentary after the actual mods is never item information.
 */
export function pobItemPreviewListing(entry, { baseDetail = null, authoritative = null } = {}) {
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
  const rawProperties = [];
  const rawRequirements = [];
  let rawItemLevel;

  for (const line of metadataLines) {
    if (FLAG_PATTERN.test(line)) {
      if (!flags.includes(line)) flags.push(line);
    } else if (/^Item Level:\s*\d+/i.test(line)) {
      rawItemLevel = Number((line.match(/^Item Level:\s*(\d+)/i) || [])[1]);
    } else if (/^Unique ID:|^Base ID:|^(?:Prefix|Suffix|Rune ID):/i.test(line)) {
      // PoB bookkeeping, not part of the item panel.
    } else if (/^LevelReq:\s*\d+/i.test(line)) {
      rawRequirements.push({ name: 'Level', values: [(line.match(/^LevelReq:\s*(\d+)/i) || [])[1]] });
    } else if (/^(?:Requires:|Requires Level\s+)\s*\S/i.test(line)) {
      const value = line.replace(/^Requires:?\s*/i, '');
      if (!rawRequirements.length) rawRequirements.push(...requirementValues(value));
    } else if (/^Quality:\s*[+-]?\d+/i.test(line)) {
      const quality = Number((line.match(/Quality:\s*([+-]?\d+)/i) || [])[1]);
      if (quality) rawProperties.push({ name: 'Quality', values: [`+${quality}%`] });
    } else if (/^Sockets:/i.test(line)) {
      rawProperties.push({ name: 'Sockets', values: [line.replace(/^Sockets:\s*/i, '')] });
    } else {
      const colon = line.indexOf(':');
      if (colon > 0) {
        const name = line.slice(0, colon).trim();
        if (PROPERTY_PATTERN.test(name)) {
          rawProperties.push({ name, values: [cleanPropertyValue(line.slice(colon + 1))] });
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
  const rawDisplayMods = [
    ...implicitLines.map((line, index) => toDisplayMod(line, 'implicit', index)),
    ...explicitLines.map((line, index) => toDisplayMod(line, 'explicit', index))
  ].filter((mod) => mod.text);

  const authoritativeMeta = authoritative ? mobalyticsPreviewFields(authoritative) : null;
  const properties = authoritativeMeta ? authoritativeMeta.properties : rawProperties;
  const requirements = authoritativeMeta ? authoritativeMeta.requirements : rawRequirements;
  const itemLevel = authoritativeMeta?.ilvl ?? rawItemLevel;
  let displayMods = authoritativeMeta
    ? [
        ...authoritativeMeta.implicitDescriptions,
        ...authoritativeMeta.explicitDescriptions
      ]
    : rawDisplayMods;
  if (authoritativeMeta && !displayMods.some((mod) => mod.type === 'implicit')) {
    const implicitText = Array.isArray(baseDetail?.implicitText) ? baseDetail.implicitText : [];
    if (implicitText.length) {
      displayMods = [
        ...implicitText.map((text) => ({ text: plainPobItemText(text), type: 'implicit' })).filter((mod) => mod.text),
        ...displayMods
      ];
    }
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
