'use strict';

/**
 * Convert a fetched trade item's mod arrays into display rows for the search
 * window. Modern PoE1/PoE2 fetch responses describe each mod as an object with
 * `description`, `domain` and `mods: [{ name, tier, level, magnitudes }]`; the
 * old string-only shape is still supported as a fallback.
 */

// Same order the official trade item preview uses: rune mods and implicit mods
// appear before explicit affixes on PoE2 items.
const MOD_GROUPS = [
  { type: 'enchant', field: 'enchantMods' },
  { type: 'rune', field: 'runeMods' },
  { type: 'bonded', field: 'bondedMods' },
  { type: 'grant', field: 'grantedSkills', custom: true },
  { type: 'implicit', field: 'implicitMods' },
  { type: 'fractured', field: 'fracturedMods' },
  { type: 'crafted', field: 'craftedMods' },
  { type: 'desecrated', field: 'desecratedMods' },
  { type: 'sanctified', field: 'sanctifiedMods' },
  { type: 'explicit', field: 'explicitMods' }
];

function cleanModText(value) {
  return String(value || '')
    .replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_match, base, alias) => alias || base)
    .replace(/\r/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** GGG's fetched mod rows carry the exact trade stat id as `stat.<id>`. */
function cleanStatId(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const id = raw.startsWith('stat.') ? raw.slice(5) : raw;
  return /^[a-z0-9_]+\.stat_\d+(?:\|.*)?$/i.test(id) ? id : '';
}

function numberValue(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function mapMagnitudes(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((magnitude) => {
      if (!magnitude || typeof magnitude !== 'object') return null;
      let min = numberValue(magnitude.min);
      let max = numberValue(magnitude.max);
      if (min === null && max === null) {
        const value = numberValue(magnitude.value);
        if (value === null) return null;
        min = value;
        max = value;
      } else if (min === null) min = max;
      else if (max === null) max = min;
      return { min, max };
    })
    .filter(Boolean);
}

function mapAffixes(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const name = String(entry.name || '').trim();
      const tier = String(entry.tier || '').trim();
      const levelValue = numberValue(entry.level);
      const magnitudes = mapMagnitudes(entry.magnitudes);
      if (!name && !tier && levelValue === null && !magnitudes.length) return null;
      return {
        name,
        tier,
        level: levelValue,
        magnitudes
      };
    })
    .filter(Boolean);
}

function grantedSkillRows(rawItem = {}) {
  const entries = Array.isArray(rawItem?.grantedSkills)
    ? rawItem.grantedSkills
    : rawItem?.grantedSkills
      ? [rawItem.grantedSkills]
      : [];
  const rows = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const name = cleanModText(entry.name || 'Grants Skill');
    const value = Array.isArray(entry.values) && entry.values[0] ? cleanModText(entry.values[0][0]) : '';
    const text = value ? `${name}: ${value}` : name;
    if (!text) continue;
    rows.push({
      text,
      key: text.replace(/\d+(?:\.\d+)?/g, '#'),
      label: 'grant',
      type: 'grant',
      domain: String(entry.domain || 'skill').toLowerCase(),
      // GGG gives granted skills a real skill.* trade stat; keep it so a
      // listing's Open in Trade/browser query includes the granted skill too.
      statId: (() => {
        const id = String(entry.hash || '').replace(/^stat\./, '');
        return /^skill\.[a-z0-9_.|-]+$/i.test(id) ? id : '';
      })(),
      affixes: [],
      icon: String(entry.icon || ''),
      skill: value.replace(/^Level\s+\d+\s+/i, ''),
      delta: null
    });
  }
  return rows;
}

function mapSearchMods(rawItem = {}) {
  const rows = [];
  const grants = grantedSkillRows(rawItem);
  const grantedSkillNames = grants.map((grant) => grant.skill).filter(Boolean);
  for (const group of MOD_GROUPS) {
    if (group.custom) {
      if (group.type === 'grant') rows.push(...grants);
      continue;
    }
    const lines = Array.isArray(rawItem?.[group.field]) ? rawItem[group.field] : [];
    for (const line of lines) {
      const source = typeof line === 'string' ? { description: line } : line || {};
      const text = cleanModText(source.description ?? source.text ?? '');
      if (!text) continue;
      const flags = source.flags && typeof source.flags === 'object' ? source.flags : {};
      const domain = String(source.domain || group.type || '').toLowerCase();
      // A trigger line that grants a skill is rendered as the granted-skill row
      // (with its skill icon), matching GGG's item preview.
      if (
        grantedSkillNames.length &&
        /^Trigger\b/i.test(text) &&
        grantedSkillNames.some((name) => text.toLowerCase().includes(name.toLowerCase()))
      ) {
        continue;
      }
      let type = group.type;
      // Newer fetch responses keep fractured/crafted/desecrated/forgemarked
      // mods inside explicitMods and mark them with flags/domain instead of a
      // separate array. Reclassify so they get the right group and colour.
      if (flags.fractured || domain === 'fractured') type = 'fractured';
      else if (flags.desecrated || domain === 'desecrated') type = 'desecrated';
      else if (flags.sanctified || domain === 'sanctified') type = 'sanctified';
      else if (flags.crafted || domain === 'crafted') type = 'crafted';
      else if (flags.forgemarked || domain === 'forgemarked') type = 'forgemarked';
      const bonded = type === 'bonded' || (type === 'rune' && /^Bonded\s*:/i.test(text));
      rows.push({
        text,
        key: text.replace(/\d+(?:\.\d+)?/g, '#'),
        label: type,
        type,
        domain,
        statId: cleanStatId(source.hash),
        bonded,
        flags,
        affixes: mapAffixes(source.mods),
        delta: null
      });
    }
  }
  // GGG returns unrevealed Abyss/veiled modifiers in their own `veiledMods`
  // array rather than explicitMods. They are still part of the item preview:
  // render every placeholder as an unrevealed row instead of dropping it.
  const veiledLines = Array.isArray(rawItem?.veiledMods) ? rawItem.veiledMods : [];
  for (const line of veiledLines) {
    const source = typeof line === 'string' ? { description: line } : line || {};
    const description = cleanModText(source.description ?? source.text ?? '');
    const match = /^(Prefix|Suffix)\s+Modifier(?:\s+"([^"]*)")?/i.exec(description);
    const side = match ? `${match[1][0].toUpperCase()}${match[1].slice(1).toLowerCase()}` : '';
    const name = match ? cleanModText(match[2] || '') : '';
    const text = match
      ? `Unrevealed ${side} Modifier${name ? `: ${name}` : ''}`
      : description || 'Unrevealed Modifier';
    rows.push({
      text,
      key: text,
      label: 'veiled',
      type: 'veiled',
      domain: 'veiled',
      veiledSide: side.toLowerCase(),
      statId: '',
      bonded: false,
      flags: { ...(source.flags && typeof source.flags === 'object' ? source.flags : {}), veiled: true },
      affixes: [],
      delta: null
    });
  }
  return rows;
}

function mapSocketedItems(rawItem = {}) {
  const items = Array.isArray(rawItem?.socketedItems) ? rawItem.socketedItems : [];
  return items
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const typeLine = cleanModText(entry.typeLine || entry.baseType || entry.name || '');
      if (!typeLine) return null;
      const lower = typeLine.toLowerCase();
      const kind = /soul core/i.test(lower) ? 'soulcore' : /rune/i.test(lower) ? 'rune' : 'socketed';
      // Granted-skill gems and other non-rune socketed items appear in
      // socketedItems too; they are rendered as granted skills, not sockets.
      if (kind === 'socketed') return null;
      return {
        name: cleanModText(entry.name || ''),
        typeLine,
        baseType: cleanModText(entry.baseType || ''),
        icon: String(entry.icon || entry.socketedIcon || ''),
        kind
      };
    })
    .filter(Boolean);
}

module.exports = { MOD_GROUPS, cleanModText, grantedSkillRows, mapSearchMods, mapSocketedItems };
