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
