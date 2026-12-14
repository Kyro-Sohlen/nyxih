// PoE1 map-modifier tokens for the stash regex builder.
//
// Text follows the 3.30 map modifier lines (poewiki "List of modifiers for
// maps" and the 3.30 patch notes). `regex` is a short, unique substring for the
// in-game stash search; `avoidable` marks the modifiers players usually hide
// with a leading ! in the search string.

export const POE1_AFFIXES = [
  {
    name: 'map',
    tokens: [
      {
        id: 910001,
        name: 'Thorns / reflect',
        text: 'Rare Monsters have Physical or Elemental Thorns reflecting damage',
        regex: 'thorns|reflect',
        avoidable: true
      },
      {
        id: 910002,
        name: 'Cannot regenerate',
        text: 'Players cannot Regenerate Life, Mana or Energy Shield',
        regex: 'cannot regenerate',
        avoidable: true
      },
      {
        id: 910003,
        name: 'Reduced aura effect',
        text: 'Players have reduced effect of Non-Curse Auras from Skills',
        regex: 'non-curse auras',
        avoidable: true
      },
      {
        id: 910004,
        name: 'Less recovery',
        text: 'Players have less Recovery Rate of Life and Energy Shield',
        regex: 'less recovery rate',
        avoidable: true
      },
      {
        id: 910005,
        name: 'Reduced flask charges',
        text: 'Players gain reduced Flask Charges',
        regex: 'reduced flask charges',
        avoidable: true
      },
      {
        id: 910006,
        name: 'Less cooldown recovery',
        text: 'Players have less Cooldown Recovery Rate',
        regex: 'cooldown recovery rate',
        avoidable: true
      },
      {
        id: 910007,
        name: 'Reduced block / armour',
        text: 'Players have reduced Chance to Block and less Armour',
        regex: 'chance to block|less armour',
        avoidable: true
      },
      {
        id: 910008,
        name: 'Less area of effect',
        text: 'Players have less Area of Effect',
        regex: 'less area of effect',
        avoidable: true
      },
      {
        id: 910009,
        name: 'Suppression penalty',
        text: 'Players have reduced Suppressed Spell Damage Prevented',
        regex: 'suppressed spell damage',
        avoidable: true
      },
      {
        id: 910010,
        name: 'Unique Bosses are Possessed',
        text: 'Unique Bosses are Possessed',
        regex: 'possessed'
      },
      {
        id: 910011,
        name: 'Monster life',
        text: 'Monsters have more Life (Fecund / Unwavering)',
        regex: 'more monster life'
      },
      {
        id: 910012,
        name: 'Monster damage',
        text: 'Monsters have increased Damage',
        regex: 'increased monster damage'
      },
      {
        id: 910013,
        name: 'Monster speed',
        text: 'Monsters have increased Movement, Attack and Cast Speed',
        regex: 'monster.*speed'
      },
      {
        id: 910014,
        name: 'Monster area of effect',
        text: 'Monsters have increased Area of Effect',
        regex: 'monsters have.*area of effect'
      },
      {
        id: 910015,
        name: 'Monster resistances',
        text: 'Monsters have additional Elemental and Chaos Resistances',
        regex: 'monster elemental resistances|monster chaos resistance'
      },
      {
        id: 910016,
        name: 'Monster critical strikes',
        text: 'Monsters have increased Critical Strike Chance and Multiplier',
        regex: 'monster critical strike|critical strike multiplier'
      },
      {
        id: 910017,
        name: 'Two unique bosses',
        text: 'Area contains two Unique Bosses',
        regex: 'two unique bosses'
      },
      {
        id: 910018,
        name: 'Unique Boss damage',
        text: 'Unique Boss deals increased Damage and has increased Attack/Cast Speed',
        regex: 'unique boss deals'
      },
      {
        id: 910019,
        name: 'Rare monsters',
        text: 'Area has an increased number of Rare Monsters',
        regex: 'number of rare monsters'
      },
      {
        id: 910020,
        name: 'Inhabited by...',
        text: 'Area is inhabited by a specific monster type',
        regex: 'inhabited by'
      },
      {
        id: 910021,
        name: 'Monster variety',
        text: 'Area has increased monster variety',
        regex: 'monster variety'
      },
      {
        id: 910022,
        name: 'Less curse effect',
        text: 'Monsters have less effect of Curses',
        regex: 'less effect of curses'
      },
      {
        id: 910023,
        name: 'Extra energy shield',
        text: 'Monsters gain Maximum Life as Extra Maximum Energy Shield',
        regex: 'extra maximum energy shield'
      },
      {
        id: 910024,
        name: 'Ailment avoidance',
        text: 'Monsters have a chance to avoid Poison, Impale and Bleeding',
        regex: 'avoid poison'
      },
      {
        id: 910025,
        name: 'Mirror of Delirium',
        text: 'Area contains a Mirror of Delirium',
        regex: 'mirror of delirium'
      },
      {
        id: 910026,
        name: 'Viridian Wildwood',
        text: 'Area contains the Viridian Wildwood',
        regex: 'viridian wildwood'
      },
      {
        id: 910027,
        name: 'Beyond faction',
        text: 'Area contains an Evocator of Beidat, Ghorr or K’Tash',
        regex: 'evocator of'
      },
      {
        id: 910028,
        name: 'Buried Sentinel',
        text: 'Area contains a buried Apex, Pandemonium or Stalker Sentinel',
        regex: 'sentinel'
      },
      {
        id: 910029,
        name: 'Mirage',
        text: 'Area contains a Mirage',
        regex: 'a mirage'
      },
      {
        id: 910030,
        name: 'Frenzy / Endurance charges',
        text: 'Monsters gain a Frenzy or Endurance Charge on Hit',
        regex: 'frenzy charge|endurance charge'
      },
      {
        id: 910031,
        name: 'Maim on hit',
        text: 'Monsters Maim on Hit with Attacks',
        regex: 'maim on hit'
      },
      {
        id: 910032,
        name: 'Hinder on hit',
        text: 'Monsters Hinder on Hit with Spells',
        regex: 'hinder on hit'
      },
      {
        id: 910033,
        name: 'Buffs expire faster',
        text: 'Buffs on Players expire faster',
        regex: 'buffs on players'
      },
      {
        id: 910034,
        name: 'Reduced accuracy',
        text: 'Players have less Accuracy Rating',
        regex: 'less accuracy rating'
      },
      {
        id: 910035,
        name: 'No Exposure',
        text: 'Players cannot inflict Exposure',
        regex: 'inflict exposure'
      },
      {
        id: 910036,
        name: 'Reduced Extra Damage from Crits',
        text: 'Monsters take reduced Extra Damage from Critical Strikes',
        regex: 'extra damage from critical'
      },
      {
        id: 910037,
        name: 'Atlas Drops also apply to Rarity',
        text: 'This Map’s Modifiers to Atlas Drops also apply to Item Rarity',
        regex: 'also apply to item rarity'
      },
      {
        id: 910038,
        name: 'Many Totems',
        text: 'Area contains many Totems',
        regex: 'many totems'
      },
      {
        id: 910039,
        name: 'Chilled Ground',
        text: 'Area has patches of Chilled Ground',
        regex: 'chilled ground'
      },
      {
        id: 910040,
        name: 'Shocked Ground',
        text: 'Area has patches of Shocked Ground',
        regex: 'shocked ground'
      },
      {
        id: 910041,
        name: 'Ignited Ground',
        text: 'Area has patches of Ignited Ground',
        regex: 'ignited ground'
      },
      {
        id: 910042,
        name: 'Monsters steal charges',
        text: 'Monsters steal Power, Frenzy and Endurance charges on Hit',
        regex: 'steal power|charges on hit'
      }
    ]
  }
];
