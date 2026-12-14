/**
 * Pure PoE stash-search regex builder.
 *
 * The in-game search is case-insensitive and checks each tooltip line
 * separately. Quoted terms are ANDed; `|` inside a quoted term is OR; a leading
 * `!` hides matching items. Keep generated strings under the 250-character
 * search limit.
 */

export const GAME_LABEL = { poe1: 'PATH OF EXILE 1', poe2: 'PATH OF EXILE 2' };

export const TABLET_TYPES = [
  ['breach', 'Breach', 'eac'],
  ['expedition', 'Expedition', 'xped'],
  ['ritual', 'Ritual', 'tual'],
  ['delirium', 'Delirium', 'liri'],
  ['abyss', 'Abyss', 'byss'],
  ['temple', 'Temple', 'empl'],
  ['overseer', 'Overseer', 'eer'],
  ['irradiated', 'Irradiated', 'rra']
];

export const POE2_CATEGORIES = [
  {
    id: 'waystone',
    label: 'Waystones / Maps',
    description: 'Pick a preset, or choose exactly which map mods you want to avoid or farm.',
    base: 'Waystone',
    kind: 'waystone',
    coreFields: [
      { key: 'rarityMin', label: 'Item rarity', pattern: 'm rar.*', suffix: '%', placeholder: 'e.g. 50' },
      { key: 'packMin', label: 'Pack size', pattern: 'k s.*', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'effectivenessMin', label: 'Monster effectiveness', pattern: 'r ef.*', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'monsterRarityMin', label: 'Monster rarity', pattern: 'r rar.*', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'dropMin', label: 'Waystone drop chance', pattern: 'p c.*', suffix: '%', placeholder: 'e.g. 100' }
    ],
    presets: [
      { id: 'balanced', label: 'Juicy rare maps', hint: 'Rare, 50%+ rarity, 20%+ pack size', core: { rare: true, rarityMin: '50', packMin: '20' } },
      { id: 'drops', label: 'Waystone drops', hint: 'Rare, 100%+ drop chance', core: { rare: true, dropMin: '100' } },
      { id: 'pack', label: 'Pack size', hint: 'Rare, 25%+ pack size', core: { rare: true, packMin: '25' } }
    ]
  },
  {
    id: 'tablet',
    label: 'Tablets',
    description: 'Filter by tablet mechanic, rarity, uses remaining and specific affixes.',
    base: 'Tablet',
    kind: 'tablet',
    coreFields: [],
    presets: [
      { id: 'breach', label: 'Breach tablets', hint: 'Rare Breach tablets', core: { rare: true }, types: ['breach'] },
      { id: 'expedition', label: 'Expedition tablets', hint: 'Rare Expedition tablets', core: { rare: true }, types: ['expedition'] },
      { id: 'ritual', label: 'Ritual tablets', hint: 'Rare Ritual tablets', core: { rare: true }, types: ['ritual'] }
    ]
  },
  {
    id: 'logbook',
    label: 'Expedition Logbooks',
    description: 'Area level, yield stats, remnants and factions.',
    base: 'Expedition Logbook',
    kind: 'logbook',
    coreFields: [
      { key: 'areaMin', label: 'Area level', pattern: 'Area Level:?\\s*', suffix: '', placeholder: 'e.g. 80' },
      { key: 'rarityMin', label: 'Item rarity', pattern: 'm rar.*', suffix: '%', placeholder: 'e.g. 50' },
      { key: 'packMin', label: 'Pack size', pattern: 'k s.*', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'effectivenessMin', label: 'Monster effectiveness', pattern: 'r ef.*', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'monsterRarityMin', label: 'Monster rarity', pattern: 'r rar.*', suffix: '%', placeholder: 'e.g. 20' }
    ],
    presets: [
      { id: 'highlevel', label: 'High area level', hint: 'Level 80+', core: { areaMin: '80' } },
      { id: 'rare', label: 'Rare logbooks', hint: 'Rare', core: { rare: true } }
    ]
  },
  {
    id: 'relic',
    label: 'Relics',
    description: 'Sanctum relics — maximum Life, Honour, Sacred Water, movement and relic drops.',
    base: 'Relic',
    kind: 'relic',
    coreFields: [],
    presets: []
  },
  {
    id: 'other',
    label: 'Other area items',
    description: 'A flexible base for invitations, keys and other searchable items.',
    base: '',
    kind: 'other',
    coreFields: [],
    presets: []
  }
];

export const POE1_CATEGORIES = [
  {
    id: 'map',
    label: 'Maps',
    description: 'PoE1 map stash — filter by rarity, tier, state, map bonuses, specific map modifiers and mods to avoid.',
    // Current (3.28+) normal maps print "Map (Tier N)"; bare "Map" would also
    // match the footer "Maps can only be used once". Escape the parenthesis.
    base: 'Map \\(Tier',
    kind: 'map',
    coreFields: [
      { key: 'qualityMin', label: 'Quality', pattern: 'Quality: \\+', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'packMin', label: 'Pack size', pattern: 'Monster Pack Size: \\+', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'rarityMin', label: 'Item rarity', pattern: 'Item Rarity: \\+', suffix: '%', placeholder: 'e.g. 50' },
      {
        key: 'quantityMin',
        label: 'Atlas Drops (Item Quantity pre-3.30)',
        pattern: '(Atlas Drops|Item Quantity): \\+',
        suffix: '%',
        placeholder: 'e.g. 20'
      }
    ],
    presets: [
      {
        id: 'balanced',
        label: 'Juicy rare maps',
        hint: 'Rare, 50%+ rarity, 20%+ pack size',
        core: { rare: true, rarityMin: '50', packMin: '20' }
      },
      { id: 'pack', label: 'Pack size', hint: 'Rare, 25%+ pack size', core: { rare: true, packMin: '25' } },
      {
        id: 'quantity',
        label: 'Atlas Drops',
        hint: 'Rare, 20%+ Atlas Drops',
        core: { rare: true, quantityMin: '20' }
      },
      {
        id: 'unidentified',
        label: 'Unidentified maps',
        hint: 'Rare, unidentified (bonus Atlas Drops)',
        core: { rare: true, unidentified: true }
      },
      {
        id: 'blighted',
        label: 'Blighted maps',
        hint: 'Rare Blighted maps',
        core: { rare: true, blighted: true }
      },
      {
        id: 't16',
        label: 'Tier 16',
        hint: 'Rare, Tier 16 only',
        core: { rare: true, tierMin: '16', tierMax: '16' }
      },
      {
        id: 'delirium',
        label: 'Delirium maps',
        hint: 'Rare maps with a Mirror of Delirium',
        core: { rare: true },
        affixes: [910025]
      },
      {
        id: 'wildwood',
        label: 'Wildwood maps',
        hint: 'Rare maps with the Viridian Wildwood',
        core: { rare: true },
        affixes: [910026]
      },
      {
        id: 'safe',
        label: 'Safe juicy maps',
        hint: 'Rare 50%+ rarity / 20%+ pack, hides thorns, no-regen, aura effect and recovery',
        core: { rare: true, rarityMin: '50', packMin: '20' },
        avoid: [910001, 910002, 910003, 910004]
      }
    ]
  },
  {
    id: 'logbook',
    label: 'Expedition Logbooks',
    description: 'Filter PoE1 Expedition Logbooks by area level; type faction/remnant text in Extra text.',
    base: 'Expedition Logbook',
    kind: 'logbook',
    coreFields: [
      { key: 'areaMin', label: 'Area level', pattern: 'Area Level:?\\s*', suffix: '', placeholder: 'e.g. 80' }
    ],
    presets: [
      { id: 'highlevel', label: 'High area level', hint: 'Level 80+', core: { areaMin: '80' } }
    ]
  },
  {
    id: 'invitation',
    label: 'Invitations',
    description: 'Maven’s Invitations and other searchable invitation items.',
    base: "Maven's Invitation",
    kind: 'other',
    coreFields: [],
    presets: []
  },
  {
    id: 'other',
    label: 'Other items',
    description: 'A flexible base for invitations, fragments and other searchable items.',
    base: '',
    kind: 'other',
    coreFields: [],
    presets: []
  }
];

export function quote(value) {
  return `"${value}"`;
}

export function numberValue(value) {
  const number = Number.parseInt(String(value || '').replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(number) ? Math.max(0, Math.min(999, number)) : null;
}

export function minNumberPattern(n) {
  const value = Math.max(0, Math.min(999, n));
  const digits = String(value);
  const length = digits.length;
  const parts = [];
  for (let index = 0; index < length; index += 1) {
    const prefix = digits.slice(0, index);
    const digit = Number(digits[index]);
    // At the first differing position, choose a strictly larger digit, then
    // any suffix. Numbers sharing the exact prefix continue to the next digit.
    if (digit < 9) {
      const suffix = length - index - 1;
      parts.push(`${prefix}[${digit + 1}-9]${suffix === 0 ? '' : suffix === 1 ? '[0-9]' : `[0-9]{${suffix}}`}`);
    }
  }
  parts.push(value.toString());
  // Any number with more digits is necessarily larger.
  parts.push(`[1-9][0-9]{${length},}`);
  // Use a plain capturing group: the documented PoE regex subset includes
  // (...), while non-capturing (?:...) is not documented and may not expand.
  return `(${[...new Set(parts)].join('|')})`;
}

export function rangePattern(raw) {
  const minRaw = numberValue(raw);
  if (minRaw === null) return '';
  return minNumberPattern(minRaw);
}

export function rangeBetween(low, high) {
  // Tier and revive ranges are tiny, so enumerate them. This avoids malformed
  // ranges like "89" (which matched the literal text 89 instead of 8 or 9).
  if (high - low <= 80) {
    return `(${Array.from({ length: high - low + 1 }, (_value, index) => low + index).join('|')})`;
  }
  return minNumberPattern(low);
}

export function generateCoreRegex({ active, core, state, gameProfile = 'poe2', tabletTypes = TABLET_TYPES }) {
  const parts = [];
  const rarity = [];
  if (core.normal) rarity.push('n');
  if (core.magic) rarity.push('m');
  if (core.rare) rarity.push('r');
  if (rarity.length && rarity.length < 3) {
    if (active.kind === 'map') {
      // PoE1 map tooltips print "Rarity: Rare"; full words are clearer and
      // case-insensitive in the stash search.
      const words = { n: 'normal', m: 'magic', r: 'rare' };
      const values = rarity.map((letter) => words[letter]);
      parts.push(quote(`rarity: ${values.length === 1 ? values[0] : `(${values.join('|')})`}`));
    } else {
      // Rarity is part of the "Rarity: Rare" line; the game search is case-insensitive.
      parts.push(quote(`y: ${rarity.length === 1 ? rarity[0] : `(${rarity.join('|')})`}`));
    }
  }
  if (active.kind === 'waystone' || active.kind === 'map') {
    const minTier = numberValue(core.tierMin);
    const maxTier = numberValue(core.tierMax);
    if (minTier !== null || maxTier !== null) {
      const low = Math.min(minTier ?? 1, maxTier ?? 16);
      const high = Math.max(minTier ?? low, maxTier ?? low);
      if (low > 1 || high < 16) {
        parts.push(
          active.kind === 'map'
            ? quote(`Map \\(Tier ${rangeBetween(low, high)}\\)`)
            : quote(`er ${rangeBetween(low, high)}\\)`)
        );
      }
    }
  }
  if (active.kind === 'waystone') {
    const minRevives = numberValue(core.revivesMin);
    const maxRevives = numberValue(core.revivesMax);
    if (minRevives !== null || maxRevives !== null) {
      const low = Math.min(minRevives ?? 0, maxRevives ?? 6);
      const high = Math.max(minRevives ?? low, maxRevives ?? low);
      if (low > 0 || high < 6) parts.push(quote(`le: ${rangeBetween(low, high)}`));
    }
  }
  if (active.kind === 'tablet') {
    const minUses = numberValue(core.usesMin);
    if (minUses !== null) parts.push(quote(`${minNumberPattern(minUses)} us`));
    const types = tabletTypes
      .filter(([key]) => state.types.has(key))
      .map(([_key, _label, pattern]) => pattern);
    if (types.length) parts.push(quote(types.length === 1 ? types[0] : `(${types.join('|')})`));
  }
  for (const field of active.coreFields) {
    const number = rangePattern(core[field.key]);
    if (!number) continue;
    parts.push(quote(`${field.pattern}${number}${field.suffix || ''}`));
  }
  if (core.delirious) parts.push(quote('delir'));
  if (core.corrupted && !core.uncorrupted) parts.push(quote('corr'));
  if (core.uncorrupted && !core.corrupted) parts.push(quote('!corr'));
  if (core.unidentified) parts.push(quote('unid'));
  if (core.blighted) parts.push(quote('blight'));
  if (core.ravaged) parts.push(quote('ravaged'));
  void gameProfile;
  return parts;
}

export function generateAffixRegex({ state, affixTokens = [] }) {
  const selected = affixTokens.filter((token) => state.affixes.has(token.id));
  if (!selected.length) return null;
  if (state.mode === 'all') return selected.map((token) => quote(token.regex));
  return [quote(selected.map((token) => token.regex).join('|'))];
}

export function generateAvoidRegex({ state, affixTokens = [] }) {
  if (!state.avoid || !state.avoid.size) return null;
  const selected = affixTokens.filter((token) => state.avoid.has(token.id));
  if (!selected.length) return null;
  // A leading ! hides an item matching any alternative in the quoted term.
  return quote(`!${selected.map((token) => token.regex).join('|')}`);
}

export function buildRegex({
  active,
  state,
  affixTokens = [],
  gameProfile = 'poe2',
  tabletTypes = TABLET_TYPES
}) {
  const parts = [];
  const base = state.core.baseToggle === false ? '' : (state.core.base ?? active.base);
  if (base) parts.push(quote(base));
  parts.push(...generateCoreRegex({ active, core: state.core, state, gameProfile, tabletTypes }));
  const affix = generateAffixRegex({ state, affixTokens });
  if (affix) parts.push(...affix);
  const avoid = generateAvoidRegex({ state, affixTokens });
  if (avoid) parts.push(avoid);
  if (state.custom.trim()) parts.push(quote(state.custom.trim()));
  return parts.filter(Boolean).join(' ');
}
