// PoE2 regex/picker token catalogs refreshed 2026-12-28 against live GGG trade
// listings: 34 current Waystone explicit modifiers and 97 current Tablet modifiers.
// Tablet prefix/suffix types come from the live trade API tier names: P=prefix,
// S=suffix (13 prefixes, 84 suffixes in this catalog).

const POE2_AFFIXES = [
  {
    "name": "waystone",
    "tokens": [
      {
        "id": 940012,
        "name": "-#% maximum Player Resistances",
        "text": "-#% maximum Player Resistances",
        "regex": "mum p",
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
        "id": 940014,
        "name": "#% less effect of Curses on Monsters",
        "text": "#% less effect of Curses on Monsters",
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
        "id": 940013,
        "name": "+#% Monster Elemental Resistances",
        "text": "+#% Monster Elemental Resistances",
        "regex": "er el",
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
        "id": 940038,
        "name": "Area has patches of Shocked Ground",
        "text": "Area has patches of Shocked Ground",
        "regex": "of sh",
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
        "id": 940059,
        "name": "Monsters have +#% Critical Damage Bonus",
        "text": "Monsters have +#% Critical Damage Bonus",
        "regex": "bonus",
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
        "name": "Players gain #% reduced Flask Charges",
        "text": "Players gain #% reduced Flask Charges",
        "regex": "flask",
        "avoidable": true
      },
      {
        "id": 940077,
        "name": "Players have #% less Cooldown Recovery Rate",
        "text": "Players have #% less Cooldown Recovery Rate",
        "regex": "coold",
        "avoidable": true
      },
      {
        "id": 940079,
        "name": "Players have #% less Recovery Rate of Life and Energy Shield",
        "text": "Players have #% less Recovery Rate of Life and Energy Shield",
        "regex": "of li",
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
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941001,
        "name": "# extra pack of Monsters around Vaal Beacons in Map",
        "text": "# extra pack of Monsters around Vaal Beacons in Map",
        "regex": "ack o",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941002,
        "name": "#% chance for an extra packs of Monsters around Vaal Beacons in Map",
        "text": "#% chance for an extra packs of Monsters around Vaal Beacons in Map",
        "regex": "an ex",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941109,
        "name": "#% chance to add a Vaal Beacon Unique Monster to the Map",
        "text": "#% chance to add a Vaal Beacon Unique Monster to the Map",
        "regex": "vaal beacon unique",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941003,
        "name": "#% chance to gain an additional Crystal from Vaal Beacons in Map",
        "text": "#% chance to gain an additional Crystal from Vaal Beacons in Map",
        "regex": "to ga",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941004,
        "name": "#% increased chance for Abyssal monsters in Map to have Abyssal Modifiers",
        "text": "#% increased chance for Abyssal monsters in Map to have Abyssal Modifiers",
        "regex": "or ab",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941005,
        "name": "#% increased chance for Desecrated Currency from Abysses in Map",
        "text": "#% increased chance for Desecrated Currency from Abysses in Map",
        "regex": "for d",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941006,
        "name": "#% increased chance Vaal Beacon Chests are Rare in Map",
        "text": "#% increased chance Vaal Beacon Chests are Rare in Map",
        "regex": "are r",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941007,
        "name": "#% increased chance Vaal Beacons summon additional Monsters in Map",
        "text": "#% increased chance Vaal Beacons summon additional Monsters in Map",
        "regex": "ons s",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941009,
        "name": "#% increased Effectiveness of Rare Breach Monsters in Map",
        "text": "#% increased Effectiveness of Rare Breach Monsters in Map",
        "regex": "fecti",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941010,
        "name": "#% increased Expedition Explosive Area of Effect in Map",
        "text": "#% increased Expedition Explosive Area of Effect in Map",
        "regex": "of ef",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941012,
        "name": "#% increased Expedition Monster Rarity in Map",
        "text": "#% increased Expedition Monster Rarity in Map",
        "regex": "ity i",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941013,
        "name": "#% increased Experience gain in Map",
        "text": "#% increased Experience gain in Map",
        "regex": "nce g",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941014,
        "name": "#% increased Gold found in Map",
        "text": "#% increased Gold found in Map",
        "regex": "gold found",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941016,
        "name": "#% increased Pack Size for Monsters around Vaal Beacons in Map",
        "text": "#% increased Pack Size for Monsters around Vaal Beacons in Map",
        "regex": "for m",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941017,
        "name": "#% increased Pack Size in Map",
        "text": "#% increased Pack Size in Map",
        "regex": "ize i",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941020,
        "name": "#% increased Quantity of Expedition Logbooks dropped by Runic Monsters in Map",
        "text": "#% increased Quantity of Expedition Logbooks dropped by Runic Monsters in Map",
        "regex": "logbo",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941021,
        "name": "#% increased Quantity of Hiveblood found in Map",
        "text": "#% increased Quantity of Hiveblood found in Map",
        "regex": "ivebl",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941022,
        "name": "#% increased Quantity of Items dropped by Map Bosses",
        "text": "#% increased Quantity of Items dropped by Map Bosses",
        "regex": "tity of items d",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941024,
        "name": "#% increased Quantity of Waystones dropped by Map Bosses",
        "text": "#% increased Quantity of Waystones dropped by Map Bosses",
        "regex": "nes d",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941025,
        "name": "#% increased Quantity of Waystones found in Map",
        "text": "#% increased Quantity of Waystones found in Map",
        "regex": "nes f",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941026,
        "name": "#% increased Quantity of Wombgifts found in Map",
        "text": "#% increased Quantity of Wombgifts found in Map",
        "regex": "of wo",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941027,
        "name": "#% increased Rarity of Items dropped by Map Bosses",
        "text": "#% increased Rarity of Items dropped by Map Bosses",
        "regex": "rity of items d",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941028,
        "name": "#% increased Rarity of Items found in Map",
        "text": "#% increased Rarity of Items found in Map",
        "regex": "rity of items f",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941029,
        "name": "#% increased Stack size of Simulacrum Splinters found in Map",
        "text": "#% increased Stack size of Simulacrum Splinters found in Map",
        "regex": "stack",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941030,
        "name": "Abyss Pits in Map are twice as likely to have Rewards",
        "text": "Abyss Pits in Map are twice as likely to have Rewards",
        "regex": "are t",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941110,
        "name": "Abyssal Monsters have #% increased Effectiveness for each closed Pit, up to 100%",
        "text": "Abyssal Monsters have #% increased Effectiveness for each closed Pit, up to 100%",
        "regex": "closed pit",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941032,
        "name": "Abysses in Map have #% increased chance to lead to an Abyssal Depths",
        "text": "Abysses in Map have #% increased chance to lead to an Abyssal Depths",
        "regex": "to le",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941033,
        "name": "Abysses in Map spawn #% increased Monsters",
        "text": "Abysses in Map spawn #% increased Monsters",
        "regex": "ses in map s",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941034,
        "name": "Areas with Map Powerful Map Bosses contain an additional Shrine",
        "text": "Areas with Map Powerful Map Bosses contain an additional Shrine",
        "regex": "ith m",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941035,
        "name": "Areas with Powerful Map Bosses contain an additional Azmeri Spirit",
        "text": "Areas with Powerful Map Bosses contain an additional Azmeri Spirit",
        "regex": "n an additional a",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941036,
        "name": "Areas with Powerful Map Bosses contain an additional Essence",
        "text": "Areas with Powerful Map Bosses contain an additional Essence",
        "regex": "n an additional e",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941037,
        "name": "Areas with Powerful Map Bosses contain an additional Strongbox",
        "text": "Areas with Powerful Map Bosses contain an additional Strongbox",
        "regex": "n an additional st",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941038,
        "name": "Breach Hives in Map have an additional wave of Hiveborn Monsters",
        "text": "Breach Hives in Map have an additional wave of Hiveborn Monsters",
        "regex": "hives",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941111,
        "name": "Breaches in Map have #% increased Pack Size",
        "text": "Breaches in Map have #% increased Pack Size",
        "regex": "breaches in map have",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941042,
        "name": "Can only be applied to Precursor Tower Maps Completing the Tower makes all nearby Maps accessible",
        "text": "Can only be applied to Precursor Tower Maps Completing the Tower makes all nearby Maps accessible",
        "regex": "can o",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941043,
        "name": "Can Reroll Favours at Ritual Altars in your Maps twice as many times",
        "text": "Can Reroll Favours at Ritual Altars in your Maps twice as many times",
        "regex": "can r",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941044,
        "name": "Deferring Favours at Ritual Altars in Map costs #% reduced Tribute",
        "text": "Deferring Favours at Ritual Altars in Map costs #% reduced Tribute",
        "regex": "ferri",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941046,
        "name": "Delirium Encounters in Map are #% more likely to spawn Unique Bosses",
        "text": "Delirium Encounters in Map are #% more likely to spawn Unique Bosses",
        "regex": "encou",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941047,
        "name": "Delirium Fog in Map applies #% increased Deliriousness to Players",
        "text": "Delirium Fog in Map applies #% increased Deliriousness to Players",
        "regex": "to pl",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941048,
        "name": "Delirium Fog in Map dissipates #% slower",
        "text": "Delirium Fog in Map dissipates #% slower",
        "regex": "map d",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941049,
        "name": "Delirium Fog in Map lasts # additional seconds before dissipating",
        "text": "Delirium Fog in Map lasts # additional seconds before dissipating",
        "regex": "map l",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941050,
        "name": "Delirium Fog in Map spawns #% increased Fracturing Mirrors",
        "text": "Delirium Fog in Map spawns #% increased Fracturing Mirrors",
        "regex": "fract",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941051,
        "name": "Delirium Fog in Map spawns #% increased Mirror Shards",
        "text": "Delirium Fog in Map spawns #% increased Mirror Shards",
        "regex": "shard",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941052,
        "name": "Delirium Fog in your Maps never dissipates",
        "text": "Delirium Fog in your Maps never dissipates",
        "regex": "never",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941053,
        "name": "Delirium Monsters in Map have #% increased Pack Size",
        "text": "Delirium Monsters in Map have #% increased Pack Size",
        "regex": "um mo",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941055,
        "name": "Expeditions contain # Additional Boss encased in ice in Map",
        "text": "Expeditions contain # Additional Boss encased in ice in Map",
        "regex": "encas",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941056,
        "name": "Expeditions contain # Additional Verisium Sentries in Map",
        "text": "Expeditions contain # Additional Verisium Sentries in Map",
        "regex": "sentr",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941058,
        "name": "Expeditions contain # Vaal Relic in Map",
        "text": "Expeditions contain # Vaal Relic in Map",
        "regex": "relic",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941057,
        "name": "Expeditions contain 1 buried Strongbox in Map",
        "text": "Expeditions contain 1 buried Strongbox in Map",
        "regex": "burie",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941059,
        "name": "Expeditions have +#% Surpassing chance to Duplicate Runic Monsters in Map",
        "text": "Expeditions have +#% Surpassing chance to Duplicate Runic Monsters in Map",
        "regex": "to du",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941061,
        "name": "Favours Deferred at Ritual Altars in Map reappear #% sooner",
        "text": "Favours Deferred at Ritual Altars in Map reappear #% sooner",
        "regex": "map r",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941062,
        "name": "Favours Rerolled at Ritual Altars in Map have #% chance to cost no Tribute",
        "text": "Favours Rerolled at Ritual Altars in Map have #% chance to cost no Tribute",
        "regex": "no tr",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941063,
        "name": "Map also counts as a Desert Map",
        "text": "Map also counts as a Desert Map",
        "regex": "a des",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941064,
        "name": "Map also counts as a Forest Map",
        "text": "Map also counts as a Forest Map",
        "regex": "a for",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941065,
        "name": "Map also counts as a Grass Map",
        "text": "Map also counts as a Grass Map",
        "regex": "a gra",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941066,
        "name": "Map also counts as a Mountain Map",
        "text": "Map also counts as a Mountain Map",
        "regex": "a mou",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941067,
        "name": "Map also counts as a Swamp Map",
        "text": "Map also counts as a Swamp Map",
        "regex": "a swa",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941068,
        "name": "Map also counts as a Water Map",
        "text": "Map also counts as a Water Map",
        "regex": "a wat",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941070,
        "name": "Map Bosses are Hunted by Azmeri Spirits",
        "text": "Map Bosses are Hunted by Azmeri Spirits",
        "regex": "are h",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941071,
        "name": "Map Bosses grant #% increased Experience",
        "text": "Map Bosses grant #% increased Experience",
        "regex": "ses g",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941072,
        "name": "Map Bosses have # additional Modifier",
        "text": "Map Bosses have # additional Modifier",
        "regex": "ses h",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941112,
        "name": "Map contains # additional Azmeri Spirit",
        "text": "Map contains # additional Azmeri Spirit",
        "regex": "additional azmeri",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941077,
        "name": "Map contains # additional Rare Chests",
        "text": "Map contains # additional Rare Chests",
        "regex": "re ch",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941073,
        "name": "Map contains #% increased number of Runic Monster Markers",
        "text": "Map contains #% increased number of Runic Monster Markers",
        "regex": "of ru",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941074,
        "name": "Map contains an additional Abyss",
        "text": "Map contains an additional Abyss",
        "regex": "n additional ab",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941076,
        "name": "Map contains an additional Essence",
        "text": "Map contains an additional Essence",
        "regex": "s an additional e",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941078,
        "name": "Map contains an additional Shrine",
        "text": "Map contains an additional Shrine",
        "regex": "s an additional sh",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941080,
        "name": "Map contains an additional Summoning Circle",
        "text": "Map contains an additional Summoning Circle",
        "regex": "al su",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941081,
        "name": "Map has # additional random Modifier",
        "text": "Map has # additional random Modifier",
        "regex": "rando",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941083,
        "name": "Map has #% chance to contain four additional Abysses",
        "text": "Map has #% chance to contain four additional Abysses",
        "regex": "ain f",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941085,
        "name": "Map has #% increased chance to contain a Summoning Circle",
        "text": "Map has #% increased chance to contain a Summoning Circle",
        "regex": "a sum",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941086,
        "name": "Map has #% increased chance to contain Azmeri Spirits",
        "text": "Map has #% increased chance to contain Azmeri Spirits",
        "regex": "in az",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941087,
        "name": "Map has #% increased chance to contain Essences",
        "text": "Map has #% increased chance to contain Essences",
        "regex": "ain e",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941088,
        "name": "Map has #% increased chance to contain Rogue Exiles",
        "text": "Map has #% increased chance to contain Rogue Exiles",
        "regex": "ain r",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941089,
        "name": "Map has #% increased chance to contain Shrines",
        "text": "Map has #% increased chance to contain Shrines",
        "regex": "in sh",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941090,
        "name": "Map has #% increased chance to contain Strongboxes",
        "text": "Map has #% increased chance to contain Strongboxes",
        "regex": "in st",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941113,
        "name": "Map has #% increased Magic Monsters",
        "text": "Map has #% increased Magic Monsters",
        "regex": "magic monsters",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941091,
        "name": "Map has #% increased Monster Rarity",
        "text": "Map has #% increased Monster Rarity",
        "regex": "d monster r",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941092,
        "name": "Map has #% increased number of Rare Monsters",
        "text": "Map has #% increased number of Rare Monsters",
        "regex": "f rare m",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941093,
        "name": "Map is inhabited by # additional Rogue Exile",
        "text": "Map is inhabited by # additional Rogue Exile",
        "regex": "map i",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941114,
        "name": "Monsters from Verisium Remnants drop #% increased Verisium",
        "text": "Monsters from Verisium Remnants drop #% increased Verisium",
        "regex": "remnants drop",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941115,
        "name": "Monsters have #% increased Effectiveness",
        "text": "Monsters have #% increased Effectiveness",
        "regex": "effectiven",
        "avoidable": true,
        "affix": "prefix"
      },
      {
        "id": 941094,
        "name": "Monsters Sacrificed at Ritual Altars in Map grant #% increased Tribute",
        "text": "Monsters Sacrificed at Ritual Altars in Map grant #% increased Tribute",
        "regex": "sacri",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941096,
        "name": "Rerolling Favours at Ritual Altars in Map costs #% reduced Tribute",
        "text": "Rerolling Favours at Ritual Altars in Map costs #% reduced Tribute",
        "regex": "ling favours at",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941097,
        "name": "Revived Monsters from Ritual Altars in Map have #% increased chance to be Magic",
        "text": "Revived Monsters from Ritual Altars in Map have #% increased chance to be Magic",
        "regex": "be ma",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941098,
        "name": "Revived Monsters from Ritual Altars in Map have #% increased chance to be Rare",
        "text": "Revived Monsters from Ritual Altars in Map have #% increased chance to be Rare",
        "regex": "be ra",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941099,
        "name": "Ritual Altars in Map allow rerolling Favours an additional time",
        "text": "Ritual Altars in Map allow rerolling Favours an additional time",
        "regex": "allow",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941100,
        "name": "Ritual Favours in Map have #% increased chance to be Omens",
        "text": "Ritual Favours in Map have #% increased chance to be Omens",
        "regex": "be om",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941102,
        "name": "Slaying Rare Monsters in Map pauses the Delirium Mirror Timer for # seconds",
        "text": "Slaying Rare Monsters in Map pauses the Delirium Mirror Timer for # seconds",
        "regex": "slayi",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941103,
        "name": "The first unearthed Runic Monster will be a Rare Monster in Map",
        "text": "The first unearthed Runic Monster will be a Rare Monster in Map",
        "regex": "the f",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941116,
        "name": "Unique Monsters have # additional Rare Modifier",
        "text": "Unique Monsters have # additional Rare Modifier",
        "regex": "unique monsters have",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941104,
        "name": "Unstable Breaches in Map have #% increased chance to contain Vruun, Marshal of Xesht",
        "text": "Unstable Breaches in Map have #% increased chance to contain Vruun, Marshal of Xesht",
        "regex": "vruun",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941105,
        "name": "Unstable Breaches in Map spawn # additional Rare Monsters when Stabilised",
        "text": "Unstable Breaches in Map spawn # additional Rare Monsters when Stabilised",
        "regex": "stabi",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941106,
        "name": "Unstable Breaches in Map take an additional second to collapse after timer is filled",
        "text": "Unstable Breaches in Map take an additional second to collapse after timer is filled",
        "regex": "colla",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941107,
        "name": "Verisium Remnants have +#% chance to add an additional Runic Modifier in Map",
        "text": "Verisium Remnants have +#% chance to add an additional Runic Modifier in Map",
        "regex": "to ad",
        "avoidable": true,
        "affix": "suffix"
      },
      {
        "id": 941108,
        "name": "Wombgifts have #% chance to drop one Level higher in Map",
        "text": "Wombgifts have #% chance to drop one Level higher in Map",
        "regex": "one l",
        "avoidable": true,
        "affix": "suffix"
      }
    ]
  }
];

export default POE2_AFFIXES;
