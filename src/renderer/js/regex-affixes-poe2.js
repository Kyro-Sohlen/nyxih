// PoE2 regex-builder modifier data generated from https://poepricecheck.eu/tools/poe2-regex/ (snapshot 2026-12-14).
// waystone: 82 lines; tablet: 109 lines. Fragments are the shortest unique regex pieces from that tool.

const POE2_AFFIXES = [
  {
    "name": "waystone",
    "tokens": [
      {
        "id": 940000,
        "name": "# additional Rare Monsters are spawned from Abysses",
        "text": "# additional Rare Monsters are spawned from Abysses",
        "regex": "are s",
        "avoidable": true
      },
      {
        "id": 940001,
        "name": "#% increased amount of Magic Chests",
        "text": "#% increased amount of Magic Chests",
        "regex": "f mag",
        "avoidable": true
      },
      {
        "id": 940002,
        "name": "#% increased amount of Rare Chests",
        "text": "#% increased amount of Rare Chests",
        "regex": "of ra",
        "avoidable": true
      },
      {
        "id": 940003,
        "name": "#% increased Gold found in Map",
        "text": "#% increased Gold found in Map",
        "regex": "sed g",
        "avoidable": true
      },
      {
        "id": 940004,
        "name": "#% increased Magic Monsters",
        "text": "#% increased Magic Monsters",
        "regex": "gic m",
        "avoidable": true
      },
      {
        "id": 940005,
        "name": "#% increased Magic Pack Size",
        "text": "#% increased Magic Pack Size",
        "regex": "gic p",
        "avoidable": true
      },
      {
        "id": 940006,
        "name": "#% increased Monster Damage",
        "text": "#% increased Monster Damage",
        "regex": "d monster d",
        "avoidable": true
      },
      {
        "id": 940007,
        "name": "#% increased number of Monster Packs",
        "text": "#% increased number of Monster Packs",
        "regex": "numbe",
        "avoidable": true
      },
      {
        "id": 940008,
        "name": "#% increased Pack Size",
        "text": "#% increased Pack Size",
        "regex": "ed pa",
        "avoidable": true
      },
      {
        "id": 940009,
        "name": "#% increased Quantity of Items found",
        "text": "#% increased Quantity of Items found",
        "regex": "of it",
        "avoidable": true
      },
      {
        "id": 940010,
        "name": "#% increased Quantity of Waystones found",
        "text": "#% increased Quantity of Waystones found",
        "regex": "of wa",
        "avoidable": true
      },
      {
        "id": 940011,
        "name": "#% increased Rare Monsters",
        "text": "#% increased Rare Monsters",
        "regex": "sed r",
        "avoidable": true
      },
      {
        "id": 940012,
        "name": "#% maximum Player Resistances",
        "text": "#% maximum Player Resistances",
        "regex": "mum p",
        "avoidable": true
      },
      {
        "id": 940013,
        "name": "#% Monster Elemental Resistances",
        "text": "#% Monster Elemental Resistances",
        "regex": "er el",
        "avoidable": true
      },
      {
        "id": 940014,
        "name": "#% more effect of Curses on Monsters",
        "text": "#% more effect of Curses on Monsters",
        "regex": "of cu",
        "avoidable": true
      },
      {
        "id": 940015,
        "name": "#% more Monster Life",
        "text": "#% more Monster Life",
        "regex": "ter l",
        "avoidable": true
      },
      {
        "id": 940016,
        "name": "Abyss Cracks have #% chance to spawn all Monsters as at least Magic",
        "text": "Abyss Cracks have #% chance to spawn all Monsters as at least Magic",
        "regex": "crack",
        "avoidable": true
      },
      {
        "id": 940017,
        "name": "Abyss Pits have #% chance to spawn all Monsters as at least Magic",
        "text": "Abyss Pits have #% chance to spawn all Monsters as at least Magic",
        "regex": "its h",
        "avoidable": true
      },
      {
        "id": 940018,
        "name": "Abyss Pits in Map are #% less likely to have no Rewards",
        "text": "Abyss Pits in Map are #% less likely to have no Rewards",
        "regex": "map a",
        "avoidable": true
      },
      {
        "id": 940019,
        "name": "Abyssal Monsters grant #% increased Experience",
        "text": "Abyssal Monsters grant #% increased Experience",
        "regex": "grant",
        "avoidable": true
      },
      {
        "id": 940020,
        "name": "Abyssal Monsters have increased Difficulty and Reward for each closed Pit",
        "text": "Abyssal Monsters have increased Difficulty and Reward for each closed Pit",
        "regex": "diffi",
        "avoidable": true
      },
      {
        "id": 940021,
        "name": "Abysses lead to an Abyssal Boss",
        "text": "Abysses lead to an Abyssal Boss",
        "regex": "sal b",
        "avoidable": true
      },
      {
        "id": 940022,
        "name": "Abysses lead to an Abyssal Depths",
        "text": "Abysses lead to an Abyssal Depths",
        "regex": "depth",
        "avoidable": true
      },
      {
        "id": 940023,
        "name": "Abysses spawn #% increased Monsters",
        "text": "Abysses spawn #% increased Monsters",
        "regex": "ses s",
        "avoidable": true
      },
      {
        "id": 940024,
        "name": "Area contains # additional Incubator Queens",
        "text": "Area contains # additional Incubator Queens",
        "regex": "incub",
        "avoidable": true
      },
      {
        "id": 940025,
        "name": "Area contains # additional Magic Chests",
        "text": "Area contains # additional Magic Chests",
        "regex": "al ma",
        "avoidable": true
      },
      {
        "id": 940026,
        "name": "Area contains # additional packs of Beasts",
        "text": "Area contains # additional packs of Beasts",
        "regex": "of be",
        "avoidable": true
      },
      {
        "id": 940027,
        "name": "Area contains # additional packs of Bramble Monsters",
        "text": "Area contains # additional packs of Bramble Monsters",
        "regex": "of br",
        "avoidable": true
      },
      {
        "id": 940028,
        "name": "Area contains # additional packs of Ezomyte Monsters",
        "text": "Area contains # additional packs of Ezomyte Monsters",
        "regex": "of ez",
        "avoidable": true
      },
      {
        "id": 940029,
        "name": "Area contains # additional packs of Faridun Monsters",
        "text": "Area contains # additional packs of Faridun Monsters",
        "regex": "of fa",
        "avoidable": true
      },
      {
        "id": 940030,
        "name": "Area contains # additional packs of Iron Guards",
        "text": "Area contains # additional packs of Iron Guards",
        "regex": "of ir",
        "avoidable": true
      },
      {
        "id": 940031,
        "name": "Area contains # additional packs of Plagued Monsters",
        "text": "Area contains # additional packs of Plagued Monsters",
        "regex": "of pl",
        "avoidable": true
      },
      {
        "id": 940032,
        "name": "Area contains # additional packs of Transcended Monsters",
        "text": "Area contains # additional packs of Transcended Monsters",
        "regex": "of tr",
        "avoidable": true
      },
      {
        "id": 940033,
        "name": "Area contains # additional packs of Undead",
        "text": "Area contains # additional packs of Undead",
        "regex": "of un",
        "avoidable": true
      },
      {
        "id": 940034,
        "name": "Area contains # additional packs of Vaal Monsters",
        "text": "Area contains # additional packs of Vaal Monsters",
        "regex": "of va",
        "avoidable": true
      },
      {
        "id": 940035,
        "name": "Area has patches of Chilled Ground",
        "text": "Area has patches of Chilled Ground",
        "regex": "of ch",
        "avoidable": true
      },
      {
        "id": 940036,
        "name": "Area has patches of Ignited Ground",
        "text": "Area has patches of Ignited Ground",
        "regex": "of ig",
        "avoidable": true
      },
      {
        "id": 940037,
        "name": "Area has patches of Mana Siphoning Ground",
        "text": "Area has patches of Mana Siphoning Ground",
        "regex": "sipho",
        "avoidable": true
      },
      {
        "id": 940038,
        "name": "Area has patches of Shocked Ground",
        "text": "Area has patches of Shocked Ground",
        "regex": "of sh",
        "avoidable": true
      },
      {
        "id": 940039,
        "name": "Map contains # additional Abysses",
        "text": "Map contains # additional Abysses",
        "regex": "nal a",
        "avoidable": true
      },
      {
        "id": 940040,
        "name": "Map contains # additional Essences",
        "text": "Map contains # additional Essences",
        "regex": "essen",
        "avoidable": true
      },
      {
        "id": 940041,
        "name": "Map contains # additional Rare Chests",
        "text": "Map contains # additional Rare Chests",
        "regex": "l rare c",
        "avoidable": true
      },
      {
        "id": 940042,
        "name": "Map contains # additional Shrines",
        "text": "Map contains # additional Shrines",
        "regex": "shrin",
        "avoidable": true
      },
      {
        "id": 940043,
        "name": "Map contains # additional Strongboxes",
        "text": "Map contains # additional Strongboxes",
        "regex": "stron",
        "avoidable": true
      },
      {
        "id": 940044,
        "name": "Map is overrun by the Abyssal",
        "text": "Map is overrun by the Abyssal",
        "regex": "map i",
        "avoidable": true
      },
      {
        "id": 940045,
        "name": "Monster Damage Penetrates #% Elemental Resistances",
        "text": "Monster Damage Penetrates #% Elemental Resistances",
        "regex": "penet",
        "avoidable": true
      },
      {
        "id": 940046,
        "name": "Monster have #% increased Elemental Ailment Application",
        "text": "Monster have #% increased Elemental Ailment Application",
        "regex": "appli",
        "avoidable": true
      },
      {
        "id": 940047,
        "name": "Monsters are Armoured",
        "text": "Monsters are Armoured",
        "regex": "are a",
        "avoidable": true
      },
      {
        "id": 940048,
        "name": "Monsters are Evasive",
        "text": "Monsters are Evasive",
        "regex": "are e",
        "avoidable": true
      },
      {
        "id": 940049,
        "name": "Monsters Break Armour equal to #% of Physical Damage dealt",
        "text": "Monsters Break Armour equal to #% of Physical Damage dealt",
        "regex": "break",
        "avoidable": true
      },
      {
        "id": 940050,
        "name": "Monsters deal #% of Damage as Extra Chaos",
        "text": "Monsters deal #% of Damage as Extra Chaos",
        "regex": "chaos",
        "avoidable": true
      },
      {
        "id": 940051,
        "name": "Monsters deal #% of Damage as Extra Cold",
        "text": "Monsters deal #% of Damage as Extra Cold",
        "regex": "ra co",
        "avoidable": true
      },
      {
        "id": 940052,
        "name": "Monsters deal #% of Damage as Extra Fire",
        "text": "Monsters deal #% of Damage as Extra Fire",
        "regex": "tra f",
        "avoidable": true
      },
      {
        "id": 940053,
        "name": "Monsters deal #% of Damage as Extra Lightning",
        "text": "Monsters deal #% of Damage as Extra Lightning",
        "regex": "light",
        "avoidable": true
      },
      {
        "id": 940054,
        "name": "Monsters fire # additional Projectiles",
        "text": "Monsters fire # additional Projectiles",
        "regex": "proje",
        "avoidable": true
      },
      {
        "id": 940055,
        "name": "Monsters gain #% of maximum Life as Extra maximum Energy Shield",
        "text": "Monsters gain #% of maximum Life as Extra maximum Energy Shield",
        "regex": "f max",
        "avoidable": true
      },
      {
        "id": 940056,
        "name": "Monsters have #% chance to inflict Bleeding on Hit",
        "text": "Monsters have #% chance to inflict Bleeding on Hit",
        "regex": "to in",
        "avoidable": true
      },
      {
        "id": 940057,
        "name": "Monsters have #% chance to Poison on Hit",
        "text": "Monsters have #% chance to Poison on Hit",
        "regex": "to po",
        "avoidable": true
      },
      {
        "id": 940058,
        "name": "Monsters have #% chance to steal Power, Frenzy and Endurance charges on Hit",
        "text": "Monsters have #% chance to steal Power, Frenzy and Endurance charges on Hit",
        "regex": "to st",
        "avoidable": true
      },
      {
        "id": 940059,
        "name": "Monsters have #% Critical Damage Bonus",
        "text": "Monsters have #% Critical Damage Bonus",
        "regex": "bonus",
        "avoidable": true
      },
      {
        "id": 940060,
        "name": "Monsters have #% increased Accuracy Rating",
        "text": "Monsters have #% increased Accuracy Rating",
        "regex": "accur",
        "avoidable": true
      },
      {
        "id": 940061,
        "name": "Monsters have #% increased Ailment Threshold",
        "text": "Monsters have #% increased Ailment Threshold",
        "regex": "ed ai",
        "avoidable": true
      },
      {
        "id": 940062,
        "name": "Monsters have #% increased Area of Effect",
        "text": "Monsters have #% increased Area of Effect",
        "regex": "of ef",
        "avoidable": true
      },
      {
        "id": 940063,
        "name": "Monsters have #% increased Attack, Cast and Movement Speed",
        "text": "Monsters have #% increased Attack, Cast and Movement Speed",
        "regex": "attac",
        "avoidable": true
      },
      {
        "id": 940064,
        "name": "Monsters have #% increased Critical Hit Chance",
        "text": "Monsters have #% increased Critical Hit Chance",
        "regex": "hit c",
        "avoidable": true
      },
      {
        "id": 940065,
        "name": "Monsters have #% increased Stun Buildup",
        "text": "Monsters have #% increased Stun Buildup",
        "regex": "build",
        "avoidable": true
      },
      {
        "id": 940066,
        "name": "Monsters have #% increased Stun Threshold",
        "text": "Monsters have #% increased Stun Threshold",
        "regex": "tun t",
        "avoidable": true
      },
      {
        "id": 940067,
        "name": "Monsters inflict # Grasping Vines on Hit",
        "text": "Monsters inflict # Grasping Vines on Hit",
        "regex": "grasp",
        "avoidable": true
      },
      {
        "id": 940068,
        "name": "Monsters take #% reduced Extra Damage from Critical Hits",
        "text": "Monsters take #% reduced Extra Damage from Critical Hits",
        "regex": "reduc",
        "avoidable": true
      },
      {
        "id": 940069,
        "name": "Natural Rare Monsters in Area Eat the Souls of slain Monsters in their Presence",
        "text": "Natural Rare Monsters in Area Eat the Souls of slain Monsters in their Presence",
        "regex": "eat t",
        "avoidable": true
      },
      {
        "id": 940070,
        "name": "Natural Rare Monsters in Area have # extra Abyssal Modifiers",
        "text": "Natural Rare Monsters in Area have # extra Abyssal Modifiers",
        "regex": "a hav",
        "avoidable": true
      },
      {
        "id": 940071,
        "name": "Players and their Minions deal no damage for 3 out of every 10 seconds",
        "text": "Players and their Minions deal no damage for 3 out of every 10 seconds",
        "regex": "and t",
        "avoidable": true
      },
      {
        "id": 940072,
        "name": "Players are Marked for Death for # seconds after killing a Rare or Unique monster",
        "text": "Players are Marked for Death for # seconds after killing a Rare or Unique monster",
        "regex": "marke",
        "avoidable": true
      },
      {
        "id": 940073,
        "name": "Players are periodically Cursed with Elemental Weakness",
        "text": "Players are periodically Cursed with Elemental Weakness",
        "regex": "weakn",
        "avoidable": true
      },
      {
        "id": 940074,
        "name": "Players are periodically Cursed with Enfeeble",
        "text": "Players are periodically Cursed with Enfeeble",
        "regex": "enfee",
        "avoidable": true
      },
      {
        "id": 940075,
        "name": "Players are periodically Cursed with Temporal Chains",
        "text": "Players are periodically Cursed with Temporal Chains",
        "regex": "tempo",
        "avoidable": true
      },
      {
        "id": 940076,
        "name": "Players gain #% increased Flask Charges",
        "text": "Players gain #% increased Flask Charges",
        "regex": "flask",
        "avoidable": true
      },
      {
        "id": 940077,
        "name": "Players have #% more Cooldown Recovery Rate",
        "text": "Players have #% more Cooldown Recovery Rate",
        "regex": "coold",
        "avoidable": true
      },
      {
        "id": 940078,
        "name": "Players have #% more Movement and Skill Speed for each time they've used a Skill Recently",
        "text": "Players have #% more Movement and Skill Speed for each time they've used a Skill Recently",
        "regex": "and s",
        "avoidable": true
      },
      {
        "id": 940079,
        "name": "Players have #% more Recovery Rate of Life and Energy Shield",
        "text": "Players have #% more Recovery Rate of Life and Energy Shield",
        "regex": "of li",
        "avoidable": true
      },
      {
        "id": 940080,
        "name": "Players steal the Eaten Souls of Slain Rare Monsters in Area",
        "text": "Players steal the Eaten Souls of Slain Rare Monsters in Area",
        "regex": "the e",
        "avoidable": true
      },
      {
        "id": 940081,
        "name": "Rare Monsters have # additional Modifiers",
        "text": "Rare Monsters have # additional Modifiers",
        "regex": "nal mo",
        "avoidable": true
      }
    ]
  },
  {
    "name": "tablet",
    "tokens": [
      {
        "id": 941000,
        "name": "# additional Rare Monsters are spawned from Abysses in Map",
        "text": "# additional Rare Monsters are spawned from Abysses in Map",
        "regex": "are s",
        "avoidable": true
      },
      {
        "id": 941001,
        "name": "# extra pack of Monsters around Vaal Beacons in Map",
        "text": "# extra pack of Monsters around Vaal Beacons in Map",
        "regex": "ack o",
        "avoidable": true
      },
      {
        "id": 941002,
        "name": "#% chance for an extra packs of Monsters around Vaal Beacons in Map",
        "text": "#% chance for an extra packs of Monsters around Vaal Beacons in Map",
        "regex": "an ex",
        "avoidable": true
      },
      {
        "id": 941003,
        "name": "#% chance to gain an additional Crystal from Vaal Beacons in Map",
        "text": "#% chance to gain an additional Crystal from Vaal Beacons in Map",
        "regex": "to ga",
        "avoidable": true
      },
      {
        "id": 941004,
        "name": "#% increased chance for Abyssal monsters in Map to have Abyssal Modifiers",
        "text": "#% increased chance for Abyssal monsters in Map to have Abyssal Modifiers",
        "regex": "or ab",
        "avoidable": true
      },
      {
        "id": 941005,
        "name": "#% increased chance for Desecrated Currency from Abysses in Map",
        "text": "#% increased chance for Desecrated Currency from Abysses in Map",
        "regex": "for d",
        "avoidable": true
      },
      {
        "id": 941006,
        "name": "#% increased chance Vaal Beacon Chests are Rare in Map",
        "text": "#% increased chance Vaal Beacon Chests are Rare in Map",
        "regex": "are r",
        "avoidable": true
      },
      {
        "id": 941007,
        "name": "#% increased chance Vaal Beacons summon additional Monsters in Map",
        "text": "#% increased chance Vaal Beacons summon additional Monsters in Map",
        "regex": "ons s",
        "avoidable": true
      },
      {
        "id": 941008,
        "name": "#% increased Effect of Expedition Remnants in Map",
        "text": "#% increased Effect of Expedition Remnants in Map",
        "regex": "ect o",
        "avoidable": true
      },
      {
        "id": 941009,
        "name": "#% increased Effectiveness of Rare Breach Monsters in Map",
        "text": "#% increased Effectiveness of Rare Breach Monsters in Map",
        "regex": "fecti",
        "avoidable": true
      },
      {
        "id": 941010,
        "name": "#% increased Expedition Explosive Area of Effect in Map",
        "text": "#% increased Expedition Explosive Area of Effect in Map",
        "regex": "of ef",
        "avoidable": true
      },
      {
        "id": 941011,
        "name": "#% increased Expedition Explosive Placement Range in Map",
        "text": "#% increased Expedition Explosive Placement Range in Map",
        "regex": "range",
        "avoidable": true
      },
      {
        "id": 941012,
        "name": "#% increased Expedition Monster Rarity in Map",
        "text": "#% increased Expedition Monster Rarity in Map",
        "regex": "ity i",
        "avoidable": true
      },
      {
        "id": 941013,
        "name": "#% increased Experience gain in Map",
        "text": "#% increased Experience gain in Map",
        "regex": "nce g",
        "avoidable": true
      },
      {
        "id": 941014,
        "name": "#% increased Gold found in Map (Gold Piles)",
        "text": "#% increased Gold found in Map (Gold Piles)",
        "regex": "piles",
        "avoidable": true
      },
      {
        "id": 941015,
        "name": "#% increased number of Rare Expedition Monsters in Map",
        "text": "#% increased number of Rare Expedition Monsters in Map",
        "regex": "are e",
        "avoidable": true
      },
      {
        "id": 941016,
        "name": "#% increased Pack Size for Monsters around Vaal Beacons in Map",
        "text": "#% increased Pack Size for Monsters around Vaal Beacons in Map",
        "regex": "for m",
        "avoidable": true
      },
      {
        "id": 941017,
        "name": "#% increased Pack Size in Map",
        "text": "#% increased Pack Size in Map",
        "regex": "ize i",
        "avoidable": true
      },
      {
        "id": 941018,
        "name": "#% increased Quantity of Breach Splinters dropped by Breach Monsters in Map",
        "text": "#% increased Quantity of Breach Splinters dropped by Breach Monsters in Map",
        "regex": "of br",
        "avoidable": true
      },
      {
        "id": 941019,
        "name": "#% increased quantity of Expedition Artifacts dropped by Monsters in Map",
        "text": "#% increased quantity of Expedition Artifacts dropped by Monsters in Map",
        "regex": "artif",
        "avoidable": true
      },
      {
        "id": 941020,
        "name": "#% increased Quantity of Expedition Logbooks dropped by Runic Monsters in Map",
        "text": "#% increased Quantity of Expedition Logbooks dropped by Runic Monsters in Map",
        "regex": "logbo",
        "avoidable": true
      },
      {
        "id": 941021,
        "name": "#% increased Quantity of Hiveblood found in Map",
        "text": "#% increased Quantity of Hiveblood found in Map",
        "regex": "ivebl",
        "avoidable": true
      },
      {
        "id": 941022,
        "name": "#% increased Quantity of Items dropped by Map Bosses",
        "text": "#% increased Quantity of Items dropped by Map Bosses",
        "regex": "tity of items d",
        "avoidable": true
      },
      {
        "id": 941023,
        "name": "#% increased Quantity of Items found in Map",
        "text": "#% increased Quantity of Items found in Map",
        "regex": "tity of items f",
        "avoidable": true
      },
      {
        "id": 941024,
        "name": "#% increased Quantity of Waystones dropped by Map Bosses",
        "text": "#% increased Quantity of Waystones dropped by Map Bosses",
        "regex": "nes d",
        "avoidable": true
      },
      {
        "id": 941025,
        "name": "#% increased Quantity of Waystones found in Map",
        "text": "#% increased Quantity of Waystones found in Map",
        "regex": "nes f",
        "avoidable": true
      },
      {
        "id": 941026,
        "name": "#% increased Quantity of Wombgifts found in Map",
        "text": "#% increased Quantity of Wombgifts found in Map",
        "regex": "of wo",
        "avoidable": true
      },
      {
        "id": 941027,
        "name": "#% increased Rarity of Items dropped by Map Bosses",
        "text": "#% increased Rarity of Items dropped by Map Bosses",
        "regex": "rity of items d",
        "avoidable": true
      },
      {
        "id": 941028,
        "name": "#% increased Rarity of Items found in Map",
        "text": "#% increased Rarity of Items found in Map",
        "regex": "rity of items f",
        "avoidable": true
      },
      {
        "id": 941029,
        "name": "#% increased Stack size of Simulacrum Splinters found in Map",
        "text": "#% increased Stack size of Simulacrum Splinters found in Map",
        "regex": "stack",
        "avoidable": true
      },
      {
        "id": 941030,
        "name": "Abyss Pits in Map are twice as likely to have Rewards",
        "text": "Abyss Pits in Map are twice as likely to have Rewards",
        "regex": "are t",
        "avoidable": true
      },
      {
        "id": 941031,
        "name": "Abyssal Monsters in Map have increased Difficulty and Reward for each closed Pit",
        "text": "Abyssal Monsters in Map have increased Difficulty and Reward for each closed Pit",
        "regex": "diffi",
        "avoidable": true
      },
      {
        "id": 941032,
        "name": "Abysses in Map have #% increased chance to lead to an Abyssal Depths",
        "text": "Abysses in Map have #% increased chance to lead to an Abyssal Depths",
        "regex": "to le",
        "avoidable": true
      },
      {
        "id": 941033,
        "name": "Abysses in Map spawn #% increased Monsters",
        "text": "Abysses in Map spawn #% increased Monsters",
        "regex": "ses in map s",
        "avoidable": true
      },
      {
        "id": 941034,
        "name": "Areas with Map Powerful Map Bosses contain an additional Shrine",
        "text": "Areas with Map Powerful Map Bosses contain an additional Shrine",
        "regex": "ith m",
        "avoidable": true
      },
      {
        "id": 941035,
        "name": "Areas with Powerful Map Bosses contain an additional Azmeri Spirit",
        "text": "Areas with Powerful Map Bosses contain an additional Azmeri Spirit",
        "regex": "n an additional a",
        "avoidable": true
      },
      {
        "id": 941036,
        "name": "Areas with Powerful Map Bosses contain an additional Essence",
        "text": "Areas with Powerful Map Bosses contain an additional Essence",
        "regex": "n an additional e",
        "avoidable": true
      },
      {
        "id": 941037,
        "name": "Areas with Powerful Map Bosses contain an additional Strongbox",
        "text": "Areas with Powerful Map Bosses contain an additional Strongbox",
        "regex": "n an additional st",
        "avoidable": true
      },
      {
        "id": 941038,
        "name": "Breach Hives in Map have an additional wave of Hiveborn Monsters",
        "text": "Breach Hives in Map have an additional wave of Hiveborn Monsters",
        "regex": "hives",
        "avoidable": true
      },
      {
        "id": 941039,
        "name": "Breaches in Map contain # additional Clasped Hand",
        "text": "Breaches in Map contain # additional Clasped Hand",
        "regex": "clasp",
        "avoidable": true
      },
      {
        "id": 941040,
        "name": "Breaches in Map open and close #% faster",
        "text": "Breaches in Map open and close #% faster",
        "regex": "map o",
        "avoidable": true
      },
      {
        "id": 941041,
        "name": "Breaches in Map spawn an additional Rare Monster +1",
        "text": "Breaches in Map spawn an additional Rare Monster +1",
        "regex": "awn a",
        "avoidable": true
      },
      {
        "id": 941042,
        "name": "Can only be applied to Precursor Tower Maps Completing the Tower makes all nearby Maps accessible",
        "text": "Can only be applied to Precursor Tower Maps Completing the Tower makes all nearby Maps accessible",
        "regex": "can o",
        "avoidable": true
      },
      {
        "id": 941043,
        "name": "Can Reroll Favours at Ritual Altars in your Maps twice as many times",
        "text": "Can Reroll Favours at Ritual Altars in your Maps twice as many times",
        "regex": "can r",
        "avoidable": true
      },
      {
        "id": 941044,
        "name": "Deferring Favours at Ritual Altars in Map costs #% increased Tribute",
        "text": "Deferring Favours at Ritual Altars in Map costs #% increased Tribute",
        "regex": "ferri",
        "avoidable": true
      },
      {
        "id": 941045,
        "name": "Delirious Monsters Killed in Map provide #% increased Reward Progress",
        "text": "Delirious Monsters Killed in Map provide #% increased Reward Progress",
        "regex": "kille",
        "avoidable": true
      },
      {
        "id": 941046,
        "name": "Delirium Encounters in Map are #% more likely to spawn Unique Bosses",
        "text": "Delirium Encounters in Map are #% more likely to spawn Unique Bosses",
        "regex": "encou",
        "avoidable": true
      },
      {
        "id": 941047,
        "name": "Delirium Fog in Map applies #% increased Deliriousness to Players",
        "text": "Delirium Fog in Map applies #% increased Deliriousness to Players",
        "regex": "to pl",
        "avoidable": true
      },
      {
        "id": 941048,
        "name": "Delirium Fog in Map dissipates #% faster",
        "text": "Delirium Fog in Map dissipates #% faster",
        "regex": "map d",
        "avoidable": true
      },
      {
        "id": 941049,
        "name": "Delirium Fog in Map lasts # additional seconds before dissipating",
        "text": "Delirium Fog in Map lasts # additional seconds before dissipating",
        "regex": "map l",
        "avoidable": true
      },
      {
        "id": 941050,
        "name": "Delirium Fog in Map spawns #% increased Fracturing Mirrors",
        "text": "Delirium Fog in Map spawns #% increased Fracturing Mirrors",
        "regex": "fract",
        "avoidable": true
      },
      {
        "id": 941051,
        "name": "Delirium Fog in Map spawns #% increased Mirror Shards",
        "text": "Delirium Fog in Map spawns #% increased Mirror Shards",
        "regex": "shard",
        "avoidable": true
      },
      {
        "id": 941052,
        "name": "Delirium Fog in your Maps never dissipates",
        "text": "Delirium Fog in your Maps never dissipates",
        "regex": "never",
        "avoidable": true
      },
      {
        "id": 941053,
        "name": "Delirium Monsters in Map have #% increased Pack Size",
        "text": "Delirium Monsters in Map have #% increased Pack Size",
        "regex": "um mo",
        "avoidable": true
      },
      {
        "id": 941054,
        "name": "Expedition Monsters in your Maps spawn with half of their Life missing",
        "text": "Expedition Monsters in your Maps spawn with half of their Life missing",
        "regex": "their",
        "avoidable": true
      },
      {
        "id": 941055,
        "name": "Expeditions contain 1 Additional Boss encased in ice in Map",
        "text": "Expeditions contain 1 Additional Boss encased in ice in Map",
        "regex": "encas",
        "avoidable": true
      },
      {
        "id": 941056,
        "name": "Expeditions contain 1 Additional Verisium Sentry in Map",
        "text": "Expeditions contain 1 Additional Verisium Sentry in Map",
        "regex": "sentr",
        "avoidable": true
      },
      {
        "id": 941057,
        "name": "Expeditions contain 1 buried Strongbox in Map",
        "text": "Expeditions contain 1 buried Strongbox in Map",
        "regex": "burie",
        "avoidable": true
      },
      {
        "id": 941058,
        "name": "Expeditions contain 1 Vaal Relic in Map",
        "text": "Expeditions contain 1 Vaal Relic in Map",
        "regex": "relic",
        "avoidable": true
      },
      {
        "id": 941059,
        "name": "Expeditions have +#% Surpassing chance to Duplicate Runic Monsters in Map",
        "text": "Expeditions have +#% Surpassing chance to Duplicate Runic Monsters in Map",
        "regex": "to du",
        "avoidable": true
      },
      {
        "id": 941060,
        "name": "Expeditions in Map have # Remnant",
        "text": "Expeditions in Map have # Remnant",
        "regex": "ions i",
        "avoidable": true
      },
      {
        "id": 941061,
        "name": "Favours Deferred at Ritual Altars in Map reappear #% sooner",
        "text": "Favours Deferred at Ritual Altars in Map reappear #% sooner",
        "regex": "map r",
        "avoidable": true
      },
      {
        "id": 941062,
        "name": "Favours Rerolled at Ritual Altars in Map have #% chance to cost no Tribute",
        "text": "Favours Rerolled at Ritual Altars in Map have #% chance to cost no Tribute",
        "regex": "no tr",
        "avoidable": true
      },
      {
        "id": 941063,
        "name": "Map also counts as a Desert Map",
        "text": "Map also counts as a Desert Map",
        "regex": "a des",
        "avoidable": true
      },
      {
        "id": 941064,
        "name": "Map also counts as a Forest Map",
        "text": "Map also counts as a Forest Map",
        "regex": "a for",
        "avoidable": true
      },
      {
        "id": 941065,
        "name": "Map also counts as a Grass Map",
        "text": "Map also counts as a Grass Map",
        "regex": "a gra",
        "avoidable": true
      },
      {
        "id": 941066,
        "name": "Map also counts as a Mountain Map",
        "text": "Map also counts as a Mountain Map",
        "regex": "a mou",
        "avoidable": true
      },
      {
        "id": 941067,
        "name": "Map also counts as a Swamp Map",
        "text": "Map also counts as a Swamp Map",
        "regex": "a swa",
        "avoidable": true
      },
      {
        "id": 941068,
        "name": "Map also counts as a Water Map",
        "text": "Map also counts as a Water Map",
        "regex": "a wat",
        "avoidable": true
      },
      {
        "id": 941069,
        "name": "Map Boss has +#% chance to drop a Waystone of the current tier or higher",
        "text": "Map Boss has +#% chance to drop a Waystone of the current tier or higher",
        "regex": "a way",
        "avoidable": true
      },
      {
        "id": 941070,
        "name": "Map Bosses are Hunted by Azmeri Spirits",
        "text": "Map Bosses are Hunted by Azmeri Spirits",
        "regex": "are h",
        "avoidable": true
      },
      {
        "id": 941071,
        "name": "Map Bosses grant #% increased Experience",
        "text": "Map Bosses grant #% increased Experience",
        "regex": "ses g",
        "avoidable": true
      },
      {
        "id": 941072,
        "name": "Map Bosses have # additional Modifier",
        "text": "Map Bosses have # additional Modifier",
        "regex": "ses h",
        "avoidable": true
      },
      {
        "id": 941073,
        "name": "Map contains #% increased number of Runic Monster Markers",
        "text": "Map contains #% increased number of Runic Monster Markers",
        "regex": "of ru",
        "avoidable": true
      },
      {
        "id": 941074,
        "name": "Map contains an additional Abyss",
        "text": "Map contains an additional Abyss",
        "regex": "n additional ab",
        "avoidable": true
      },
      {
        "id": 941075,
        "name": "Map contains an additional Azmeri Spirit",
        "text": "Map contains an additional Azmeri Spirit",
        "regex": "s an additional az",
        "avoidable": true
      },
      {
        "id": 941076,
        "name": "Map contains an additional Essence",
        "text": "Map contains an additional Essence",
        "regex": "s an additional e",
        "avoidable": true
      },
      {
        "id": 941077,
        "name": "Map contains an additional Rare Chest",
        "text": "Map contains an additional Rare Chest",
        "regex": "re ch",
        "avoidable": true
      },
      {
        "id": 941078,
        "name": "Map contains an additional Shrine",
        "text": "Map contains an additional Shrine",
        "regex": "s an additional sh",
        "avoidable": true
      },
      {
        "id": 941079,
        "name": "Map contains an additional Strongbox",
        "text": "Map contains an additional Strongbox",
        "regex": "s an additional st",
        "avoidable": true
      },
      {
        "id": 941080,
        "name": "Map contains an additional Summoning Circle",
        "text": "Map contains an additional Summoning Circle",
        "regex": "al su",
        "avoidable": true
      },
      {
        "id": 941081,
        "name": "Map has # additional random Modifier",
        "text": "Map has # additional random Modifier",
        "regex": "rando",
        "avoidable": true
      },
      {
        "id": 941082,
        "name": "Map has #% chance to contain an additional Breach",
        "text": "Map has #% chance to contain an additional Breach",
        "regex": "o contain an",
        "avoidable": true
      },
      {
        "id": 941083,
        "name": "Map has #% chance to contain four additional Abysses",
        "text": "Map has #% chance to contain four additional Abysses",
        "regex": "ain f",
        "avoidable": true
      },
      {
        "id": 941084,
        "name": "Map has #% chance to contain three additional Breaches",
        "text": "Map has #% chance to contain three additional Breaches",
        "regex": "three",
        "avoidable": true
      },
      {
        "id": 941085,
        "name": "Map has #% increased chance to contain a Summoning Circle",
        "text": "Map has #% increased chance to contain a Summoning Circle",
        "regex": "a sum",
        "avoidable": true
      },
      {
        "id": 941086,
        "name": "Map has #% increased chance to contain Azmeri Spirits",
        "text": "Map has #% increased chance to contain Azmeri Spirits",
        "regex": "in az",
        "avoidable": true
      },
      {
        "id": 941087,
        "name": "Map has #% increased chance to contain Essences",
        "text": "Map has #% increased chance to contain Essences",
        "regex": "ain e",
        "avoidable": true
      },
      {
        "id": 941088,
        "name": "Map has #% increased chance to contain Rogue Exiles",
        "text": "Map has #% increased chance to contain Rogue Exiles",
        "regex": "ain r",
        "avoidable": true
      },
      {
        "id": 941089,
        "name": "Map has #% increased chance to contain Shrines",
        "text": "Map has #% increased chance to contain Shrines",
        "regex": "in sh",
        "avoidable": true
      },
      {
        "id": 941090,
        "name": "Map has #% increased chance to contain Strongboxes",
        "text": "Map has #% increased chance to contain Strongboxes",
        "regex": "in st",
        "avoidable": true
      },
      {
        "id": 941091,
        "name": "Map has #% increased Monster Rarity",
        "text": "Map has #% increased Monster Rarity",
        "regex": "d monster r",
        "avoidable": true
      },
      {
        "id": 941092,
        "name": "Map has #% increased number of Rare Monsters",
        "text": "Map has #% increased number of Rare Monsters",
        "regex": "f rare m",
        "avoidable": true
      },
      {
        "id": 941093,
        "name": "Map is inhabited by # additional Rogue Exile",
        "text": "Map is inhabited by # additional Rogue Exile",
        "regex": "map i",
        "avoidable": true
      },
      {
        "id": 941094,
        "name": "Monsters Sacrificed at Ritual Altars in Map grant #% increased Tribute",
        "text": "Monsters Sacrificed at Ritual Altars in Map grant #% increased Tribute",
        "regex": "sacri",
        "avoidable": true
      },
      {
        "id": 941095,
        "name": "Rare Monsters in Map have a #% Surpassing chance to have an additional Modifier",
        "text": "Rare Monsters in Map have a #% Surpassing chance to have an additional Modifier",
        "regex": "e to h",
        "avoidable": true
      },
      {
        "id": 941096,
        "name": "Rerolling Favours at Ritual Altars in Map costs #% increased Tribute",
        "text": "Rerolling Favours at Ritual Altars in Map costs #% increased Tribute",
        "regex": "ling favours at",
        "avoidable": true
      },
      {
        "id": 941097,
        "name": "Revived Monsters from Ritual Altars in Map have #% increased chance to be Magic",
        "text": "Revived Monsters from Ritual Altars in Map have #% increased chance to be Magic",
        "regex": "be ma",
        "avoidable": true
      },
      {
        "id": 941098,
        "name": "Revived Monsters from Ritual Altars in Map have #% increased chance to be Rare",
        "text": "Revived Monsters from Ritual Altars in Map have #% increased chance to be Rare",
        "regex": "be ra",
        "avoidable": true
      },
      {
        "id": 941099,
        "name": "Ritual Altars in Map allow rerolling Favours an additional time",
        "text": "Ritual Altars in Map allow rerolling Favours an additional time",
        "regex": "allow",
        "avoidable": true
      },
      {
        "id": 941100,
        "name": "Ritual Favours in Map have #% increased chance to be Omens",
        "text": "Ritual Favours in Map have #% increased chance to be Omens",
        "regex": "be om",
        "avoidable": true
      },
      {
        "id": 941101,
        "name": "Runic Monsters in your Maps are Duplicated",
        "text": "Runic Monsters in your Maps are Duplicated",
        "regex": "are d",
        "avoidable": true
      },
      {
        "id": 941102,
        "name": "Slaying Rare Monsters in Map pauses the Delirium Mirror Timer for 1 second",
        "text": "Slaying Rare Monsters in Map pauses the Delirium Mirror Timer for 1 second",
        "regex": "slayi",
        "avoidable": true
      },
      {
        "id": 941103,
        "name": "The first unearthed Runic Monster will be a Rare Monster in Map",
        "text": "The first unearthed Runic Monster will be a Rare Monster in Map",
        "regex": "the f",
        "avoidable": true
      },
      {
        "id": 941104,
        "name": "Unstable Breaches in Map have #% increased chance to contain Vruun, Marshal of Xesht",
        "text": "Unstable Breaches in Map have #% increased chance to contain Vruun, Marshal of Xesht",
        "regex": "vruun",
        "avoidable": true
      },
      {
        "id": 941105,
        "name": "Unstable Breaches in Map spawn an additional Rare Monster when Stabilised",
        "text": "Unstable Breaches in Map spawn an additional Rare Monster when Stabilised",
        "regex": "stabi",
        "avoidable": true
      },
      {
        "id": 941106,
        "name": "Unstable Breaches in Map take an additional second to collapse after timer is filled",
        "text": "Unstable Breaches in Map take an additional second to collapse after timer is filled",
        "regex": "colla",
        "avoidable": true
      },
      {
        "id": 941107,
        "name": "Verisium Remnants have +#% chance to add an additional Runic Modifier in Map",
        "text": "Verisium Remnants have +#% chance to add an additional Runic Modifier in Map",
        "regex": "to ad",
        "avoidable": true
      },
      {
        "id": 941108,
        "name": "Wombgifts have #% chance to drop one Level higher in Map",
        "text": "Wombgifts have #% chance to drop one Level higher in Map",
        "regex": "one l",
        "avoidable": true
      }
    ]
  }
];
export default POE2_AFFIXES;
