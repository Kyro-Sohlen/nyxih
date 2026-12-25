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
    const match = /^(\d+)\s*(.*)$/.exec(part);
    if (!match) continue;
    const name = String(match[2] || 'Level').trim();
    requirements.push({ name: name || 'Level', values: [match[1]] });
  }
  return requirements;
}

/**
 * Turn one PoB clipbrd item into the subset of a Trade listing that the shared
 * Price Check GGG item-detail renderer consumes. PoB annotations after the
 * actual mods become the description rather than fake modifiers.
 */
export function pobItemPreviewListing(entry) {
  const summary = entry?.summary || summarizePobItem(entry?.raw || '');
  const lines = String(entry?.raw || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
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
  const metadataLines = implicitHeader >= 0 ? tail.slice(0, implicitHeader) : tail;
  const modCandidates = implicitHeader >= 0 ? tail.slice(implicitHeader + 1) : [];
  const flags = [];
  const properties = [];
  const requirements = [];
  const otherFlags = [];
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
    } else if (/^Requires Level\s+\d+/i.test(line)) {
      requirements.push(...requirementValues(line.replace(/^Requires\s*/i, '')));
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
      } else if (/^(Corrupted|Mirrored|Unidentified|Split|Fractured Item|Synthesised Item)$/i.test(line)) {
        otherFlags.push(line);
      }
    }
  }
  for (const line of modCandidates) if (FLAG_PATTERN.test(line) && !flags.includes(line)) flags.push(line);
  const plainMods = modCandidates.filter((line) => !FLAG_PATTERN.test(line));
  const noteStart = plainMods.findIndex(looksLikeNote);
  const modLines = noteStart >= 0 ? plainMods.slice(0, noteStart) : plainMods;
  const noteLines = noteStart >= 0 ? plainMods.slice(noteStart) : [];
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
  for (const line of modLines) {
    if (FLAG_PATTERN.test(line)) otherFlags.push(line);
  }
  if (implicitCount > modLines.length && modLines.length === 0) {
    // No implicits in this export; nothing else to display.
  }
  const description = [...otherFlags, ...noteLines.map(plainPobItemText)].filter(Boolean).join('\n');
  return {
    rarity: summary.rarity,
    name: summary.name,
    typeLine: summary.baseType || summary.name,
    baseType: summary.baseType || summary.name,
    ilvl: Number.isFinite(itemLevel) ? itemLevel : undefined,
    corrupted: flags.some((flag) => /corrupt/i.test(flag)),
    preview: { properties, requirements, description },
    displayMods
  };
}
