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

export const LOGBOOK_FACTIONS = [
  ['druids', 'Druids of the Broken Circle', 'druid'],
  ['black_scythe', 'Black Scythe Mercenaries', 'black'],
  ['order', 'Order of the Chalice', 'order'],
  ['knights', 'Knights of the Sun', 'knigh']
];

export const QUICK_AVOID = [
  { id: 'no_regen', label: 'No regen', frags: ['regen', 'of li'] },
  { id: 'no_leech', label: 'No leech', frags: ['be le', 'total'] },
  { id: 'curses', label: 'Curses', frags: ['of cu', 'weakn', 'enfee', 'h tem', 'vulne'] },
  { id: 'maxres', label: 'Max res', frags: ['to al'] },
  { id: 'thorns', label: 'Thorns', frags: ['ve el', 'ave p'] },
  { id: 'block', label: 'Block', frags: ['ot bl', 'd chan'] },
  { id: 'flasks', label: 'Flasks', frags: ['targe', 'of fl'] }
];

export const HEIST_JOBS = [
  'Lockpicking',
  'Brute Force',
  'Perception',
  'Demolition',
  'Counter-Thaumaturgy',
  'Trap Disarmament',
  'Agility',
  'Deception',
  'Engineering'
];

export const POE2_CATEGORIES = [
  {
    id: 'waystone',
    label: 'Waystones / Maps',
    description: 'Pick a preset, or choose exactly which map mods you want to avoid or farm.',
    base: 'Waystone',
    kind: 'waystone',
    quickAvoid: true,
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
      { id: 'pack', label: 'Pack size', hint: 'Rare, 25%+ pack size', core: { rare: true, packMin: '25' } },
      { id: 'unid', label: 'Unidentified', hint: 'Unidentified rare waystones', core: { rare: true, unidentified: true } },
      { id: 'corrupted', label: 'Corrupted', hint: 'Corrupted rare waystones', core: { rare: true, corrupted: true } }
    ]
  },
  {
    id: 'tablet',
    label: 'Tablets',
    description: 'Filter by tablet mechanic, rarity, uses remaining and specific affixes.',
    base: 'Tablet',
    kind: 'tablet',
    quickAvoid: true,
    coreFields: [],
    presets: [
      { id: 'tablet-universal-any', group: 'Universal', label: 'Universal add-ons', hint: 'Extra random Modifier or an additional Rogue Exile', wantGroups: [{ label: 'Universal add-on', ids: [941081, 941093] }] },
      { id: 'tablet-universal-both', group: 'Universal', label: 'Both universal add-ons', hint: 'Extra random Modifier + an additional Rogue Exile', wantGroups: [{ label: 'Extra random Modifier', ids: [941081] }, { label: 'Additional Rogue Exile', ids: [941093] }] },
      { id: 'tablet-ritual-any', group: 'Ritual', label: 'Any Ritual pick', hint: 'Any listed Ritual jackpot or support modifier', types: ['ritual'], wantGroups: [{ label: 'Ritual modifier', ids: [941099, 941100, 941044, 941096, 941094] }] },
      { id: 'tablet-ritual-jackpot', group: 'Ritual', label: 'Ritual Jackpot', hint: 'Allow rerolling Favours an additional time', types: ['ritual'], wantGroups: [{ label: 'Ritual jackpot', ids: [941099] }] },
      { id: 'tablet-ritual-jackpot-support', group: 'Ritual', label: 'Jackpot + support', hint: 'Reroll Favours jackpot + any Omens or Tribute modifier', types: ['ritual'], wantGroups: [{ label: 'Ritual jackpot', ids: [941099] }, { label: 'Omens / Tribute support', ids: [941100, 941044, 941096, 941094] }] },
      { id: 'tablet-ritual-omens-tribute', group: 'Ritual', label: 'Omens + Tribute', hint: 'Chance for Omens + any Tribute cost or gain modifier', types: ['ritual'], wantGroups: [{ label: 'Omens chance', ids: [941100] }, { label: 'Tribute support', ids: [941044, 941096, 941094] }] },
      { id: 'tablet-delirium-strong', group: 'Delirium', label: 'Any strong modifier', hint: 'Any listed Delirium reward, boss, rarity or effectiveness modifier', types: ['delirium'], wantGroups: [{ label: 'Delirium modifier', ids: [941029, 941050, 941046, 941051, 941115, 941092] }] },
      { id: 'tablet-delirium-combo', group: 'Delirium', label: 'Reward + support', hint: 'A reward modifier + boss, rarity or effectiveness', types: ['delirium'], wantGroups: [{ label: 'Delirium reward', ids: [941029, 941050, 941051] }, { label: 'Boss / rarity / effectiveness', ids: [941046, 941115, 941092] }] },
      { id: 'tablet-breach-strong', group: 'Breach', label: 'Any strong modifier', hint: 'Any listed Breach jackpot, synergy or quantity modifier', types: ['breach'], wantGroups: [{ label: 'Breach modifier', ids: [941105, 941009, 941115, 941028, 941021, 941026] }] },
      { id: 'tablet-breach-jackpot-support', group: 'Breach', label: 'Jackpot + support', hint: 'Unstable Breach jackpot + Rare Breach, effectiveness or rarity', types: ['breach'], wantGroups: [{ label: 'Breach jackpot', ids: [941105] }, { label: 'Breach support', ids: [941009, 941115, 941028] }] },
      { id: 'tablet-breach-quantity-pair', group: 'Breach', label: 'Hiveblood + Wombgifts', hint: 'Both quantity modifiers on the same tablet', types: ['breach'], wantGroups: [{ label: 'Hiveblood quantity', ids: [941021] }, { label: 'Wombgifts quantity', ids: [941026] }] },
      { id: 'tablet-temple-strong', group: 'Temple', label: 'Any strong modifier', hint: 'Any listed Temple crystal, Rare modifier or Vaal Beacon modifier', types: ['temple'], wantGroups: [{ label: 'Temple modifier', ids: [941003, 941116, 941109] }] },
      { id: 'tablet-temple-crystal-support', group: 'Temple', label: 'Crystal + support', hint: 'Additional Crystal chance + Rare Modifier or Vaal Beacon monster', types: ['temple'], wantGroups: [{ label: 'Temple crystal', ids: [941003] }, { label: 'Temple support', ids: [941116, 941109] }] },
      { id: 'tablet-abyss-strong', group: 'Abyss', label: 'Any strong modifier', hint: 'Any listed Abyss reward, depth, scaling or generic modifier', types: ['abyss'], wantGroups: [{ label: 'Abyss modifier', ids: [941032, 941110, 941115, 941028, 941083, 941092, 941091, 941004] }] },
      { id: 'tablet-abyss-rare-pair', group: 'Abyss', label: 'Rare pack combo', hint: 'Rare Monsters + Monster Rarity on the same tablet', types: ['abyss'], wantGroups: [{ label: 'Increased number of Rare Monsters', ids: [941092] }, { label: 'Increased Monster Rarity', ids: [941091] }] },
      { id: 'tablet-abyss-rare-package', group: 'Abyss', label: 'Rare pack + Abyss support', hint: 'Rare pack pair + any listed Abyss or generic support', types: ['abyss'], wantGroups: [{ label: 'Increased number of Rare Monsters', ids: [941092] }, { label: 'Increased Monster Rarity', ids: [941091] }, { label: 'Abyss / generic support', ids: [941032, 941110, 941115, 941028, 941083, 941004] }] },
      { id: 'tablet-expedition-strong', group: 'Expedition', label: 'Any strong modifier', hint: 'Any listed Expedition Runic, boss, rarity or rare-monster modifier', types: ['expedition'], wantGroups: [{ label: 'Expedition modifier', ids: [941059, 941107, 941055, 941116, 941115, 941028, 941091, 941092] }] },
      { id: 'tablet-expedition-runic-support', group: 'Expedition', label: 'Runic remnants + support', hint: 'Additional Runic Modifier + any listed Expedition or generic support', types: ['expedition'], wantGroups: [{ label: 'Additional Runic Modifier', ids: [941107] }, { label: 'Expedition / generic support', ids: [941059, 941055, 941116, 941115, 941028, 941091, 941092] }] },
      { id: 'tablet-expedition-boss', group: 'Expedition', label: 'Encased Boss + Rare Modifier', hint: 'Additional encased Boss + an additional Rare Modifier', types: ['expedition'], wantGroups: [{ label: 'Additional encased Boss', ids: [941055] }, { label: 'Additional Rare Modifier', ids: [941116] }] }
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
  },
  {
    id: 'vendor',
    label: 'Vendor search',
    description: 'Leveling vendor shopping list — stats, linked sockets/colours, with Any/All matching.',
    base: '',
    kind: 'vendor',
    sockets: true,
    coreFields: [
      { key: 'msMin', label: 'Movement Speed', pattern: '', after: '% increased movement speed', placeholder: 'e.g. 25' },
      { key: 'lifeMin', label: 'Maximum Life', pattern: '\\+', after: ' to maximum life', placeholder: 'e.g. 80' },
      { key: 'manaMin', label: 'Maximum Mana', pattern: '\\+', after: ' to maximum mana', placeholder: 'e.g. 80' },
      { key: 'spiritMin', label: 'Spirit', pattern: '\\+', after: ' to spirit', placeholder: 'e.g. 30' },
      { key: 'allLvlMin', label: '+ Level of all ... Skills (any)', pattern: '\\+', after: ' to level of all', placeholder: 'e.g. 2' },
      { key: 'spellLvlMin', label: '+ Level of all Spell Skills', pattern: '\\+', after: ' to level of all spell', placeholder: 'e.g. 2' },
      { key: 'minionLvlMin', label: '+ Level of all Minion Skills', pattern: '\\+', after: ' to level of all minion', placeholder: 'e.g. 2' },
      { key: 'meleeLvlMin', label: '+ Level of all Melee Skills', pattern: '\\+', after: ' to level of all melee', placeholder: 'e.g. 2' },
      { key: 'projLvlMin', label: '+ Level of all Projectile Skills', pattern: '\\+', after: ' to level of all projectile', placeholder: 'e.g. 2' },
      { key: 'fireMin', label: 'Fire Resistance', pattern: '\\+', after: '% to fire', placeholder: 'e.g. 30' },
      { key: 'coldMin', label: 'Cold Resistance', pattern: '\\+', after: '% to cold', placeholder: 'e.g. 30' },
      { key: 'lightMin', label: 'Lightning Resistance', pattern: '\\+', after: '% to lightning', placeholder: 'e.g. 30' },
      { key: 'chaosMin', label: 'Chaos Resistance', pattern: '\\+', after: '% to chaos', placeholder: 'e.g. 15' },
      { key: 'allresMin', label: 'All Elemental Resistances', pattern: '\\+', after: '% to all elemental', placeholder: 'e.g. 10' },
      { key: 'physMin', label: 'Increased Physical Damage', pattern: '', after: '% increased physical damage', placeholder: 'e.g. 80' },
      { key: 'aspdMin', label: 'Attack Speed', pattern: '', after: '% increased attack speed', placeholder: 'e.g. 10' },
      { key: 'cspdMin', label: 'Cast Speed', pattern: '', after: '% increased cast speed', placeholder: 'e.g. 10' },
      { key: 'critMin', label: 'Critical Hit Chance', pattern: '', after: '% increased critical hit chance', placeholder: 'e.g. 25' },
      { key: 'spellMin', label: 'Spell Damage', pattern: '', after: '% increased spell damage', placeholder: 'e.g. 50' },
      { key: 'rarityMin', label: 'Rarity of Items found', pattern: '', after: '% increased rarity of items', placeholder: 'e.g. 15' },
      { key: 'attrMin', label: '+ Strength / Dexterity / Intelligence', pattern: '\\+', after: ' to (strength|dexterity|intelligence|all attributes)', placeholder: 'e.g. 20' }
    ],
    presets: [
      {
        id: 'boots',
        label: 'Leveling boots',
        hint: '25%+ MS, 70+ life, 25%+ fire/cold/lightning res',
        mode: 'all',
        core: { msMin: '25', lifeMin: '70', fireMin: '25', coldMin: '25', lightMin: '25' }
      },
      {
        id: 'caster',
        label: 'Caster weapon',
        hint: '+2 spell skills, 50%+ spell damage, 10%+ cast speed',
        mode: 'all',
        core: { spellLvlMin: '2', spellMin: '50', cspdMin: '10' }
      }
    ]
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
    quickAvoid: true,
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
      },
      { key: 'moreMapsMin', label: 'More Maps', pattern: 'More Maps: \\+', suffix: '%', placeholder: 'e.g. 25' },
      { key: 'moreCurrencyMin', label: 'More Currency', pattern: 'More Currency: \\+', suffix: '%', placeholder: 'e.g. 25' },
      { key: 'moreScarabsMin', label: 'More Scarabs', pattern: 'More Scarabs: \\+', suffix: '%', placeholder: 'e.g. 25' },
      { key: 'convertsScarabMin', label: 'Converts to Scarab', pattern: 'scarab:?\\s*', suffix: '%', placeholder: 'e.g. 5' },
      { key: 'convertsUniqueMapMin', label: 'Converts to Unique Map', pattern: 'unique map:?\\s*', suffix: '%', placeholder: 'e.g. 5' },
      { key: 'convertsConquerorMin', label: 'Converts to Conqueror Map', pattern: 'conqueror map:?\\s*', suffix: '%', placeholder: 'e.g. 5' },
      { key: 'convertsShaperMin', label: 'Converts to Shaper Map', pattern: 'shaper map:?\\s*', suffix: '%', placeholder: 'e.g. 5' },
      { key: 'convertsElderMin', label: 'Converts to Elder Map', pattern: 'elder map:?\\s*', suffix: '%', placeholder: 'e.g. 5' }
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
        hint: 'Rare maps with Delirious players or Delirium rewards',
        core: { rare: true },
        want: ['Players in Area are']
      },
      {
        id: 'wildwood',
        label: 'Wildwood maps',
        hint: 'Rare maps with the Viridian Wildwood',
        core: { rare: true },
        want: ['Viridian Wildwood']
      },
      {
        id: 'safe',
        label: 'Safe juicy maps',
        hint: 'Rare 50%+ rarity / 20%+ pack, hides thorns, no-regen, aura effect and recovery',
        core: { rare: true, rarityMin: '50', packMin: '20' },
        avoid: ['Thorns reflecting', 'cannot Regenerate', 'less Recovery Rate of Life', 'effect of Non-Curse Auras']
      },
      {
        id: 'nightmare',
        label: 'Nightmare / T17 maps',
        hint: 'Rare Nightmare maps (Nightmare Map base, incl. T17-only mods)',
        core: { rare: true, nightmare: true, baseToggle: false }
      }
    ]
  },
  {
    id: 'logbook',
    label: 'Expedition Logbooks',
    description: 'Filter PoE1 Expedition Logbooks by area level, quantity/rarity/pack, faction, boss guarantees and implicit rolls; avoid dangerous explicit map mods.',
    base: 'Expedition Logbook',
    kind: 'logbook',
    affixKinds: ['logbook'],
    quickAvoid: true,
    coreFields: [
      { key: 'areaMin', label: 'Area level', pattern: 'Area Level:?\\s*', suffix: '', placeholder: 'e.g. 80' },
      { key: 'quantityMin', label: 'Item Quantity', pattern: 'Item Quantity: \\+', suffix: '%', placeholder: 'e.g. 15' },
      { key: 'rarityMin', label: 'Item Rarity', pattern: 'Item Rarity: \\+', suffix: '%', placeholder: 'e.g. 10' },
      { key: 'packMin', label: 'Pack size', pattern: 'Monster Pack Size: \\+', suffix: '%', placeholder: 'e.g. 5' },
      {
        key: 'explosiveRadiusMin',
        label: 'Explosive Radius',
        pattern: '',
        after: '% increased Explosive Radius',
        placeholder: 'e.g. 30'
      },
      {
        key: 'explosivesMin',
        label: 'Number of Explosives',
        pattern: '',
        after: '% increased number of Explosives',
        placeholder: 'e.g. 25'
      },
      {
        key: 'artifactsMin',
        label: 'Artifact quantity',
        pattern: '',
        after: '% increased quantity of Artifacts dropped',
        placeholder: 'e.g. 25'
      },
      {
        key: 'remnantsMin',
        label: 'Remnants',
        pattern: 'Area contains ',
        after: '% increased number of Remnants',
        placeholder: 'e.g. 25'
      },
      {
        key: 'monsterMarkersMin',
        label: 'Monster Markers',
        pattern: 'Area contains ',
        after: '% increased number of Monster Markers',
        placeholder: 'e.g. 25'
      },
      {
        key: 'chestMarkersMin',
        label: 'Chest Markers',
        pattern: 'Area contains ',
        after: ' additional Chest Markers',
        placeholder: 'e.g. 10'
      },
      {
        key: 'placementRangeMin',
        label: 'Explosive Placement Range',
        pattern: '',
        after: '% increased Explosive Placement Range',
        placeholder: 'e.g. 30'
      },
      {
        key: 'surpassingMin',
        label: 'Remnant suffix chance',
        pattern: '\\+?',
        after: '% Surpassing Chance for Remnants',
        placeholder: 'e.g. 20'
      }
    ],
    presets: [
      { id: 'highlevel', label: 'High area level', hint: 'Area level 80+', core: { areaMin: '80' } },
      { id: 'maxlevel', label: 'Area level 83', hint: 'Maximum logbook area level', core: { areaMin: '83' } },
      {
        id: 'juicy',
        label: 'Juicy properties',
        hint: '15%+ quantity, 10%+ rarity, 5%+ pack size',
        core: { quantityMin: '15', rarityMin: '10', packMin: '5' }
      },
      {
        id: 'explosive',
        label: 'Explosive radius 30%+',
        hint: 'High Explosive Radius roll',
        core: { explosiveRadiusMin: '30' }
      },
      {
        id: 'artifacts',
        label: 'Artifacts 25%+',
        hint: 'High Artifact quantity roll',
        core: { artifactsMin: '25' }
      },
      {
        id: 'boss',
        label: 'Boss guarantee',
        hint: 'Any of Medved, Vorana, Uhtred or Olroth',
        core: {},
        want: ['Medved', 'Vorana', 'Uhtred', 'Olroth'],
        mode: 'any'
      },
      {
        id: 'druids',
        label: 'Druids (Medved)',
        hint: 'Druids of the Broken Circle faction',
        core: { rare: true },
        types: ['druids']
      },
      {
        id: 'black_scythe',
        label: 'Black Scythe (Vorana)',
        hint: 'Black Scythe Mercenaries faction',
        core: { rare: true },
        types: ['black_scythe']
      },
      {
        id: 'order',
        label: 'Order (Uhtred)',
        hint: 'Order of the Chalice faction',
        core: { rare: true },
        types: ['order']
      },
      {
        id: 'knights',
        label: 'Knights (Olroth)',
        hint: 'Knights of the Sun faction',
        core: { rare: true },
        types: ['knights']
      }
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
    id: 'heist',
    label: 'Heist Contracts',
    description: 'Heist Contracts and Blueprints — thresholds, rogue job levels, targets and Want/Avoid modifiers.',
    base: '',
    kind: 'heist',
    quickAvoid: true,
    coreFields: [
      { key: 'areaMin', label: 'Area level', pattern: 'Area Level:?\\s*', suffix: '', placeholder: 'e.g. 83' },
      { key: 'quantityMin', label: 'Item Quantity', pattern: 'Item Quantity: \\+', suffix: '%', placeholder: 'e.g. 20' },
      { key: 'rarityMin', label: 'Item Rarity', pattern: 'Item Rarity: \\+', suffix: '%', placeholder: 'e.g. 10' },
      { key: 'alertMin', label: 'Alert Level Reduction', pattern: 'Alert Level Reduction: \\+', suffix: '%', placeholder: 'e.g. 10' },
      { key: 'lockdownMin', label: 'Time Before Lockdown', pattern: 'Time Before Lockdown: \\+', suffix: '%', placeholder: 'e.g. 10' },
      { key: 'jobLockpicking', label: 'Lockpicking level', pattern: 'Lockpicking \\(Level ', suffix: '\\)', placeholder: 'e.g. 4' },
      { key: 'jobBruteForce', label: 'Brute Force level', pattern: 'Brute Force \\(Level ', suffix: '\\)', placeholder: 'e.g. 4' },
      { key: 'jobPerception', label: 'Perception level', pattern: 'Perception \\(Level ', suffix: '\\)', placeholder: 'e.g. 4' },
      { key: 'jobDemolition', label: 'Demolition level', pattern: 'Demolition \\(Level ', suffix: '\\)', placeholder: 'e.g. 4' },
      { key: 'jobCounterThaumaturgy', label: 'Counter-Thaumaturgy level', pattern: 'Counter-Thaumaturgy \\(Level ', suffix: '\\)', placeholder: 'e.g. 4' },
      { key: 'jobTrapDisarmament', label: 'Trap Disarmament level', pattern: 'Trap Disarmament \\(Level ', suffix: '\\)', placeholder: 'e.g. 4' },
      { key: 'jobAgility', label: 'Agility level', pattern: 'Agility \\(Level ', suffix: '\\)', placeholder: 'e.g. 4' },
      { key: 'jobDeception', label: 'Deception level', pattern: 'Deception \\(Level ', suffix: '\\)', placeholder: 'e.g. 4' },
      { key: 'jobEngineering', label: 'Engineering level', pattern: 'Engineering \\(Level ', suffix: '\\)', placeholder: 'e.g. 4' }
    ],
    coreFlags: [
      { key: 'targetPrecious', label: 'Precious or Priceless target', pattern: '(precious|priceless)' },
      { key: 'targetPriceless', label: 'Priceless target', pattern: 'priceless' }
    ],
    presets: [
      { id: 'contracts', label: 'Contracts', hint: 'Contract item base', core: { base: 'Contract', baseToggle: true } },
      { id: 'blueprints', label: 'Blueprints', hint: 'Blueprint item base', core: { base: 'Blueprint', baseToggle: true } },
      {
        id: 'top',
        label: 'Top-tier contracts',
        hint: 'Area level 83, 20%+ quantity, 10%+ rarity',
        core: { areaMin: '83', quantityMin: '20', rarityMin: '10' }
      }
    ]
  },
  {
    id: 'vendor',
    label: 'Vendor search',
    description: 'Leveling vendor shopping list — stats, linked sockets/colours, with Any/All matching.',
    base: '',
    kind: 'vendor',
    sockets: true,
    coreFields: [
      { key: 'msMin', label: 'Movement Speed', pattern: '', after: '% increased movement speed', placeholder: 'e.g. 25' },
      { key: 'lifeMin', label: 'Maximum Life', pattern: '\\+', after: ' to maximum life', placeholder: 'e.g. 80' },
      { key: 'manaMin', label: 'Maximum Mana', pattern: '\\+', after: ' to maximum mana', placeholder: 'e.g. 80' },
      { key: 'esMin', label: 'Maximum Energy Shield', pattern: '\\+', after: ' to maximum energy', placeholder: 'e.g. 40' },
      { key: 'fireMin', label: 'Fire Resistance', pattern: '\\+', after: '% to fire', placeholder: 'e.g. 30' },
      { key: 'coldMin', label: 'Cold Resistance', pattern: '\\+', after: '% to (cold|fire and cold)', placeholder: 'e.g. 30' },
      { key: 'lightMin', label: 'Lightning Resistance', pattern: '\\+', after: '% to (lightning|\\w+ and lightning)', placeholder: 'e.g. 30' },
      { key: 'allresMin', label: 'All Elemental Resistances', pattern: '\\+', after: '% to all ele', placeholder: 'e.g. 10' },
      { key: 'chaosMin', label: 'Chaos Resistance', pattern: '\\+', after: '% to chaos res', placeholder: 'e.g. 15' },
      { key: 'strMin', label: 'Strength', pattern: '\\+', after: ' to strength', placeholder: 'e.g. 20' },
      { key: 'dexMin', label: 'Dexterity', pattern: '\\+', after: ' to dexterity', placeholder: 'e.g. 20' },
      { key: 'intMin', label: 'Intelligence', pattern: '\\+', after: ' to intelligence', placeholder: 'e.g. 20' },
      { key: 'physMin', label: 'Increased Physical Damage', pattern: '', after: '% increased physical damage', placeholder: 'e.g. 80' },
      { key: 'aspdMin', label: 'Attack Speed', pattern: '', after: '% increased attack speed', placeholder: 'e.g. 10' },
      { key: 'spellMin', label: 'Spell Damage', pattern: '', after: '% increased spell damage', placeholder: 'e.g. 50' },
      { key: 'cspdMin', label: 'Cast Speed', pattern: '', after: '% increased cast speed', placeholder: 'e.g. 10' },
      { key: 'gemsMin', label: '+ Level of Socketed Gems', pattern: '\\+', after: ' to level of socketed gems', placeholder: 'e.g. 1' },
      { key: 'spellgemsMin', label: '+ Level of Spell Skill Gems', pattern: '\\+', after: ' to level of all.*spell', placeholder: 'e.g. 1' },
      { key: 'minionMin', label: '+ Level of Minion Gems', pattern: '\\+', after: ' to level of all minion', placeholder: 'e.g. 1' }
    ],
    coreFlags: [
      { key: 'addsPhys', label: 'Adds Physical Damage', pattern: 'adds \\d+ to \\d+ physical' },
      { key: 'addsFire', label: 'Adds Fire Damage', pattern: 'adds \\d+ to \\d+ fire' },
      { key: 'addsCold', label: 'Adds Cold Damage', pattern: 'adds \\d+ to \\d+ cold' },
      { key: 'addsLight', label: 'Adds Lightning Damage', pattern: 'adds \\d+ to \\d+ lightning' }
    ],
    presets: [
      {
        id: 'boots',
        label: 'Leveling boots',
        hint: '25%+ MS, 70+ life, 25%+ fire/cold/lightning res',
        mode: 'all',
        core: { msMin: '25', lifeMin: '70', fireMin: '25', coldMin: '25', lightMin: '25' }
      },
      {
        id: 'weapon',
        label: 'Leveling weapon',
        hint: '80%+ physical damage and +1 socketed gems',
        mode: 'all',
        core: { physMin: '80', gemsMin: '1' }
      }
    ]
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

function permutations(letters) {
  if (letters.length <= 1) return [letters.slice()];
  const seen = {};
  const out = [];
  letters.forEach((letter, index) => {
    if (seen[letter]) return;
    seen[letter] = true;
    const rest = letters.slice(0, index).concat(letters.slice(index + 1));
    permutations(rest).forEach((permutation) => out.push([letter].concat(permutation)));
  });
  return out;
}

/** Linked-socket search term, matching the online builder's colour-order logic. */
export function socketPattern(sockets) {
  if (!sockets) return null;
  const links = Math.max(0, Math.min(6, Number(sockets.links) || 0));
  const letters = [];
  for (const colour of ['r', 'g', 'b']) {
    const count = Math.max(0, Math.min(6, Number(sockets[colour]) || 0));
    for (let index = 0; index < count; index += 1) letters.push(colour);
  }
  const size = Math.max(links, letters.length);
  if (size < 2 && !letters.length) return null;
  if (size < 2) return `sockets:.*${letters[0]}`;
  while (letters.length < size) letters.push(size === 2 ? '[rgbwa]' : '.');
  return permutations(letters)
    .map((entry) => entry.join('-'))
    .join('|');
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
  if (active.kind === 'logbook' && state.types && state.types.size) {
    const factions = LOGBOOK_FACTIONS.filter(([key]) => state.types.has(key)).map(([, , pattern]) => pattern);
    if (factions.length) parts.push(quote(factions.length === 1 ? factions[0] : `(${factions.join('|')})`));
  }
  const fieldTerms = [];
  for (const field of active.coreFields || []) {
    const number = rangePattern(core[field.key]);
    if (!number) continue;
    fieldTerms.push(`${field.pattern || ''}${number}${field.after || field.suffix || ''}`);
  }
  for (const flag of active.coreFlags || []) {
    if (core[flag.key]) fieldTerms.push(flag.pattern);
  }
  const socketTerm = active.sockets ? socketPattern(state.sockets) : null;
  if (active.kind === 'vendor') {
    // Vendor stats follow the Any/All mode; sockets are always an extra AND term.
    if (fieldTerms.length) {
      if (state.mode === 'all') parts.push(...fieldTerms.map(quote));
      else parts.push(quote(fieldTerms.join('|')));
    }
    if (socketTerm) parts.push(quote(socketTerm));
  } else {
    for (const term of fieldTerms) parts.push(quote(term));
    if (socketTerm) parts.push(quote(socketTerm));
  }
  if (core.nightmare) parts.push(quote('Nightmare Map'));
  if (core.delirious) parts.push(quote('delir'));
  if (core.corrupted && !core.uncorrupted) parts.push(quote('corr'));
  if (core.uncorrupted && !core.corrupted) parts.push(quote('!corr'));
  if (core.unidentified) parts.push(quote('unid'));
  if (core.blighted) parts.push(quote('blight'));
  if (core.ravaged) parts.push(quote('ravaged'));
  void gameProfile;
  return parts;
}

/**
 * Return the wanted-token groups that define the AND-of-OR match.
 *
 * Every group is a quoted alternation: satisfying any one of its modifiers is
 * enough, while every group has to be satisfied. Flat Any/All usage stays the
 * legacy one-group-or-singletons form. Templates set `state.affixGroups` to a
 * list of {label, ids}; manually wanted tokens outside those groups are added
 * as required singleton groups rather than being silently omitted.
 */
export function wantedAffixGroups(state) {
  const wanted = [...state.affixes.keys()];
  if (!wanted.length) return [];
  const wantedSet = new Set(wanted);
  const covered = new Set();
  const explicit = [];
  if (Array.isArray(state.affixGroups)) {
    for (let rawIndex = 0; rawIndex < state.affixGroups.length; rawIndex += 1) {
      const entry = state.affixGroups[rawIndex];
      const rawIds = Array.isArray(entry) ? entry : entry?.ids || entry?.tokens || entry?.affixes || [];
      const ids = [];
      for (const rawId of rawIds) {
        const id = Number(rawId);
        if (!wantedSet.has(id) || covered.has(id) || ids.includes(id)) continue;
        ids.push(id);
      }
      if (!ids.length) continue;
      ids.forEach((id) => covered.add(id));
      explicit.push({
        label: String((!Array.isArray(entry) && entry?.label) || (ids.length > 1 ? 'Any of these' : 'Required modifier')),
        ids,
        index: rawIndex,
        role: (!Array.isArray(entry) && entry?.role === 'any') || (!entry?.role && rawIds.length > 1) ? 'any' : 'required',
        explicit: true
      });
    }
  }
  if (explicit.length) {
    for (const id of wanted) {
      if (!covered.has(id)) explicit.push({ label: 'Also required', ids: [id], index: -1, role: 'required', explicit: true });
    }
    return explicit;
  }
  if (state.mode === 'all') return wanted.map((id) => ({ label: '', ids: [id], role: 'required', explicit: false }));
  return [{ label: '', ids: wanted, role: 'any', explicit: false }];
}

export function generateAffixRegex({ state, affixTokens = [] }) {
  const byId = new Map(affixTokens.map((token) => [token.id, token]));
  const groups = wantedAffixGroups(state)
    .map((group) => ({
      ...group,
      regexes: [...new Set(group.ids.map((id) => byId.get(id)?.regex).filter(Boolean))]
    }))
    .filter((group) => group.regexes.length);
  if (!groups.length) return null;
  return groups.map((group) => quote(group.regexes.join('|')));
}

export function generateAvoidRegex({ state, affixTokens = [] }) {
  if (!state.avoid || !state.avoid.size) return null;
  const selected = affixTokens.filter((token) => state.avoid.has(token.id));
  if (!selected.length) return null;
  // A leading ! hides an item matching any alternative in the quoted term.
  return quote(`!${selected.map((token) => token.regex).join('|')}`);
}

export const CATEGORY_PROFILES = [
  { profile: 'poe2', categories: POE2_CATEGORIES },
  { profile: 'poe1', categories: POE1_CATEGORIES }
];

/* -------------------------------------------------------------------------
 * Saved-regex recognition (builder inverse)
 *
 * The builder emits space-separated quoted terms. This inverse parser
 * recognises the builder's own output (and close manual variants) so a saved
 * regex can be reopened with its settings. Anything it cannot map is kept as
 * an untouched extra term so saving never silently drops part of the regex.
 * ---------------------------------------------------------------------- */

const FIELD_INDEX_CACHE = new WeakMap();
let minPatternValues = null;

function normalizeRegexText(value) {
  return String(value ?? '').trim();
}

function tokenizeRegexTerms(regex) {
  const text = String(regex ?? '');
  const terms = [];
  let index = 0;
  while (index < text.length) {
    while (index < text.length && /\s/.test(text[index])) index += 1;
    if (index >= text.length) break;
    if (text[index] === '"') {
      let cursor = index + 1;
      let value = '';
      let closed = false;
      while (cursor < text.length) {
        const char = text[cursor];
        if (char === '\\' && cursor + 1 < text.length) {
          value += char + text[cursor + 1];
          cursor += 2;
          continue;
        }
        if (char === '"') {
          closed = true;
          cursor += 1;
          break;
        }
        value += char;
        cursor += 1;
      }
      if (closed) {
        terms.push({ type: 'quoted', raw: text.slice(index, cursor), value });
        index = cursor;
        continue;
      }
      const raw = text.slice(index).trim();
      if (raw) terms.push({ type: 'raw', raw });
      break;
    }
    let cursor = index;
    while (cursor < text.length && !/\s/.test(text[cursor])) cursor += 1;
    const raw = text.slice(index, cursor);
    if (raw) terms.push({ type: 'raw', raw });
    index = cursor;
  }
  return terms;
}

/** Split on `|` only at the top level, leaving groups, classes and escapes. */
function splitTopLevelAlternation(value) {
  const parts = [];
  let current = '';
  let depth = 0;
  let inClass = false;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === '\\' && index + 1 < value.length) {
      current += char + value[index + 1];
      index += 1;
      continue;
    }
    if (char === '[') inClass = true;
    else if (char === ']') inClass = false;
    else if (!inClass && char === '(') depth += 1;
    else if (!inClass && char === ')') depth = Math.max(0, depth - 1);
    else if (!inClass && depth === 0 && char === '|') {
      parts.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts;
}

function minPatternMap() {
  if (!minPatternValues) {
    minPatternValues = new Map();
    for (let value = 0; value <= 999; value += 1) {
      const pattern = minNumberPattern(value);
      if (!minPatternValues.has(pattern)) minPatternValues.set(pattern, value);
    }
  }
  return minPatternValues;
}

function boundedPatternRange(pattern, low, high) {
  let matcher;
  try {
    matcher = new RegExp(`^(?:${pattern})$`, 'i');
  } catch {
    return null;
  }
  const matches = [];
  for (let value = low; value <= high; value += 1) {
    if (matcher.test(String(value))) matches.push(value);
  }
  if (!matches.length || matches.length >= high - low + 1) return null;
  return { min: matches[0], max: matches[matches.length - 1], count: matches.length };
}

function fieldCandidateIndex(active) {
  if (FIELD_INDEX_CACHE.has(active)) return FIELD_INDEX_CACHE.get(active);
  const index = new Map();
  for (const field of active.coreFields || []) {
    const prefix = field.pattern || '';
    const suffix = field.after || field.suffix || '';
    for (let value = 0; value <= 999; value += 1) {
      const term = `${prefix}${minNumberPattern(value)}${suffix}`;
      if (!index.has(term)) index.set(term, { key: field.key, value });
    }
  }
  FIELD_INDEX_CACHE.set(active, index);
  return index;
}

function matchCoreFieldTerm(term, active, core, { allowJoined = false } = {}) {
  const index = fieldCandidateIndex(active);
  const direct = index.get(term);
  if (direct) {
    core[direct.key] = String(direct.value);
    return { count: 1, joined: false };
  }
  if (!allowJoined) return null;
  const parts = splitTopLevelAlternation(term);
  if (parts.length < 2) return null;
  const matches = parts.map((part) => index.get(part.trim()));
  if (!matches.every(Boolean)) return null;
  for (const match of matches) core[match.key] = String(match.value);
  return { count: parts.length, joined: true };
}

function matchVendorJoinedTerm(term, active, core) {
  const parts = splitTopLevelAlternation(term);
  if (parts.length < 2) return null;
  const index = fieldCandidateIndex(active);
  let count = 0;
  for (const rawPart of parts) {
    const part = rawPart.trim();
    const field = index.get(part);
    if (field) {
      core[field.key] = String(field.value);
      count += 1;
      continue;
    }
    const flag = (active.coreFlags || []).find((entry) => entry.pattern === part);
    if (flag) {
      core[flag.key] = true;
      count += 1;
      continue;
    }
    return null;
  }
  return count ? { count, joined: true } : null;
}

function parseRarityTerm(term, core) {
  let match = /^y:\s*\(?([nmr|]+)\)?$/i.exec(term);
  if (match) {
    const letters = match[1].toLowerCase().replace(/\|/g, '');
    if (!/^[nmr]+$/.test(letters)) return false;
    core.normal = letters.includes('n');
    core.magic = letters.includes('m');
    core.rare = letters.includes('r');
    return true;
  }
  match = /^rarity:\s*(.+)$/i.exec(term);
  if (match) {
    const body = match[1].trim().replace(/^\(|\)$/g, '');
    const words = body.split('|').map((word) => word.trim().toLowerCase());
    if (!words.length || !words.every((word) => ['normal', 'magic', 'rare'].includes(word))) return false;
    core.normal = words.includes('normal');
    core.magic = words.includes('magic');
    core.rare = words.includes('rare');
    return true;
  }
  return false;
}

function parseTierTerm(term, active, core) {
  let pattern = '';
  if (active.kind === 'waystone') {
    const match = /^er (.+)\\\)$/.exec(term);
    if (!match) return false;
    pattern = match[1];
  } else if (active.kind === 'map') {
    const match = /^Map \\\(Tier (.+)\\\)$/.exec(term);
    if (!match) return false;
    pattern = match[1];
  } else {
    return false;
  }
  const range = boundedPatternRange(pattern, 1, 16);
  if (!range) return false;
  core.tierMin = String(range.min);
  core.tierMax = String(range.max);
  return true;
}

function parseRevivesTerm(term, active, core) {
  if (active.kind !== 'waystone') return false;
  const match = /^le: (.+)$/.exec(term);
  if (!match) return false;
  const range = boundedPatternRange(match[1], 0, 6);
  if (!range) return false;
  core.revivesMin = String(range.min);
  core.revivesMax = String(range.max);
  return true;
}

function parseTabletTerm(term, active, core, types) {
  if (active.kind !== 'tablet') return false;
  if (/\s+us$/.test(term)) {
    const pattern = term.replace(/\s+us$/, '');
    const exact = minPatternMap().get(pattern);
    if (exact !== undefined) {
      core.usesMin = String(exact);
      return true;
    }
    const range = boundedPatternRange(pattern, 0, 999);
    if (range) {
      core.usesMin = String(range.min);
      return true;
    }
    return false;
  }
  const raw = term.startsWith('(') && term.endsWith(')') ? term.slice(1, -1) : term;
  const parts = raw.split('|');
  const keys = [];
  for (const part of parts) {
    const found = TABLET_TYPES.find(([, , pattern]) => pattern === part.trim());
    if (!found) return false;
    keys.push(found[0]);
  }
  if (!keys.length) return false;
  for (const key of keys) types.add(key);
  return true;
}

function parseLogbookFactionTerm(term, active, types) {
  if (active.kind !== 'logbook') return false;
  const raw = term.startsWith('(') && term.endsWith(')') ? term.slice(1, -1) : term;
  const parts = raw.split('|');
  const keys = [];
  for (const part of parts) {
    const found = LOGBOOK_FACTIONS.find(([, , pattern]) => pattern === part.trim());
    if (!found) return false;
    keys.push(found[0]);
  }
  if (!keys.length) return false;
  for (const key of keys) types.add(key);
  return true;
}

function parseFlagTerm(term, active, core) {
  if (term === 'corr') {
    core.corrupted = true;
    return true;
  }
  if (term === '!corr') {
    core.uncorrupted = true;
    return true;
  }
  if (term === 'unid') {
    core.unidentified = true;
    return true;
  }
  if (term === 'blight') {
    core.blighted = true;
    return true;
  }
  if (term === 'ravaged') {
    core.ravaged = true;
    return true;
  }
  if (term === 'delir') {
    core.delirious = true;
    return true;
  }
  if (term === 'Nightmare Map') {
    core.nightmare = true;
    return true;
  }
  for (const flag of active.coreFlags || []) {
    if (term === flag.pattern) {
      core[flag.key] = true;
      return true;
    }
  }
  return false;
}

function parseSocketTerm(term, active, sockets) {
  if (!active.sockets) return false;
  if (term.startsWith('sockets:.*')) {
    const colour = term.slice('sockets:.*'.length);
    if (!/^[rgb]$/.test(colour)) return false;
    const candidate = { links: 0, r: colour === 'r' ? 1 : 0, g: colour === 'g' ? 1 : 0, b: colour === 'b' ? 1 : 0 };
    if (socketPattern(candidate) !== term) return false;
    Object.assign(sockets, candidate);
    return true;
  }
  const parts = term.split('|');
  const chars = parts[0].split('-');
  if (chars.length < 2) return false;
  const allowed = /^(?:\[rgbwa\]|[rgb.])$/;
  if (!chars.every((char) => allowed.test(char))) return false;
  if (!parts.every((part) => part.split('-').length === chars.length)) return false;
  let r = 0;
  let g = 0;
  let b = 0;
  for (const char of chars) {
    if (char === 'r') r += 1;
    else if (char === 'g') g += 1;
    else if (char === 'b') b += 1;
  }
  const candidate = { links: chars.length, r, g, b };
  if (socketPattern(candidate) !== term) return false;
  Object.assign(sockets, candidate);
  return true;
}

function parseAffixTerm(term, affixTokens, state, kind) {
  if (!affixTokens.length) return null;
  const byRegex = new Map(affixTokens.map((token) => [token.regex, token]));
  const body = kind === 'avoid' ? term.slice(1) : term;
  const parts = body.split('|');
  const tokens = [];
  for (const part of parts) {
    const token = byRegex.get(part);
    if (!token) return null;
    tokens.push(token);
  }
  if (!tokens.length) return null;
  for (const token of tokens) {
    if (kind === 'avoid') {
      state.avoid.set(token.id, true);
      state.affixes.delete(token.id);
    } else {
      state.affixes.set(token.id, true);
      state.avoid.delete(token.id);
    }
  }
  return { count: tokens.length, joined: tokens.length > 1, ids: tokens.map((token) => token.id) };
}

function knownBaseValue(value, active, profiles) {
  if (!value) return false;
  if (active.base && (value === active.base || value.startsWith(active.base))) return true;
  for (const entry of profiles || []) {
    for (const category of entry.categories || []) {
      if (category.base && (value === category.base || value.startsWith(category.base))) return true;
    }
  }
  return false;
}

function literalBaseValue(value) {
  if (!value || value.length > 80) return false;
  const unescaped = value.replace(/\\./g, '');
  return Boolean(unescaped) && !/[|*+?[\]()%^$]/.test(unescaped);
}

export function parseRegexForCategory({
  regex,
  active,
  profiles = CATEGORY_PROFILES,
  affixTokens = [],
  gameProfile = 'poe2'
}) {
  const terms = tokenizeRegexTerms(regex);
  const core = {
    normal: false,
    magic: false,
    rare: false,
    corrupted: false,
    uncorrupted: false,
    delirious: false,
    unidentified: false,
    blighted: false,
    ravaged: false,
    base: active.base,
    baseToggle: false
  };
  const state = {
    category: active.id,
    core,
    types: new Set(),
    affixes: new Map(),
    affixGroups: [],
    avoid: new Map(),
    hideT17: false,
    sockets: { links: 0, r: 0, g: 0, b: 0 },
    affixSearch: '',
    mode: 'any',
    custom: '',
    extraRaw: []
  };
  let recognized = 0;
  let baseParsed = false;
  let baseKnown = false;
  let baseMatchesActive = false;
  let wantedTerms = 0;
  let wantedJoined = false;
  let fieldTerms = 0;
  let flagTerms = 0;
  let joinedFieldTerms = false;
  const wantedGroups = [];
  const unmatched = [];
  let quotedIndex = 0;

  for (const term of terms) {
    if (term.type !== 'quoted') {
      unmatched.push(term.raw);
      continue;
    }
    const value = term.value;
    const isFirstQuoted = quotedIndex === 0;
    quotedIndex += 1;
    let matched = false;

    if (isFirstQuoted && knownBaseValue(value, active, profiles)) {
      core.base = value;
      core.baseToggle = true;
      baseParsed = true;
      baseKnown = true;
      baseMatchesActive = Boolean(active.base && (value === active.base || value.startsWith(active.base)));
      matched = true;
    } else if (parseFlagTerm(value, active, core)) {
      matched = true;
      if (active.kind === 'vendor') flagTerms += 1;
    } else if (parseRarityTerm(value, core)) {
      matched = true;
    } else if (parseTierTerm(value, active, core)) {
      matched = true;
    } else if (parseRevivesTerm(value, active, core)) {
      matched = true;
    } else if (parseTabletTerm(value, active, core, state.types)) {
      matched = true;
    } else if (parseLogbookFactionTerm(value, active, state.types)) {
      matched = true;
    } else {
      const field = matchCoreFieldTerm(value, active, core, { allowJoined: active.kind === 'vendor' });
      if (field) {
        matched = true;
        fieldTerms += field.count;
        if (field.joined) joinedFieldTerms = true;
      }
    }
    if (!matched && active.kind === 'vendor') {
      const joined = matchVendorJoinedTerm(value, active, core);
      if (joined) {
        matched = true;
        fieldTerms += joined.count;
        joinedFieldTerms = true;
      }
    }
    if (!matched && parseSocketTerm(value, active, state.sockets)) matched = true;
    if (!matched && value.startsWith('!')) {
      const avoid = parseAffixTerm(value, affixTokens, state, 'avoid');
      if (avoid) matched = true;
    }
    if (!matched) {
      const wanted = parseAffixTerm(value, affixTokens, state, 'want');
      if (wanted) {
        matched = true;
        wantedTerms += 1;
        if (wanted.joined) wantedJoined = true;
        wantedGroups.push({ ids: wanted.ids, joined: wanted.joined });
      }
    }
    if (!matched && isFirstQuoted && !baseParsed && literalBaseValue(value)) {
      core.base = value;
      core.baseToggle = true;
      baseParsed = true;
      baseMatchesActive = Boolean(active.base && (value === active.base || value.startsWith(active.base)));
      matched = true;
    }
    if (matched) {
      recognized += 1;
    } else {
      unmatched.push(term.raw);
    }
  }

  if (active.kind === 'vendor') {
    if (joinedFieldTerms) state.mode = 'any';
    else if (fieldTerms + flagTerms >= 2) state.mode = 'all';
    else state.mode = 'any';
  } else if (wantedJoined) {
    if (wantedGroups.length > 1) state.affixGroups = wantedGroups.map((group) => ({ label: '', ids: group.ids.slice(), role: group.joined ? 'any' : 'required' }));
    state.mode = 'any';
  } else if (wantedTerms >= 2) {
    state.mode = 'all';
  } else {
    state.mode = 'any';
  }

  if (unmatched.length === 1 && /^"/.test(unmatched[0])) {
    const inner = unmatched[0].slice(1, -1);
    if (!inner.includes('"')) {
      state.custom = inner;
      unmatched.length = 0;
    }
  }
  state.extraRaw = unmatched.slice();

  const rebuilt = buildRegex({
    active,
    state,
    affixTokens,
    gameProfile
  });
  const exact = normalizeRegexText(rebuilt) === normalizeRegexText(regex);
  return {
    categoryId: active.id,
    state,
    exact,
    recognized,
    baseParsed,
    baseKnown,
    baseMatchesActive,
    termCount: terms.length,
    extraRaw: state.extraRaw
  };
}

export function parseSavedRegex({
  regex,
  profiles = CATEGORY_PROFILES,
  tokensFor,
  preferredProfile = '',
  preferredCategoryId = ''
} = {}) {
  const source = normalizeRegexText(regex);
  let best = null;
  for (const entry of profiles) {
    for (const active of entry.categories) {
      const affixTokens = typeof tokensFor === 'function' ? tokensFor(active) : [];
      const parsed = parseRegexForCategory({
        regex: source,
        active,
        profiles,
        affixTokens,
        gameProfile: entry.profile
      });
      const score =
        (parsed.exact ? 10000 : 0) +
        parsed.recognized * 20 -
        parsed.extraRaw.length * 5 +
        (parsed.baseMatchesActive ? 30 : parsed.baseKnown ? 5 : 0) +
        (entry.profile === preferredProfile ? 20 : 0) +
        (active.id === preferredCategoryId ? 10 : 0) +
        (parsed.state.custom ? -15 : 0);
      if (!best || score > best.score) {
        best = {
          ...parsed,
          profile: entry.profile,
          score
        };
      }
    }
  }
  return best;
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
  if (Array.isArray(state.extraRaw)) {
    for (const term of state.extraRaw) {
      const raw = String(term ?? '').trim();
      if (raw) parts.push(raw);
    }
  }
  return parts.filter(Boolean).join(' ');
}
