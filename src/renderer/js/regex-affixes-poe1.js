// PoE1 regex-builder modifier data generated from https://poepricecheck.eu/tools/poe-map-regex/ (snapshot 2026-12-14).
// map: 192 lines (including 30 T17-only); logbook: 18 area bonuses/bosses + 60 explicit; heist: 97.
// Fragments are the shortest unique regex pieces from that tool; Want/Avoid apply per row.

export const POE1_AFFIXES = [
  {
    "name": "map",
    "tokens": [
      {
        "id": 930000,
        "name": "#% chance for Rare Monsters to Fracture on death T17",
        "text": "#% chance for Rare Monsters to Fracture on death T17",
        "regex": "for r",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930001,
        "name": "#% increased Magic Monsters",
        "text": "#% increased Magic Monsters",
        "regex": "d mag",
        "avoidable": true
      },
      {
        "id": 930002,
        "name": "#% increased Monster Attack Speed",
        "text": "#% increased Monster Attack Speed",
        "regex": "ter a",
        "avoidable": true
      },
      {
        "id": 930003,
        "name": "#% increased Monster Cast Speed",
        "text": "#% increased Monster Cast Speed",
        "regex": "r cas",
        "avoidable": true
      },
      {
        "id": 930004,
        "name": "#% increased Monster Damage",
        "text": "#% increased Monster Damage",
        "regex": "d monster d",
        "avoidable": true
      },
      {
        "id": 930005,
        "name": "#% increased Monster Movement Speed",
        "text": "#% increased Monster Movement Speed",
        "regex": "ter m",
        "avoidable": true
      },
      {
        "id": 930006,
        "name": "#% increased number of Rare Monsters",
        "text": "#% increased number of Rare Monsters",
        "regex": "of ra",
        "avoidable": true
      },
      {
        "id": 930007,
        "name": "#% less effect of Curses on Monsters",
        "text": "#% less effect of Curses on Monsters",
        "regex": "of cu",
        "avoidable": true
      },
      {
        "id": 930008,
        "name": "#% Monster Chaos Resistance",
        "text": "#% Monster Chaos Resistance",
        "regex": "ter ch",
        "avoidable": true
      },
      {
        "id": 930009,
        "name": "#% Monster Elemental Resistances",
        "text": "#% Monster Elemental Resistances",
        "regex": "ter e",
        "avoidable": true
      },
      {
        "id": 930010,
        "name": "#% Monster Physical Damage Reduction",
        "text": "#% Monster Physical Damage Reduction",
        "regex": "er ph",
        "avoidable": true
      },
      {
        "id": 930011,
        "name": "#% more Monster Life",
        "text": "#% more Monster Life",
        "regex": "ore mo",
        "avoidable": true
      },
      {
        "id": 930012,
        "name": "#% to Monster Critical Strike Multiplier",
        "text": "#% to Monster Critical Strike Multiplier",
        "regex": "to mo",
        "avoidable": true
      },
      {
        "id": 930013,
        "name": "All Damage from Monsters' Hits can Poison T17",
        "text": "All Damage from Monsters' Hits can Poison T17",
        "regex": "all d",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930014,
        "name": "All Legion monsters in Area must be released to claim Reward",
        "text": "All Legion monsters in Area must be released to claim Reward",
        "regex": "all l",
        "avoidable": true
      },
      {
        "id": 930015,
        "name": "All Magic and Normal Monsters in Area are in a Union of Souls",
        "text": "All Magic and Normal Monsters in Area are in a Union of Souls",
        "regex": "and n",
        "avoidable": true
      },
      {
        "id": 930016,
        "name": "All Monster Damage can Ignite, Freeze and Shock T17",
        "text": "All Monster Damage can Ignite, Freeze and Shock T17",
        "regex": "can i",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930017,
        "name": "All Monster Damage from Hits always Ignites",
        "text": "All Monster Damage from Hits always Ignites",
        "regex": "alway",
        "avoidable": true
      },
      {
        "id": 930018,
        "name": "All Strongboxes in Area must be opened to claim Reward",
        "text": "All Strongboxes in Area must be opened to claim Reward",
        "regex": "all s",
        "avoidable": true
      },
      {
        "id": 930019,
        "name": "Area contains # additional guarded Exquisite Vaal Vessels",
        "text": "Area contains # additional guarded Exquisite Vaal Vessels",
        "regex": "exqui",
        "avoidable": true
      },
      {
        "id": 930020,
        "name": "Area contains # additional pack of four Map Bosses",
        "text": "Area contains # additional pack of four Map Bosses",
        "regex": "ack o",
        "avoidable": true
      },
      {
        "id": 930021,
        "name": "Area contains # additional packs of four Map Bosses",
        "text": "Area contains # additional packs of four Map Bosses",
        "regex": "s of fo",
        "avoidable": true
      },
      {
        "id": 930022,
        "name": "Area contains # additional packs of Frogs",
        "text": "Area contains # additional packs of Frogs",
        "regex": "of fr",
        "avoidable": true
      },
      {
        "id": 930023,
        "name": "Area contains # additional Rare Monsters that create Frost Walls and Flee",
        "text": "Area contains # additional Rare Monsters that create Frost Walls and Flee",
        "regex": "frost",
        "avoidable": true
      },
      {
        "id": 930024,
        "name": "Area contains # Gigantic Rogue Exiles",
        "text": "Area contains # Gigantic Rogue Exiles",
        "regex": "gigan",
        "avoidable": true
      },
      {
        "id": 930025,
        "name": "Area contains a Bismuth Ore Deposit",
        "text": "Area contains a Bismuth Ore Deposit",
        "regex": "a bis",
        "avoidable": true
      },
      {
        "id": 930026,
        "name": "Area contains a Blight Encounter",
        "text": "Area contains a Blight Encounter",
        "regex": "a bli",
        "avoidable": true
      },
      {
        "id": 930027,
        "name": "Area contains additional packs of Restless Dead",
        "text": "Area contains additional packs of Restless Dead",
        "regex": "of re",
        "avoidable": true
      },
      {
        "id": 930028,
        "name": "Area contains an additional Legion Encounter",
        "text": "Area contains an additional Legion Encounter",
        "regex": "an ad",
        "avoidable": true
      },
      {
        "id": 930029,
        "name": "Area contains Drowning Orbs T17",
        "text": "Area contains Drowning Orbs T17",
        "regex": "drown",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930030,
        "name": "Area contains Einhar, Exilehunter",
        "text": "Area contains Einhar, Exilehunter",
        "regex": "einha",
        "avoidable": true
      },
      {
        "id": 930031,
        "name": "Area contains Labyrinth Hazards T17",
        "text": "Area contains Labyrinth Hazards T17",
        "regex": "labyr",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930032,
        "name": "Area contains many Detonation Totems",
        "text": "Area contains many Detonation Totems",
        "regex": "ny de",
        "avoidable": true
      },
      {
        "id": 930033,
        "name": "Area contains many Totems",
        "text": "Area contains many Totems",
        "regex": "any t",
        "avoidable": true
      },
      {
        "id": 930034,
        "name": "Area contains patches of moving Marked Ground, inflicting random Marks T17",
        "text": "Area contains patches of moving Marked Ground, inflicting random Marks T17",
        "regex": "of mo",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930035,
        "name": "Area contains Runes of the Searing Exarch T17",
        "text": "Area contains Runes of the Searing Exarch T17",
        "regex": "runes",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930036,
        "name": "Area contains The Elderslayers",
        "text": "Area contains The Elderslayers",
        "regex": "the e",
        "avoidable": true
      },
      {
        "id": 930037,
        "name": "Area contains The Feared",
        "text": "Area contains The Feared",
        "regex": "the f",
        "avoidable": true
      },
      {
        "id": 930038,
        "name": "Area contains two Unique Bosses",
        "text": "Area contains two Unique Bosses",
        "regex": "two u",
        "avoidable": true
      },
      {
        "id": 930039,
        "name": "Area contains Unstable Tentacle Fiends T17",
        "text": "Area contains Unstable Tentacle Fiends T17",
        "regex": "tenta",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930040,
        "name": "Area has # additional random Modifiers",
        "text": "Area has # additional random Modifiers",
        "regex": "l ran",
        "avoidable": true
      },
      {
        "id": 930041,
        "name": "Area has increased monster variety",
        "text": "Area has increased monster variety",
        "regex": "has i",
        "avoidable": true
      },
      {
        "id": 930042,
        "name": "Area has patches of Burning Ground",
        "text": "Area has patches of Burning Ground",
        "regex": "of bu",
        "avoidable": true
      },
      {
        "id": 930043,
        "name": "Area has patches of Chilled Ground",
        "text": "Area has patches of Chilled Ground",
        "regex": "of ch",
        "avoidable": true
      },
      {
        "id": 930044,
        "name": "Area has patches of Consecrated Ground",
        "text": "Area has patches of Consecrated Ground",
        "regex": "of co",
        "avoidable": true
      },
      {
        "id": 930045,
        "name": "Area has patches of desecrated ground",
        "text": "Area has patches of desecrated ground",
        "regex": "of de",
        "avoidable": true
      },
      {
        "id": 930046,
        "name": "Area has patches of Shocked Ground which increase Damage taken by #%",
        "text": "Area has patches of Shocked Ground which increase Damage taken by #%",
        "regex": "of sh",
        "avoidable": true
      },
      {
        "id": 930047,
        "name": "Area is affected by a Corrupting Tempest",
        "text": "Area is affected by a Corrupting Tempest",
        "regex": "is af",
        "avoidable": true
      },
      {
        "id": 930048,
        "name": "Area is infested with Fungal Growths",
        "text": "Area is infested with Fungal Growths",
        "regex": "infes",
        "avoidable": true
      },
      {
        "id": 930049,
        "name": "Area is Influenced by the Originator's Memories",
        "text": "Area is Influenced by the Originator's Memories",
        "regex": "influ",
        "avoidable": true
      },
      {
        "id": 930050,
        "name": "Area is inhabited by Abominations",
        "text": "Area is inhabited by Abominations",
        "regex": "by ab",
        "avoidable": true
      },
      {
        "id": 930051,
        "name": "Area is inhabited by Animals",
        "text": "Area is inhabited by Animals",
        "regex": "by an",
        "avoidable": true
      },
      {
        "id": 930052,
        "name": "Area is inhabited by Cultists of Kitava",
        "text": "Area is inhabited by Cultists of Kitava",
        "regex": "by cu",
        "avoidable": true
      },
      {
        "id": 930053,
        "name": "Area is inhabited by Demons",
        "text": "Area is inhabited by Demons",
        "regex": "by de",
        "avoidable": true
      },
      {
        "id": 930054,
        "name": "Area is inhabited by Ghosts",
        "text": "Area is inhabited by Ghosts",
        "regex": "by gh",
        "avoidable": true
      },
      {
        "id": 930055,
        "name": "Area is inhabited by Goatmen",
        "text": "Area is inhabited by Goatmen",
        "regex": "by go",
        "avoidable": true
      },
      {
        "id": 930056,
        "name": "Area is inhabited by Humanoids",
        "text": "Area is inhabited by Humanoids",
        "regex": "by hu",
        "avoidable": true
      },
      {
        "id": 930057,
        "name": "Area is inhabited by Lunaris fanatics",
        "text": "Area is inhabited by Lunaris fanatics",
        "regex": "by lu",
        "avoidable": true
      },
      {
        "id": 930058,
        "name": "Area is inhabited by Porcupines",
        "text": "Area is inhabited by Porcupines",
        "regex": "by po",
        "avoidable": true
      },
      {
        "id": 930059,
        "name": "Area is inhabited by ranged monsters",
        "text": "Area is inhabited by ranged monsters",
        "regex": "by ra",
        "avoidable": true
      },
      {
        "id": 930060,
        "name": "Area is inhabited by Sea Witches and their Spawn",
        "text": "Area is inhabited by Sea Witches and their Spawn",
        "regex": "by se",
        "avoidable": true
      },
      {
        "id": 930061,
        "name": "Area is inhabited by Skeletons",
        "text": "Area is inhabited by Skeletons",
        "regex": "by sk",
        "avoidable": true
      },
      {
        "id": 930062,
        "name": "Area is inhabited by Solaris fanatics",
        "text": "Area is inhabited by Solaris fanatics",
        "regex": "by so",
        "avoidable": true
      },
      {
        "id": 930063,
        "name": "Area is inhabited by Undead",
        "text": "Area is inhabited by Undead",
        "regex": "by un",
        "avoidable": true
      },
      {
        "id": 930064,
        "name": "Areas contain Ritual Altars",
        "text": "Areas contain Ritual Altars",
        "regex": "areas",
        "avoidable": true
      },
      {
        "id": 930065,
        "name": "Auras from Player Skills which affect Allies also affect Enemies T17",
        "text": "Auras from Player Skills which affect Allies also affect Enemies T17",
        "regex": "allie",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930066,
        "name": "Beyond Bosses cannot spawn",
        "text": "Beyond Bosses cannot spawn",
        "regex": "ond b",
        "avoidable": true
      },
      {
        "id": 930067,
        "name": "Buffs on Players expire #% faster",
        "text": "Buffs on Players expire #% faster",
        "regex": "on pl",
        "avoidable": true
      },
      {
        "id": 930068,
        "name": "Can be Anointed up to # times",
        "text": "Can be Anointed up to # times",
        "regex": "can b",
        "avoidable": true
      },
      {
        "id": 930069,
        "name": "Debuffs on Monsters expire #% faster T17",
        "text": "Debuffs on Monsters expire #% faster T17",
        "regex": "debuf",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930070,
        "name": "Delirium Reward Type: Armour",
        "text": "Delirium Reward Type: Armour",
        "regex": "pe: a",
        "avoidable": true
      },
      {
        "id": 930071,
        "name": "Delirium Reward Type: Currency",
        "text": "Delirium Reward Type: Currency",
        "regex": "pe: c",
        "avoidable": true
      },
      {
        "id": 930072,
        "name": "Delirium Reward Type: Divination Cards",
        "text": "Delirium Reward Type: Divination Cards",
        "regex": "divin",
        "avoidable": true
      },
      {
        "id": 930073,
        "name": "Delirium Reward Type: Fragments",
        "text": "Delirium Reward Type: Fragments",
        "regex": "fragm",
        "avoidable": true
      },
      {
        "id": 930074,
        "name": "Delirium Reward Type: Jewellery",
        "text": "Delirium Reward Type: Jewellery",
        "regex": "jewel",
        "avoidable": true
      },
      {
        "id": 930075,
        "name": "Delirium Reward Type: Map Items",
        "text": "Delirium Reward Type: Map Items",
        "regex": "map i",
        "avoidable": true
      },
      {
        "id": 930076,
        "name": "Delirium Reward Type: Unique Items",
        "text": "Delirium Reward Type: Unique Items",
        "regex": "pe: u",
        "avoidable": true
      },
      {
        "id": 930077,
        "name": "Delirium Reward Type: Weapons",
        "text": "Delirium Reward Type: Weapons",
        "regex": "weapo",
        "avoidable": true
      },
      {
        "id": 930078,
        "name": "Durability of Ichor Pumps in Area is #",
        "text": "Durability of Ichor Pumps in Area is #",
        "regex": "durab",
        "avoidable": true
      },
      {
        "id": 930079,
        "name": "Legion Monsters in Area have a Volatile Core",
        "text": "Legion Monsters in Area have a Volatile Core",
        "regex": "a vol",
        "avoidable": true
      },
      {
        "id": 930080,
        "name": "Map Boss is accompanied by a Synthesis Boss T17",
        "text": "Map Boss is accompanied by a Synthesis Boss T17",
        "regex": "is ac",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930081,
        "name": "Map's Item Quantity Modifiers also affect Blight Chest count at #% value",
        "text": "Map's Item Quantity Modifiers also affect Blight Chest count at #% value",
        "regex": "map's",
        "avoidable": true
      },
      {
        "id": 930082,
        "name": "Maven releases all Bosses at once",
        "text": "Maven releases all Bosses at once",
        "regex": "all b",
        "avoidable": true
      },
      {
        "id": 930083,
        "name": "Maximum number of Players in Area is one",
        "text": "Maximum number of Players in Area is one",
        "regex": "of pl",
        "avoidable": true
      },
      {
        "id": 930084,
        "name": "modifier from #% less to #% more, until Hit again",
        "text": "modifier from #% less to #% more, until Hit again",
        "regex": "until",
        "avoidable": true
      },
      {
        "id": 930085,
        "name": "Monster Damage Penetrates #% Elemental Resistances T17",
        "text": "Monster Damage Penetrates #% Elemental Resistances T17",
        "regex": "penet",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930086,
        "name": "Monsters are Hexproof",
        "text": "Monsters are Hexproof",
        "regex": "are h",
        "avoidable": true
      },
      {
        "id": 930087,
        "name": "Monsters Blind on Hit",
        "text": "Monsters Blind on Hit",
        "regex": "blind",
        "avoidable": true
      },
      {
        "id": 930088,
        "name": "Monsters can only be Damaged while within # metres of a Player",
        "text": "Monsters can only be Damaged while within # metres of a Player",
        "regex": "be da",
        "avoidable": true
      },
      {
        "id": 930089,
        "name": "Monsters cannot be Leeched from",
        "text": "Monsters cannot be Leeched from",
        "regex": "be le",
        "avoidable": true
      },
      {
        "id": 930090,
        "name": "Monsters cannot be Stunned",
        "text": "Monsters cannot be Stunned",
        "regex": "be st",
        "avoidable": true
      },
      {
        "id": 930091,
        "name": "Monsters cannot be Taunted",
        "text": "Monsters cannot be Taunted",
        "regex": "be ta",
        "avoidable": true
      },
      {
        "id": 930092,
        "name": "Monsters deal #% extra Physical Damage as Cold",
        "text": "Monsters deal #% extra Physical Damage as Cold",
        "regex": "s col",
        "avoidable": true
      },
      {
        "id": 930093,
        "name": "Monsters deal #% extra Physical Damage as Fire",
        "text": "Monsters deal #% extra Physical Damage as Fire",
        "regex": "as fi",
        "avoidable": true
      },
      {
        "id": 930094,
        "name": "Monsters deal #% extra Physical Damage as Lightning",
        "text": "Monsters deal #% extra Physical Damage as Lightning",
        "regex": "as li",
        "avoidable": true
      },
      {
        "id": 930095,
        "name": "Monsters fire # additional Projectiles",
        "text": "Monsters fire # additional Projectiles",
        "regex": "rs fi",
        "avoidable": true
      },
      {
        "id": 930096,
        "name": "Monsters from Beyond create Desecrated Ground",
        "text": "Monsters from Beyond create Desecrated Ground",
        "regex": "ond c",
        "avoidable": true
      },
      {
        "id": 930097,
        "name": "Monsters gain #% of Maximum Life as Extra Maximum Energy Shield",
        "text": "Monsters gain #% of Maximum Life as Extra Maximum Energy Shield",
        "regex": "f max",
        "avoidable": true
      },
      {
        "id": 930098,
        "name": "Monsters gain #% of their Physical Damage as Extra Chaos Damage",
        "text": "Monsters gain #% of their Physical Damage as Extra Chaos Damage",
        "regex": "tra c",
        "avoidable": true
      },
      {
        "id": 930099,
        "name": "Monsters gain #% of their Physical Damage as Extra Damage of a random Element T17",
        "text": "Monsters gain #% of their Physical Damage as Extra Damage of a random Element T17",
        "regex": "age o",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930100,
        "name": "Monsters gain a Frenzy Charge on Hit",
        "text": "Monsters gain a Frenzy Charge on Hit",
        "regex": "a fre",
        "avoidable": true
      },
      {
        "id": 930101,
        "name": "Monsters gain a Power Charge on Hit",
        "text": "Monsters gain a Power Charge on Hit",
        "regex": "a pow",
        "avoidable": true
      },
      {
        "id": 930102,
        "name": "Monsters gain an Endurance Charge on Hit",
        "text": "Monsters gain an Endurance Charge on Hit",
        "regex": "e charge o",
        "avoidable": true
      },
      {
        "id": 930103,
        "name": "Monsters gain an Endurance Charge when hit",
        "text": "Monsters gain an Endurance Charge when hit",
        "regex": "rge w",
        "avoidable": true
      },
      {
        "id": 930104,
        "name": "Monsters have # to Maximum Endurance Charges T17",
        "text": "Monsters have # to Maximum Endurance Charges T17",
        "regex": "m end",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930105,
        "name": "Monsters have # to Maximum Frenzy Charges T17",
        "text": "Monsters have # to Maximum Frenzy Charges T17",
        "regex": "mum f",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930106,
        "name": "Monsters have # to Maximum Power Charges T17",
        "text": "Monsters have # to Maximum Power Charges T17",
        "regex": "mum p",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930107,
        "name": "Monsters have #% chance to Avoid Elemental Ailments",
        "text": "Monsters have #% chance to Avoid Elemental Ailments",
        "regex": "ailme",
        "avoidable": true
      },
      {
        "id": 930108,
        "name": "Monsters have #% Chance to Block Attack Damage T17",
        "text": "Monsters have #% Chance to Block Attack Damage T17",
        "regex": "ock a",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930109,
        "name": "Monsters have #% chance to Suppress Spell Damage",
        "text": "Monsters have #% chance to Suppress Spell Damage",
        "regex": "to su",
        "avoidable": true
      },
      {
        "id": 930110,
        "name": "Monsters have #% increased Accuracy Rating",
        "text": "Monsters have #% increased Accuracy Rating",
        "regex": "ed ac",
        "avoidable": true
      },
      {
        "id": 930111,
        "name": "Monsters have #% increased Area of Effect",
        "text": "Monsters have #% increased Area of Effect",
        "regex": "ve .*% increased ar",
        "avoidable": true
      },
      {
        "id": 930112,
        "name": "Monsters have #% increased Critical Strike Chance",
        "text": "Monsters have #% increased Critical Strike Chance",
        "regex": "sed c",
        "avoidable": true
      },
      {
        "id": 930113,
        "name": "Monsters have #% increased Poison Duration T17",
        "text": "Monsters have #% increased Poison Duration T17",
        "regex": "durat",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930114,
        "name": "Monsters have a #% chance to avoid Poison, Impale, and Bleeding",
        "text": "Monsters have a #% chance to avoid Poison, Impale, and Bleeding",
        "regex": "and b",
        "avoidable": true
      },
      {
        "id": 930115,
        "name": "Monsters have a #% chance to Ignite, Freeze and Shock on Hit",
        "text": "Monsters have a #% chance to Ignite, Freeze and Shock on Hit",
        "regex": "to ig",
        "avoidable": true
      },
      {
        "id": 930116,
        "name": "Monsters Hinder on Hit with Spells",
        "text": "Monsters Hinder on Hit with Spells",
        "regex": "hinde",
        "avoidable": true
      },
      {
        "id": 930117,
        "name": "Monsters Ignite, Freeze and Shock on Hit",
        "text": "Monsters Ignite, Freeze and Shock on Hit",
        "regex": "rs ig",
        "avoidable": true
      },
      {
        "id": 930118,
        "name": "Monsters inflict # Grasping Vines on Hit T17",
        "text": "Monsters inflict # Grasping Vines on Hit T17",
        "regex": "grasp",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930119,
        "name": "Monsters inflict Petrification for # seconds on hit",
        "text": "Monsters inflict Petrification for # seconds on hit",
        "regex": "petri",
        "avoidable": true
      },
      {
        "id": 930120,
        "name": "Monsters Inflict Withered for # seconds on Hit",
        "text": "Monsters Inflict Withered for # seconds on Hit",
        "regex": "withe",
        "avoidable": true
      },
      {
        "id": 930121,
        "name": "Monsters Kill things with #% or lower Life on Hit",
        "text": "Monsters Kill things with #% or lower Life on Hit",
        "regex": "thing",
        "avoidable": true
      },
      {
        "id": 930122,
        "name": "Monsters Maim on Hit with Attacks",
        "text": "Monsters Maim on Hit with Attacks",
        "regex": "ers m",
        "avoidable": true
      },
      {
        "id": 930123,
        "name": "Monsters Poison on Hit",
        "text": "Monsters Poison on Hit",
        "regex": "ers p",
        "avoidable": true
      },
      {
        "id": 930124,
        "name": "Monsters steal Power, Frenzy and Endurance charges on Hit",
        "text": "Monsters steal Power, Frenzy and Endurance charges on Hit",
        "regex": "steal",
        "avoidable": true
      },
      {
        "id": 930125,
        "name": "Monsters take #% reduced Extra Damage from Critical Strikes",
        "text": "Monsters take #% reduced Extra Damage from Critical Strikes",
        "regex": "rs ta",
        "avoidable": true
      },
      {
        "id": 930126,
        "name": "Monsters' Action Speed cannot be modified to below Base Value",
        "text": "Monsters' Action Speed cannot be modified to below Base Value",
        "regex": "actio",
        "avoidable": true
      },
      {
        "id": 930127,
        "name": "Monsters' Attacks have #% chance to Impale on Hit",
        "text": "Monsters' Attacks have #% chance to Impale on Hit",
        "regex": "to im",
        "avoidable": true
      },
      {
        "id": 930128,
        "name": "Monsters' Movement Speed cannot be modified to below Base Value",
        "text": "Monsters' Movement Speed cannot be modified to below Base Value",
        "regex": "s' mov",
        "avoidable": true
      },
      {
        "id": 930129,
        "name": "Monsters' Projectiles can Chain when colliding with Terrain",
        "text": "Monsters' Projectiles can Chain when colliding with Terrain",
        "regex": "can c",
        "avoidable": true
      },
      {
        "id": 930130,
        "name": "Monsters' skills Chain # additional times",
        "text": "Monsters' skills Chain # additional times",
        "regex": "rs' s",
        "avoidable": true
      },
      {
        "id": 930131,
        "name": "Must fully complete all Ritual Encounters in Area to claim Reward",
        "text": "Must fully complete all Ritual Encounters in Area to claim Reward",
        "regex": "compl",
        "avoidable": true
      },
      {
        "id": 930132,
        "name": "Must successfully defend all Ichor Pumps in Area to claim Reward",
        "text": "Must successfully defend all Ichor Pumps in Area to claim Reward",
        "regex": "succe",
        "avoidable": true
      },
      {
        "id": 930133,
        "name": "Natural inhabitants of this area have been removed",
        "text": "Natural inhabitants of this area have been removed",
        "regex": "natur",
        "avoidable": true
      },
      {
        "id": 930134,
        "name": "Non-Unique Equipment found in Area drops as Currency instead",
        "text": "Non-Unique Equipment found in Area drops as Currency instead",
        "regex": "non-u",
        "avoidable": true
      },
      {
        "id": 930135,
        "name": "Only opens # Portal to Area",
        "text": "Only opens # Portal to Area",
        "regex": "al to",
        "avoidable": true
      },
      {
        "id": 930136,
        "name": "Only opens # Portals to Area",
        "text": "Only opens # Portals to Area",
        "regex": "rtals",
        "avoidable": true
      },
      {
        "id": 930137,
        "name": "Players are assaulted by Bloodstained Sawblades T17",
        "text": "Players are assaulted by Bloodstained Sawblades T17",
        "regex": "by bl",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930138,
        "name": "Players are assaulted by many dangerous Apparitions",
        "text": "Players are assaulted by many dangerous Apparitions",
        "regex": "by ma",
        "avoidable": true
      },
      {
        "id": 930139,
        "name": "Players are Cursed with Elemental Weakness",
        "text": "Players are Cursed with Elemental Weakness",
        "regex": "weakn",
        "avoidable": true
      },
      {
        "id": 930140,
        "name": "Players are Cursed with Enfeeble",
        "text": "Players are Cursed with Enfeeble",
        "regex": "enfee",
        "avoidable": true
      },
      {
        "id": 930141,
        "name": "Players are Cursed with Temporal Chains",
        "text": "Players are Cursed with Temporal Chains",
        "regex": "h tem",
        "avoidable": true
      },
      {
        "id": 930142,
        "name": "Players are Cursed with Vulnerability",
        "text": "Players are Cursed with Vulnerability",
        "regex": "vulne",
        "avoidable": true
      },
      {
        "id": 930143,
        "name": "Players are targeted by a Meteor when they use a Flask T17",
        "text": "Players are targeted by a Meteor when they use a Flask T17",
        "regex": "targe",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930144,
        "name": "Players cannot Block",
        "text": "Players cannot Block",
        "regex": "ot bl",
        "avoidable": true
      },
      {
        "id": 930145,
        "name": "Players cannot Evade",
        "text": "Players cannot Evade",
        "regex": "evade",
        "avoidable": true
      },
      {
        "id": 930146,
        "name": "Players cannot gain Flask Charges",
        "text": "Players cannot gain Flask Charges",
        "regex": "in fl",
        "avoidable": true
      },
      {
        "id": 930147,
        "name": "Players cannot inflict Exposure",
        "text": "Players cannot inflict Exposure",
        "regex": "expos",
        "avoidable": true
      },
      {
        "id": 930148,
        "name": "Players cannot Recover Life or Energy Shield above #% during Rituals in Area",
        "text": "Players cannot Recover Life or Energy Shield above #% during Rituals in Area",
        "regex": "above",
        "avoidable": true
      },
      {
        "id": 930149,
        "name": "Players cannot Regenerate Life, Mana or Energy Shield",
        "text": "Players cannot Regenerate Life, Mana or Energy Shield",
        "regex": "regen",
        "avoidable": true
      },
      {
        "id": 930150,
        "name": "Players cannot Suppress Spell Damage",
        "text": "Players cannot Suppress Spell Damage",
        "regex": "ot su",
        "avoidable": true
      },
      {
        "id": 930151,
        "name": "Players do not gain Experience",
        "text": "Players do not gain Experience",
        "regex": "do no",
        "avoidable": true
      },
      {
        "id": 930152,
        "name": "Players gain #% reduced Flask Charges",
        "text": "Players gain #% reduced Flask Charges",
        "regex": "ced f",
        "avoidable": true
      },
      {
        "id": 930153,
        "name": "Players gain Instability on Kill",
        "text": "Players gain Instability on Kill",
        "regex": "insta",
        "avoidable": true
      },
      {
        "id": 930154,
        "name": "Players have #% less Accuracy Rating",
        "text": "Players have #% less Accuracy Rating",
        "regex": "ss ac",
        "avoidable": true
      },
      {
        "id": 930155,
        "name": "Players have #% less Area of Effect",
        "text": "Players have #% less Area of Effect",
        "regex": "ss are",
        "avoidable": true
      },
      {
        "id": 930156,
        "name": "Players have #% less Armour",
        "text": "Players have #% less Armour",
        "regex": "s arm",
        "avoidable": true
      },
      {
        "id": 930157,
        "name": "Players have #% less Cooldown Recovery Rate",
        "text": "Players have #% less Cooldown Recovery Rate",
        "regex": "coold",
        "avoidable": true
      },
      {
        "id": 930158,
        "name": "Players have #% less Defences T17",
        "text": "Players have #% less Defences T17",
        "regex": "s def",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930159,
        "name": "Players have #% less effect of Flasks applied to them T17",
        "text": "Players have #% less effect of Flasks applied to them T17",
        "regex": "of fl",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930160,
        "name": "Players have #% less Recovery Rate of Life and Energy Shield",
        "text": "Players have #% less Recovery Rate of Life and Energy Shield",
        "regex": "of li",
        "avoidable": true
      },
      {
        "id": 930161,
        "name": "Players have #% reduced Chance to Block",
        "text": "Players have #% reduced Chance to Block",
        "regex": "d chan",
        "avoidable": true
      },
      {
        "id": 930162,
        "name": "Players have #% reduced Character Size",
        "text": "Players have #% reduced Character Size",
        "regex": "chara",
        "avoidable": true
      },
      {
        "id": 930163,
        "name": "Players have #% reduced effect of Non-Curse Auras from Skills",
        "text": "Players have #% reduced effect of Non-Curse Auras from Skills",
        "regex": "of no",
        "avoidable": true
      },
      {
        "id": 930164,
        "name": "Players have #% reduced Maximum total Life, Mana and Energy Shield Recovery per second from Leech T17",
        "text": "Players have #% reduced Maximum total Life, Mana and Energy Shield Recovery per second from Leech T17",
        "regex": "total",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930165,
        "name": "Players have #% reduced Movement Speed",
        "text": "Players have #% reduced Movement Speed",
        "regex": "d mov",
        "avoidable": true
      },
      {
        "id": 930166,
        "name": "Players have #% to all maximum Resistances",
        "text": "Players have #% to all maximum Resistances",
        "regex": "to al",
        "avoidable": true
      },
      {
        "id": 930167,
        "name": "Players have #% to amount of Suppressed Spell Damage Prevented",
        "text": "Players have #% to amount of Suppressed Spell Damage Prevented",
        "regex": "to am",
        "avoidable": true
      },
      {
        "id": 930168,
        "name": "Players have Shroud Walker",
        "text": "Players have Shroud Walker",
        "regex": "shrou",
        "avoidable": true
      },
      {
        "id": 930169,
        "name": "Players in Area are #% Delirious",
        "text": "Players in Area are #% Delirious",
        "regex": "lirio",
        "avoidable": true
      },
      {
        "id": 930170,
        "name": "Players' modifiers to Light Radius also apply to this range",
        "text": "Players' modifiers to Light Radius also apply to this range",
        "regex": "to li",
        "avoidable": true
      },
      {
        "id": 930171,
        "name": "Players' Travel Skills are Disabled",
        "text": "Players' Travel Skills are Disabled",
        "regex": "are d",
        "avoidable": true
      },
      {
        "id": 930172,
        "name": "Rare and Unique Monsters in Area are Possessed by # to # Tormented Spirits and their Minions are Touched",
        "text": "Rare and Unique Monsters in Area are Possessed by # to # Tormented Spirits and their Minions are Touched",
        "regex": "and u",
        "avoidable": true
      },
      {
        "id": 930173,
        "name": "Rare Monsters each have # additional Modifier T17",
        "text": "Rare Monsters each have # additional Modifier T17",
        "regex": "rs ea",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930174,
        "name": "Rare Monsters each have # additional Modifiers",
        "text": "Rare Monsters each have # additional Modifiers",
        "regex": "l modifiers",
        "avoidable": true
      },
      {
        "id": 930175,
        "name": "Rare Monsters have #% chance to spawn a Duplicate of Map Boss on Death",
        "text": "Rare Monsters have #% chance to spawn a Duplicate of Map Boss on Death",
        "regex": "to sp",
        "avoidable": true
      },
      {
        "id": 930176,
        "name": "Rare Monsters have Elemental Thorns reflecting # Elemental Damage",
        "text": "Rare Monsters have Elemental Thorns reflecting # Elemental Damage",
        "regex": "ve el",
        "avoidable": true
      },
      {
        "id": 930177,
        "name": "Rare Monsters have Essence effects",
        "text": "Rare Monsters have Essence effects",
        "regex": "essen",
        "avoidable": true
      },
      {
        "id": 930178,
        "name": "Rare Monsters have Physical Thorns reflecting # Physical Damage",
        "text": "Rare Monsters have Physical Thorns reflecting # Physical Damage",
        "regex": "ave p",
        "avoidable": true
      },
      {
        "id": 930179,
        "name": "Rare Monsters have Volatile Cores T17",
        "text": "Rare Monsters have Volatile Cores T17",
        "regex": "cores",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930180,
        "name": "Rare monsters in area are Shaper-Touched T17",
        "text": "Rare monsters in area are Shaper-Touched T17",
        "regex": "are s",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930181,
        "name": "Rare monsters in area Temporarily Revive on death T17",
        "text": "Rare monsters in area Temporarily Revive on death T17",
        "regex": "reviv",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930182,
        "name": "Slaying Enemies close together can attract monsters from Beyond this realm",
        "text": "Slaying Enemies close together can attract monsters from Beyond this realm",
        "regex": "slayi",
        "avoidable": true
      },
      {
        "id": 930183,
        "name": "The Maven interferes with Players T17",
        "text": "The Maven interferes with Players T17",
        "regex": "the m",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930184,
        "name": "Unique Boss deals #% increased Damage",
        "text": "Unique Boss deals #% increased Damage",
        "regex": "deals",
        "avoidable": true
      },
      {
        "id": 930185,
        "name": "Unique Boss has #% increased Area of Effect",
        "text": "Unique Boss has #% increased Area of Effect",
        "regex": "as .*% increased ar",
        "avoidable": true
      },
      {
        "id": 930186,
        "name": "Unique Boss has #% increased Attack and Cast Speed",
        "text": "Unique Boss has #% increased Attack and Cast Speed",
        "regex": "ed at",
        "avoidable": true
      },
      {
        "id": 930187,
        "name": "Unique Boss has #% increased Life",
        "text": "Unique Boss has #% increased Life",
        "regex": "sed l",
        "avoidable": true
      },
      {
        "id": 930188,
        "name": "Unique Bosses are Possessed",
        "text": "Unique Bosses are Possessed",
        "regex": "es ar",
        "avoidable": true
      },
      {
        "id": 930189,
        "name": "Unique Monsters have a random Shrine Buff T17",
        "text": "Unique Monsters have a random Shrine Buff T17",
        "regex": "shrin",
        "avoidable": true,
        "t17": true
      },
      {
        "id": 930190,
        "name": "Unstable Players eventually detonate",
        "text": "Unstable Players eventually detonate",
        "regex": "ble p",
        "avoidable": true
      },
      {
        "id": 930191,
        "name": "When Hit, Players gain a random Movement Speed",
        "text": "When Hit, Players gain a random Movement Speed",
        "regex": "it, p",
        "avoidable": true
      }
    ]
  },
  {
    "name": "logbook",
    "tokens": [
      {
        "id": 931000,
        "name": "#% increased Explosive Placement Range",
        "text": "#% increased Explosive Placement Range",
        "regex": "place",
        "avoidable": true
      },
      {
        "id": 931001,
        "name": "#% increased Explosive Radius",
        "text": "#% increased Explosive Radius",
        "regex": "radiu",
        "avoidable": true
      },
      {
        "id": 931002,
        "name": "#% increased number of Explosives",
        "text": "#% increased number of Explosives",
        "regex": "of ex",
        "avoidable": true
      },
      {
        "id": 931003,
        "name": "#% increased quantity of Artifacts dropped by Monsters",
        "text": "#% increased quantity of Artifacts dropped by Monsters",
        "regex": "of ar",
        "avoidable": true
      },
      {
        "id": 931004,
        "name": "#% increased Quantity of Vendor Refresh Currencies dropped by Monsters in Area",
        "text": "#% increased Quantity of Vendor Refresh Currencies dropped by Monsters in Area",
        "regex": "of ve",
        "avoidable": true
      },
      {
        "id": 931005,
        "name": "Area contains # additional Afarud Commander Monster Marker",
        "text": "Area contains # additional Afarud Commander Monster Marker",
        "regex": "comma",
        "avoidable": true
      },
      {
        "id": 931006,
        "name": "Area contains # additional Afarud Monster Markers",
        "text": "Area contains # additional Afarud Monster Markers",
        "regex": "rud m",
        "avoidable": true
      },
      {
        "id": 931007,
        "name": "Area contains # additional Chest Markers",
        "text": "Area contains # additional Chest Markers",
        "regex": "nal c",
        "avoidable": true
      },
      {
        "id": 931008,
        "name": "Area contains #% increased number of Monster Markers",
        "text": "Area contains #% increased number of Monster Markers",
        "regex": "of mo",
        "avoidable": true
      },
      {
        "id": 931009,
        "name": "Area contains #% increased number of Remnants",
        "text": "Area contains #% increased number of Remnants",
        "regex": "of re",
        "avoidable": true
      },
      {
        "id": 931010,
        "name": "Area contains #% increased number of Runic Monster Markers",
        "text": "Area contains #% increased number of Runic Monster Markers",
        "regex": "of ru",
        "avoidable": true
      },
      {
        "id": 931011,
        "name": "Area contains an additional Underground Area",
        "text": "Area contains an additional Underground Area",
        "regex": "ins a",
        "avoidable": true
      },
      {
        "id": 931012,
        "name": "Area contains Medved, Feller of Heroes",
        "text": "Area contains Medved, Feller of Heroes",
        "regex": "medve",
        "avoidable": true
      },
      {
        "id": 931013,
        "name": "Area contains Olroth, Origin of the Fall",
        "text": "Area contains Olroth, Origin of the Fall",
        "regex": "olrot",
        "avoidable": true
      },
      {
        "id": 931014,
        "name": "Area contains Uhtred, Covetous Traitor",
        "text": "Area contains Uhtred, Covetous Traitor",
        "regex": "uhtre",
        "avoidable": true
      },
      {
        "id": 931015,
        "name": "Area contains Vorana, Last to Fall",
        "text": "Area contains Vorana, Last to Fall",
        "regex": "voran",
        "avoidable": true
      },
      {
        "id": 931016,
        "name": "Excavated Chests have a #% chance to contain twice as many Items",
        "text": "Excavated Chests have a #% chance to contain twice as many Items",
        "regex": "excav",
        "avoidable": true
      },
      {
        "id": 931017,
        "name": "Remnants have #% chance to have an additional Suffix Modifier",
        "text": "Remnants have #% chance to have an additional Suffix Modifier",
        "regex": "to ha",
        "avoidable": true
      },
      {
        "id": 931018,
        "name": "#% increased Monster Attack Speed",
        "text": "#% increased Monster Attack Speed",
        "regex": "ter a",
        "avoidable": true
      },
      {
        "id": 931019,
        "name": "#% increased Monster Cast Speed",
        "text": "#% increased Monster Cast Speed",
        "regex": "er ca",
        "avoidable": true
      },
      {
        "id": 931020,
        "name": "#% increased Monster Damage",
        "text": "#% increased Monster Damage",
        "regex": "ter d",
        "avoidable": true
      },
      {
        "id": 931021,
        "name": "#% increased Monster Movement Speed",
        "text": "#% increased Monster Movement Speed",
        "regex": "r mov",
        "avoidable": true
      },
      {
        "id": 931022,
        "name": "#% less effect of Curses on Monsters",
        "text": "#% less effect of Curses on Monsters",
        "regex": "of cu",
        "avoidable": true
      },
      {
        "id": 931023,
        "name": "#% Monster Chaos Resistance",
        "text": "#% Monster Chaos Resistance",
        "regex": "aos r",
        "avoidable": true
      },
      {
        "id": 931024,
        "name": "#% Monster Elemental Resistances",
        "text": "#% Monster Elemental Resistances",
        "regex": "ter e",
        "avoidable": true
      },
      {
        "id": 931025,
        "name": "#% Monster Physical Damage Reduction",
        "text": "#% Monster Physical Damage Reduction",
        "regex": "er ph",
        "avoidable": true
      },
      {
        "id": 931026,
        "name": "#% more Monster Life",
        "text": "#% more Monster Life",
        "regex": "ore m",
        "avoidable": true
      },
      {
        "id": 931027,
        "name": "#% to Monster Critical Strike Multiplier",
        "text": "#% to Monster Critical Strike Multiplier",
        "regex": "to mo",
        "avoidable": true
      },
      {
        "id": 931028,
        "name": "Area has patches of Burning Ground",
        "text": "Area has patches of Burning Ground",
        "regex": "of bu",
        "avoidable": true
      },
      {
        "id": 931029,
        "name": "Area has patches of Chilled Ground",
        "text": "Area has patches of Chilled Ground",
        "regex": "of ch",
        "avoidable": true
      },
      {
        "id": 931030,
        "name": "Area has patches of Consecrated Ground",
        "text": "Area has patches of Consecrated Ground",
        "regex": "of co",
        "avoidable": true
      },
      {
        "id": 931031,
        "name": "Area has patches of desecrated ground",
        "text": "Area has patches of desecrated ground",
        "regex": "of de",
        "avoidable": true
      },
      {
        "id": 931032,
        "name": "Area has patches of Shocked Ground which increase Damage taken by #%",
        "text": "Area has patches of Shocked Ground which increase Damage taken by #%",
        "regex": "of sh",
        "avoidable": true
      },
      {
        "id": 931033,
        "name": "Buffs on Players expire #% faster",
        "text": "Buffs on Players expire #% faster",
        "regex": "buffs",
        "avoidable": true
      },
      {
        "id": 931034,
        "name": "Monsters Blind on Hit",
        "text": "Monsters Blind on Hit",
        "regex": "ers b",
        "avoidable": true
      },
      {
        "id": 931035,
        "name": "Monsters cannot be Stunned",
        "text": "Monsters cannot be Stunned",
        "regex": "be st",
        "avoidable": true
      },
      {
        "id": 931036,
        "name": "Monsters cannot be Taunted",
        "text": "Monsters cannot be Taunted",
        "regex": "be ta",
        "avoidable": true
      },
      {
        "id": 931037,
        "name": "Monsters deal #% extra Physical Damage as Cold",
        "text": "Monsters deal #% extra Physical Damage as Cold",
        "regex": "as co",
        "avoidable": true
      },
      {
        "id": 931038,
        "name": "Monsters deal #% extra Physical Damage as Fire",
        "text": "Monsters deal #% extra Physical Damage as Fire",
        "regex": "as fi",
        "avoidable": true
      },
      {
        "id": 931039,
        "name": "Monsters deal #% extra Physical Damage as Lightning",
        "text": "Monsters deal #% extra Physical Damage as Lightning",
        "regex": "as li",
        "avoidable": true
      },
      {
        "id": 931040,
        "name": "Monsters fire # additional Projectiles",
        "text": "Monsters fire # additional Projectiles",
        "regex": "proje",
        "avoidable": true
      },
      {
        "id": 931041,
        "name": "Monsters gain #% of Maximum Life as Extra Maximum Energy Shield",
        "text": "Monsters gain #% of Maximum Life as Extra Maximum Energy Shield",
        "regex": "of ma",
        "avoidable": true
      },
      {
        "id": 931042,
        "name": "Monsters gain #% of their Physical Damage as Extra Chaos Damage",
        "text": "Monsters gain #% of their Physical Damage as Extra Chaos Damage",
        "regex": "their",
        "avoidable": true
      },
      {
        "id": 931043,
        "name": "Monsters gain a Frenzy Charge on Hit",
        "text": "Monsters gain a Frenzy Charge on Hit",
        "regex": "a fre",
        "avoidable": true
      },
      {
        "id": 931044,
        "name": "Monsters gain a Power Charge on Hit",
        "text": "Monsters gain a Power Charge on Hit",
        "regex": "a pow",
        "avoidable": true
      },
      {
        "id": 931045,
        "name": "Monsters gain an Endurance Charge on Hit",
        "text": "Monsters gain an Endurance Charge on Hit",
        "regex": "an en",
        "avoidable": true
      },
      {
        "id": 931046,
        "name": "Monsters have #% chance to Suppress Spell Damage",
        "text": "Monsters have #% chance to Suppress Spell Damage",
        "regex": "to su",
        "avoidable": true
      },
      {
        "id": 931047,
        "name": "Monsters have #% increased Accuracy Rating",
        "text": "Monsters have #% increased Accuracy Rating",
        "regex": "ed ac",
        "avoidable": true
      },
      {
        "id": 931048,
        "name": "Monsters have #% increased Area of Effect",
        "text": "Monsters have #% increased Area of Effect",
        "regex": "ed ar",
        "avoidable": true
      },
      {
        "id": 931049,
        "name": "Monsters have #% increased Critical Strike Chance",
        "text": "Monsters have #% increased Critical Strike Chance",
        "regex": "sed c",
        "avoidable": true
      },
      {
        "id": 931050,
        "name": "Monsters have a #% chance to avoid Poison, Impale, and Bleeding",
        "text": "Monsters have a #% chance to avoid Poison, Impale, and Bleeding",
        "regex": "to av",
        "avoidable": true
      },
      {
        "id": 931051,
        "name": "Monsters have a #% chance to Ignite, Freeze and Shock on Hit",
        "text": "Monsters have a #% chance to Ignite, Freeze and Shock on Hit",
        "regex": "to ig",
        "avoidable": true
      },
      {
        "id": 931052,
        "name": "Monsters Hinder on Hit with Spells",
        "text": "Monsters Hinder on Hit with Spells",
        "regex": "hinde",
        "avoidable": true
      },
      {
        "id": 931053,
        "name": "Monsters Maim on Hit with Attacks",
        "text": "Monsters Maim on Hit with Attacks",
        "regex": "ers m",
        "avoidable": true
      },
      {
        "id": 931054,
        "name": "Monsters Poison on Hit",
        "text": "Monsters Poison on Hit",
        "regex": "ers p",
        "avoidable": true
      },
      {
        "id": 931055,
        "name": "Monsters steal Power, Frenzy and Endurance charges on Hit",
        "text": "Monsters steal Power, Frenzy and Endurance charges on Hit",
        "regex": "steal",
        "avoidable": true
      },
      {
        "id": 931056,
        "name": "Monsters take #% reduced Extra Damage from Critical Strikes",
        "text": "Monsters take #% reduced Extra Damage from Critical Strikes",
        "regex": "ers t",
        "avoidable": true
      },
      {
        "id": 931057,
        "name": "Monsters' Action Speed cannot be modified to below Base Value",
        "text": "Monsters' Action Speed cannot be modified to below Base Value",
        "regex": "actio",
        "avoidable": true
      },
      {
        "id": 931058,
        "name": "Monsters' Attacks have #% chance to Impale on Hit",
        "text": "Monsters' Attacks have #% chance to Impale on Hit",
        "regex": "to im",
        "avoidable": true
      },
      {
        "id": 931059,
        "name": "Monsters' Movement Speed cannot be modified to below Base Value",
        "text": "Monsters' Movement Speed cannot be modified to below Base Value",
        "regex": "rs' m",
        "avoidable": true
      },
      {
        "id": 931060,
        "name": "Monsters' skills Chain # additional times",
        "text": "Monsters' skills Chain # additional times",
        "regex": "times",
        "avoidable": true
      },
      {
        "id": 931061,
        "name": "Players are Cursed with Elemental Weakness",
        "text": "Players are Cursed with Elemental Weakness",
        "regex": "weakn",
        "avoidable": true
      },
      {
        "id": 931062,
        "name": "Players are Cursed with Enfeeble",
        "text": "Players are Cursed with Enfeeble",
        "regex": "enfee",
        "avoidable": true
      },
      {
        "id": 931063,
        "name": "Players are Cursed with Temporal Chains",
        "text": "Players are Cursed with Temporal Chains",
        "regex": "tempo",
        "avoidable": true
      },
      {
        "id": 931064,
        "name": "Players are Cursed with Vulnerability",
        "text": "Players are Cursed with Vulnerability",
        "regex": "vulne",
        "avoidable": true
      },
      {
        "id": 931065,
        "name": "Players cannot inflict Exposure",
        "text": "Players cannot inflict Exposure",
        "regex": "infli",
        "avoidable": true
      },
      {
        "id": 931066,
        "name": "Players cannot Regenerate Life, Mana or Energy Shield",
        "text": "Players cannot Regenerate Life, Mana or Energy Shield",
        "regex": "regen",
        "avoidable": true
      },
      {
        "id": 931067,
        "name": "Players gain #% reduced Flask Charges",
        "text": "Players gain #% reduced Flask Charges",
        "regex": "flask",
        "avoidable": true
      },
      {
        "id": 931068,
        "name": "Players have #% less Accuracy Rating",
        "text": "Players have #% less Accuracy Rating",
        "regex": "ss ac",
        "avoidable": true
      },
      {
        "id": 931069,
        "name": "Players have #% less Area of Effect",
        "text": "Players have #% less Area of Effect",
        "regex": "ss are",
        "avoidable": true
      },
      {
        "id": 931070,
        "name": "Players have #% less Armour",
        "text": "Players have #% less Armour",
        "regex": "armou",
        "avoidable": true
      },
      {
        "id": 931071,
        "name": "Players have #% less Cooldown Recovery Rate",
        "text": "Players have #% less Cooldown Recovery Rate",
        "regex": "coold",
        "avoidable": true
      },
      {
        "id": 931072,
        "name": "Players have #% less Recovery Rate of Life and Energy Shield",
        "text": "Players have #% less Recovery Rate of Life and Energy Shield",
        "regex": "of li",
        "avoidable": true
      },
      {
        "id": 931073,
        "name": "Players have #% reduced Chance to Block",
        "text": "Players have #% reduced Chance to Block",
        "regex": "to bl",
        "avoidable": true
      },
      {
        "id": 931074,
        "name": "Players have #% reduced effect of Non-Curse Auras from Skills",
        "text": "Players have #% reduced effect of Non-Curse Auras from Skills",
        "regex": "of no",
        "avoidable": true
      },
      {
        "id": 931075,
        "name": "Players have #% to all maximum Resistances",
        "text": "Players have #% to all maximum Resistances",
        "regex": "to al",
        "avoidable": true
      },
      {
        "id": 931076,
        "name": "Rare Monsters have Elemental Thorns reflecting # Elemental Damage",
        "text": "Rare Monsters have Elemental Thorns reflecting # Elemental Damage",
        "regex": "ave e",
        "avoidable": true
      },
      {
        "id": 931077,
        "name": "Rare Monsters have Physical Thorns reflecting # Physical Damage",
        "text": "Rare Monsters have Physical Thorns reflecting # Physical Damage",
        "regex": "ave p",
        "avoidable": true
      }
    ]
  },
  {
    "name": "heist",
    "tokens": [
      {
        "id": 932000,
        "name": "#% increased Magic Monsters",
        "text": "#% increased Magic Monsters",
        "regex": "magic",
        "avoidable": true
      },
      {
        "id": 932001,
        "name": "#% increased Monster Attack Speed",
        "text": "#% increased Monster Attack Speed",
        "regex": "ter a",
        "avoidable": true
      },
      {
        "id": 932002,
        "name": "#% increased Monster Cast Speed",
        "text": "#% increased Monster Cast Speed",
        "regex": "er ca",
        "avoidable": true
      },
      {
        "id": 932003,
        "name": "#% increased Monster Damage",
        "text": "#% increased Monster Damage",
        "regex": "d monster d",
        "avoidable": true
      },
      {
        "id": 932004,
        "name": "#% increased Monster Movement Speed",
        "text": "#% increased Monster Movement Speed",
        "regex": "ter m",
        "avoidable": true
      },
      {
        "id": 932005,
        "name": "#% increased number of Rare Monsters",
        "text": "#% increased number of Rare Monsters",
        "regex": "numbe",
        "avoidable": true
      },
      {
        "id": 932006,
        "name": "#% increased Total Heist Fee",
        "text": "#% increased Total Heist Fee",
        "regex": "total",
        "avoidable": true
      },
      {
        "id": 932007,
        "name": "#% less effect of Curses on Monsters",
        "text": "#% less effect of Curses on Monsters",
        "regex": "of cu",
        "avoidable": true
      },
      {
        "id": 932008,
        "name": "#% maximum Player Resistances per #% Alert Level",
        "text": "#% maximum Player Resistances per #% Alert Level",
        "regex": "mum p",
        "avoidable": true
      },
      {
        "id": 932009,
        "name": "#% Monster Chaos Resistance",
        "text": "#% Monster Chaos Resistance",
        "regex": "aos r",
        "avoidable": true
      },
      {
        "id": 932010,
        "name": "#% Monster Elemental Resistances",
        "text": "#% Monster Elemental Resistances",
        "regex": "ter e",
        "avoidable": true
      },
      {
        "id": 932011,
        "name": "#% Monster Physical Damage Reduction",
        "text": "#% Monster Physical Damage Reduction",
        "regex": "ter p",
        "avoidable": true
      },
      {
        "id": 932012,
        "name": "#% more Monster Life",
        "text": "#% more Monster Life",
        "regex": "ore m",
        "avoidable": true
      },
      {
        "id": 932013,
        "name": "#% Player Cold Resistance per #% Alert Level",
        "text": "#% Player Cold Resistance per #% Alert Level",
        "regex": "yer c",
        "avoidable": true
      },
      {
        "id": 932014,
        "name": "#% Player Fire Resistance per #% Alert Level",
        "text": "#% Player Fire Resistance per #% Alert Level",
        "regex": "yer f",
        "avoidable": true
      },
      {
        "id": 932015,
        "name": "#% Player Lightning Resistance per #% Alert Level",
        "text": "#% Player Lightning Resistance per #% Alert Level",
        "regex": "yer l",
        "avoidable": true
      },
      {
        "id": 932016,
        "name": "#% reduced Job speed",
        "text": "#% reduced Job speed",
        "regex": "job s",
        "avoidable": true
      },
      {
        "id": 932017,
        "name": "#% to Monster Critical Strike Multiplier",
        "text": "#% to Monster Critical Strike Multiplier",
        "regex": "to mo",
        "avoidable": true
      },
      {
        "id": 932018,
        "name": "Alert Level increases by #% per second",
        "text": "Alert Level increases by #% per second",
        "regex": "per s",
        "avoidable": true
      },
      {
        "id": 932019,
        "name": "All Monster Damage from Hits always Ignites",
        "text": "All Monster Damage from Hits always Ignites",
        "regex": "alway",
        "avoidable": true
      },
      {
        "id": 932020,
        "name": "Area has patches of Burning Ground",
        "text": "Area has patches of Burning Ground",
        "regex": "of bu",
        "avoidable": true
      },
      {
        "id": 932021,
        "name": "Area has patches of Chilled Ground",
        "text": "Area has patches of Chilled Ground",
        "regex": "of ch",
        "avoidable": true
      },
      {
        "id": 932022,
        "name": "Area has patches of Consecrated Ground",
        "text": "Area has patches of Consecrated Ground",
        "regex": "of co",
        "avoidable": true
      },
      {
        "id": 932023,
        "name": "Area has patches of desecrated ground",
        "text": "Area has patches of desecrated ground",
        "regex": "of de",
        "avoidable": true
      },
      {
        "id": 932024,
        "name": "Area has patches of Shocked Ground which increase Damage taken by #%",
        "text": "Area has patches of Shocked Ground which increase Damage taken by #%",
        "regex": "of sh",
        "avoidable": true
      },
      {
        "id": 932025,
        "name": "Buffs on Players expire #% faster",
        "text": "Buffs on Players expire #% faster",
        "regex": "buffs",
        "avoidable": true
      },
      {
        "id": 932026,
        "name": "Guards deal #% increased Damage",
        "text": "Guards deal #% increased Damage",
        "regex": "rds d",
        "avoidable": true
      },
      {
        "id": 932027,
        "name": "Guards take #% reduced Damage",
        "text": "Guards take #% reduced Damage",
        "regex": "rds t",
        "avoidable": true
      },
      {
        "id": 932028,
        "name": "Lockdown occurs immediately when Alert Level is full",
        "text": "Lockdown occurs immediately when Alert Level is full",
        "regex": "occur",
        "avoidable": true
      },
      {
        "id": 932029,
        "name": "Monsters are Hexproof",
        "text": "Monsters are Hexproof",
        "regex": "are h",
        "avoidable": true
      },
      {
        "id": 932030,
        "name": "Monsters Blind on Hit",
        "text": "Monsters Blind on Hit",
        "regex": "blind",
        "avoidable": true
      },
      {
        "id": 932031,
        "name": "Monsters cannot be Leeched from",
        "text": "Monsters cannot be Leeched from",
        "regex": "be le",
        "avoidable": true
      },
      {
        "id": 932032,
        "name": "Monsters cannot be Stunned",
        "text": "Monsters cannot be Stunned",
        "regex": "be st",
        "avoidable": true
      },
      {
        "id": 932033,
        "name": "Monsters cannot be Taunted",
        "text": "Monsters cannot be Taunted",
        "regex": "be ta",
        "avoidable": true
      },
      {
        "id": 932034,
        "name": "Monsters deal #% extra Physical Damage as Cold",
        "text": "Monsters deal #% extra Physical Damage as Cold",
        "regex": "as co",
        "avoidable": true
      },
      {
        "id": 932035,
        "name": "Monsters deal #% extra Physical Damage as Fire",
        "text": "Monsters deal #% extra Physical Damage as Fire",
        "regex": "as fi",
        "avoidable": true
      },
      {
        "id": 932036,
        "name": "Monsters deal #% extra Physical Damage as Lightning",
        "text": "Monsters deal #% extra Physical Damage as Lightning",
        "regex": "s lig",
        "avoidable": true
      },
      {
        "id": 932037,
        "name": "Monsters fire # additional Projectiles",
        "text": "Monsters fire # additional Projectiles",
        "regex": "proje",
        "avoidable": true
      },
      {
        "id": 932038,
        "name": "Monsters gain #% of Maximum Life as Extra Maximum Energy Shield",
        "text": "Monsters gain #% of Maximum Life as Extra Maximum Energy Shield",
        "regex": "of ma",
        "avoidable": true
      },
      {
        "id": 932039,
        "name": "Monsters gain #% of their Physical Damage as Extra Chaos Damage",
        "text": "Monsters gain #% of their Physical Damage as Extra Chaos Damage",
        "regex": "their",
        "avoidable": true
      },
      {
        "id": 932040,
        "name": "Monsters gain a Frenzy Charge on Hit",
        "text": "Monsters gain a Frenzy Charge on Hit",
        "regex": "s gain a f",
        "avoidable": true
      },
      {
        "id": 932041,
        "name": "Monsters gain a Power Charge on Hit",
        "text": "Monsters gain a Power Charge on Hit",
        "regex": "s gain a p",
        "avoidable": true
      },
      {
        "id": 932042,
        "name": "Monsters gain an Endurance Charge on Hit",
        "text": "Monsters gain an Endurance Charge on Hit",
        "regex": "s gain an",
        "avoidable": true
      },
      {
        "id": 932043,
        "name": "Monsters have #% chance to Avoid Elemental Ailments",
        "text": "Monsters have #% chance to Avoid Elemental Ailments",
        "regex": "ailme",
        "avoidable": true
      },
      {
        "id": 932044,
        "name": "Monsters have #% chance to gain a Frenzy Charge on Hit",
        "text": "Monsters have #% chance to gain a Frenzy Charge on Hit",
        "regex": "o gain a f",
        "avoidable": true
      },
      {
        "id": 932045,
        "name": "Monsters have #% chance to gain a Power Charge on Hit",
        "text": "Monsters have #% chance to gain a Power Charge on Hit",
        "regex": "o gain a p",
        "avoidable": true
      },
      {
        "id": 932046,
        "name": "Monsters have #% chance to gain an Endurance Charge on Hit",
        "text": "Monsters have #% chance to gain an Endurance Charge on Hit",
        "regex": "o gain an",
        "avoidable": true
      },
      {
        "id": 932047,
        "name": "Monsters have #% chance to Suppress Spell Damage",
        "text": "Monsters have #% chance to Suppress Spell Damage",
        "regex": "to su",
        "avoidable": true
      },
      {
        "id": 932048,
        "name": "Monsters have #% increased Accuracy Rating",
        "text": "Monsters have #% increased Accuracy Rating",
        "regex": "ed ac",
        "avoidable": true
      },
      {
        "id": 932049,
        "name": "Monsters have #% increased Area of Effect",
        "text": "Monsters have #% increased Area of Effect",
        "regex": "ed ar",
        "avoidable": true
      },
      {
        "id": 932050,
        "name": "Monsters have #% increased Critical Strike Chance",
        "text": "Monsters have #% increased Critical Strike Chance",
        "regex": "ed cr",
        "avoidable": true
      },
      {
        "id": 932051,
        "name": "Monsters have a #% chance to avoid Poison, Impale, and Bleeding",
        "text": "Monsters have a #% chance to avoid Poison, Impale, and Bleeding",
        "regex": "and b",
        "avoidable": true
      },
      {
        "id": 932052,
        "name": "Monsters have a #% chance to Ignite, Freeze and Shock on Hit",
        "text": "Monsters have a #% chance to Ignite, Freeze and Shock on Hit",
        "regex": "to ig",
        "avoidable": true
      },
      {
        "id": 932053,
        "name": "Monsters Hinder on Hit with Spells",
        "text": "Monsters Hinder on Hit with Spells",
        "regex": "hinde",
        "avoidable": true
      },
      {
        "id": 932054,
        "name": "Monsters Inflict Withered for # seconds on Hit",
        "text": "Monsters Inflict Withered for # seconds on Hit",
        "regex": "withe",
        "avoidable": true
      },
      {
        "id": 932055,
        "name": "Monsters Maim on Hit with Attacks",
        "text": "Monsters Maim on Hit with Attacks",
        "regex": "ers m",
        "avoidable": true
      },
      {
        "id": 932056,
        "name": "Monsters Poison on Hit",
        "text": "Monsters Poison on Hit",
        "regex": "ers p",
        "avoidable": true
      },
      {
        "id": 932057,
        "name": "Monsters steal Power, Frenzy and Endurance charges on Hit",
        "text": "Monsters steal Power, Frenzy and Endurance charges on Hit",
        "regex": "ers s",
        "avoidable": true
      },
      {
        "id": 932058,
        "name": "Monsters take #% reduced Extra Damage from Critical Strikes",
        "text": "Monsters take #% reduced Extra Damage from Critical Strikes",
        "regex": "ed ex",
        "avoidable": true
      },
      {
        "id": 932059,
        "name": "Monsters' Action Speed cannot be modified to below Base Value",
        "text": "Monsters' Action Speed cannot be modified to below Base Value",
        "regex": "actio",
        "avoidable": true
      },
      {
        "id": 932060,
        "name": "Monsters' Attacks have #% chance to Impale on Hit",
        "text": "Monsters' Attacks have #% chance to Impale on Hit",
        "regex": "to im",
        "avoidable": true
      },
      {
        "id": 932061,
        "name": "Monsters' Movement Speed cannot be modified to below Base Value",
        "text": "Monsters' Movement Speed cannot be modified to below Base Value",
        "regex": "rs' m",
        "avoidable": true
      },
      {
        "id": 932062,
        "name": "Monsters' skills Chain # additional times",
        "text": "Monsters' skills Chain # additional times",
        "regex": "times",
        "avoidable": true
      },
      {
        "id": 932063,
        "name": "No Travel Cost",
        "text": "No Travel Cost",
        "regex": "no tr",
        "avoidable": true
      },
      {
        "id": 932064,
        "name": "Patrol Packs have #% increased chance to be replaced by an Elite Patrol Pack",
        "text": "Patrol Packs have #% increased chance to be replaced by an Elite Patrol Pack",
        "regex": "be re",
        "avoidable": true
      },
      {
        "id": 932065,
        "name": "Patrol Packs take #% reduced damage",
        "text": "Patrol Packs take #% reduced damage",
        "regex": "cks t",
        "avoidable": true
      },
      {
        "id": 932066,
        "name": "Patrolling Monsters deal #% increased Damage",
        "text": "Patrolling Monsters deal #% increased Damage",
        "regex": "troll",
        "avoidable": true
      },
      {
        "id": 932067,
        "name": "Players are Cursed with Elemental Weakness",
        "text": "Players are Cursed with Elemental Weakness",
        "regex": "weakn",
        "avoidable": true
      },
      {
        "id": 932068,
        "name": "Players are Cursed with Enfeeble",
        "text": "Players are Cursed with Enfeeble",
        "regex": "enfee",
        "avoidable": true
      },
      {
        "id": 932069,
        "name": "Players are Cursed with Temporal Chains",
        "text": "Players are Cursed with Temporal Chains",
        "regex": "tempo",
        "avoidable": true
      },
      {
        "id": 932070,
        "name": "Players are Cursed with Vulnerability",
        "text": "Players are Cursed with Vulnerability",
        "regex": "vulne",
        "avoidable": true
      },
      {
        "id": 932071,
        "name": "Players cannot inflict Exposure",
        "text": "Players cannot inflict Exposure",
        "regex": "expos",
        "avoidable": true
      },
      {
        "id": 932072,
        "name": "Players cannot Regenerate Life, Mana or Energy Shield",
        "text": "Players cannot Regenerate Life, Mana or Energy Shield",
        "regex": "regen",
        "avoidable": true
      },
      {
        "id": 932073,
        "name": "Players gain #% reduced Flask Charges +1",
        "text": "Players gain #% reduced Flask Charges +1",
        "regex": "flask",
        "avoidable": true
      },
      {
        "id": 932074,
        "name": "Players gain #% reduced Flask Charges per #% Alert Level",
        "text": "Players gain #% reduced Flask Charges per #% Alert Level",
        "regex": "ges p",
        "avoidable": true
      },
      {
        "id": 932075,
        "name": "Players have #% less Accuracy Rating",
        "text": "Players have #% less Accuracy Rating",
        "regex": "ss ac",
        "avoidable": true
      },
      {
        "id": 932076,
        "name": "Players have #% less Area of Effect",
        "text": "Players have #% less Area of Effect",
        "regex": "ss are",
        "avoidable": true
      },
      {
        "id": 932077,
        "name": "Players have #% less Armour +1",
        "text": "Players have #% less Armour +1",
        "regex": "armou",
        "avoidable": true
      },
      {
        "id": 932078,
        "name": "Players have #% less Armour per #% Alert Level",
        "text": "Players have #% less Armour per #% Alert Level",
        "regex": "our p",
        "avoidable": true
      },
      {
        "id": 932079,
        "name": "Players have #% less Cooldown Recovery Rate",
        "text": "Players have #% less Cooldown Recovery Rate",
        "regex": "coold",
        "avoidable": true
      },
      {
        "id": 932080,
        "name": "Players have #% less Energy Shield Recovery Rate per #% Alert Level",
        "text": "Players have #% less Energy Shield Recovery Rate per #% Alert Level",
        "regex": "ss en",
        "avoidable": true
      },
      {
        "id": 932081,
        "name": "Players have #% less Evasion per #% Alert Level",
        "text": "Players have #% less Evasion per #% Alert Level",
        "regex": "evasi",
        "avoidable": true
      },
      {
        "id": 932082,
        "name": "Players have #% less Life Recovery Rate per #% Alert Level",
        "text": "Players have #% less Life Recovery Rate per #% Alert Level",
        "regex": "ess l",
        "avoidable": true
      },
      {
        "id": 932083,
        "name": "Players have #% less Mana Recovery Rate per #% Alert Level",
        "text": "Players have #% less Mana Recovery Rate per #% Alert Level",
        "regex": "ess m",
        "avoidable": true
      },
      {
        "id": 932084,
        "name": "Players have #% less Recovery Rate of Life and Energy Shield",
        "text": "Players have #% less Recovery Rate of Life and Energy Shield",
        "regex": "of li",
        "avoidable": true
      },
      {
        "id": 932085,
        "name": "Players have #% reduced Chance to Block",
        "text": "Players have #% reduced Chance to Block",
        "regex": "to bl",
        "avoidable": true
      },
      {
        "id": 932086,
        "name": "Players have #% reduced effect of Non-Curse Auras from Skills",
        "text": "Players have #% reduced effect of Non-Curse Auras from Skills",
        "regex": "of no",
        "avoidable": true
      },
      {
        "id": 932087,
        "name": "Players have #% to all maximum Resistances",
        "text": "Players have #% to all maximum Resistances",
        "regex": "to al",
        "avoidable": true
      },
      {
        "id": 932088,
        "name": "Rare Monsters have Elemental Thorns reflecting # Elemental Damage",
        "text": "Rare Monsters have Elemental Thorns reflecting # Elemental Damage",
        "regex": "ave e",
        "avoidable": true
      },
      {
        "id": 932089,
        "name": "Rare Monsters have Physical Thorns reflecting # Physical Damage",
        "text": "Rare Monsters have Physical Thorns reflecting # Physical Damage",
        "regex": "ave p",
        "avoidable": true
      },
      {
        "id": 932090,
        "name": "Reinforcements have #% increased Attack Speed",
        "text": "Reinforcements have #% increased Attack Speed",
        "regex": "ed at",
        "avoidable": true
      },
      {
        "id": 932091,
        "name": "Reinforcements have #% increased Cast Speed",
        "text": "Reinforcements have #% increased Cast Speed",
        "regex": "d cas",
        "avoidable": true
      },
      {
        "id": 932092,
        "name": "Reinforcements have #% increased Movement Speed",
        "text": "Reinforcements have #% increased Movement Speed",
        "regex": "d mov",
        "avoidable": true
      },
      {
        "id": 932093,
        "name": "Reward Room Monsters deal #% increased Damage",
        "text": "Reward Room Monsters deal #% increased Damage",
        "regex": "m monsters d",
        "avoidable": true
      },
      {
        "id": 932094,
        "name": "Reward Room Monsters take #% reduced Damage",
        "text": "Reward Room Monsters take #% reduced Damage",
        "regex": "m monsters t",
        "avoidable": true
      },
      {
        "id": 932095,
        "name": "Reward Rooms have #% increased Monsters",
        "text": "Reward Rooms have #% increased Monsters",
        "regex": "oms h",
        "avoidable": true
      },
      {
        "id": 932096,
        "name": "The Ring takes no Cut",
        "text": "The Ring takes no Cut",
        "regex": "takes",
        "avoidable": true
      }
    ]
  }
];
