// Validated against current GGG PoE2 trade metadata plus live Waystone and Tablet
// listings. Only modifiers that current items actually roll remain here.
// Modifier text -> explicit trade stat id and value semantics. "value" means the
// stat accepts a numeric roll; "negative" means live rolls are below zero, so the
// query must use max:-1 rather than min:1. Presence modifiers omit value entirely.
export const MODIFIER_TRADE_STATS = {
  "waystone": {
    "-#% maximum Player Resistances": {
      "id": "explicit.stat_3376488707",
      "value": true,
      "negative": true
    },
    "#% increased Monster Damage": {
      "id": "explicit.stat_1890519597",
      "value": true
    },
    "#% less effect of Curses on Monsters": {
      "id": "explicit.stat_3796523155",
      "value": true
    },
    "#% more Monster Life": {
      "id": "explicit.stat_95249895",
      "value": true
    },
    "+#% Monster Elemental Resistances": {
      "id": "explicit.stat_1054098949",
      "value": true
    },
    "Area has patches of Chilled Ground": {
      "id": "explicit.stat_349586058",
      "value": false
    },
    "Area has patches of Ignited Ground": {
      "id": "explicit.stat_133340941",
      "value": false
    },
    "Area has patches of Shocked Ground": {
      "id": "explicit.stat_3477720557",
      "value": false
    },
    "Monster Damage Penetrates #% Elemental Resistances": {
      "id": "explicit.stat_1898978455",
      "value": true
    },
    "Monster have #% increased Elemental Ailment Application": {
      "id": "explicit.stat_3877264671",
      "value": true
    },
    "Monsters are Armoured": {
      "id": "explicit.stat_2539290279",
      "value": false
    },
    "Monsters are Evasive": {
      "id": "explicit.stat_2570249991",
      "value": false
    },
    "Monsters Break Armour equal to #% of Physical Damage dealt": {
      "id": "explicit.stat_1879340377",
      "value": true
    },
    "Monsters deal #% of Damage as Extra Chaos": {
      "id": "explicit.stat_2200661314",
      "value": true
    },
    "Monsters deal #% of Damage as Extra Cold": {
      "id": "explicit.stat_211727",
      "value": true
    },
    "Monsters deal #% of Damage as Extra Fire": {
      "id": "explicit.stat_92381065",
      "value": true
    },
    "Monsters deal #% of Damage as Extra Lightning": {
      "id": "explicit.stat_512071314",
      "value": true
    },
    "Monsters gain #% of maximum Life as Extra maximum Energy Shield": {
      "id": "explicit.stat_2887760183",
      "value": true
    },
    "Monsters have #% chance to inflict Bleeding on Hit": {
      "id": "explicit.stat_2506820610",
      "value": true
    },
    "Monsters have #% chance to Poison on Hit": {
      "id": "explicit.stat_95221307",
      "value": true
    },
    "Monsters have #% increased Accuracy Rating": {
      "id": "explicit.stat_1588049749",
      "value": true
    },
    "Monsters have #% increased Ailment Threshold": {
      "id": "explicit.stat_1994551050",
      "value": true
    },
    "Monsters have #% increased Attack, Cast and Movement Speed": {
      "id": "explicit.stat_3909654181",
      "value": true
    },
    "Monsters have #% increased Critical Hit Chance": {
      "id": "explicit.stat_2753083623",
      "value": true
    },
    "Monsters have #% increased Stun Buildup": {
      "id": "explicit.stat_115425161",
      "value": true
    },
    "Monsters have #% increased Stun Threshold": {
      "id": "explicit.stat_4101943684",
      "value": true
    },
    "Monsters have +#% Critical Damage Bonus": {
      "id": "explicit.stat_57326096",
      "value": true
    },
    "Monsters take #% reduced Extra Damage from Critical Hits": {
      "id": "explicit.stat_337935900",
      "value": true
    },
    "Players are periodically Cursed with Elemental Weakness": {
      "id": "explicit.stat_554690751",
      "value": false
    },
    "Players are periodically Cursed with Enfeeble": {
      "id": "explicit.stat_2029171424",
      "value": false
    },
    "Players are periodically Cursed with Temporal Chains": {
      "id": "explicit.stat_1629357380",
      "value": false
    },
    "Players gain #% reduced Flask Charges": {
      "id": "explicit.stat_2549889921",
      "value": true
    },
    "Players have #% less Cooldown Recovery Rate": {
      "id": "explicit.stat_941368244",
      "value": true,
      "negative": true
    },
    "Players have #% less Recovery Rate of Life and Energy Shield": {
      "id": "explicit.stat_4181072906",
      "value": true
    }
  },
  "tablet": {
    "# additional Rare Monsters are spawned from Abysses in Map": {
      "id": "explicit.stat_243380454",
      "value": true
    },
    "# extra pack of Monsters around Vaal Beacons in Map": {
      "id": "explicit.stat_3294218801",
      "value": true
    },
    "#% chance for an extra packs of Monsters around Vaal Beacons in Map": {
      "id": "explicit.stat_1359775981",
      "value": true
    },
    "#% chance to add a Vaal Beacon Unique Monster to the Map": {
      "id": "explicit.stat_3937291366",
      "value": true
    },
    "#% chance to gain an additional Crystal from Vaal Beacons in Map": {
      "id": "explicit.stat_1940774881",
      "value": true
    },
    "#% increased chance for Abyssal monsters in Map to have Abyssal Modifiers": {
      "id": "explicit.stat_2789248444",
      "value": true
    },
    "#% increased chance for Desecrated Currency from Abysses in Map": {
      "id": "explicit.stat_1710200734",
      "value": true
    },
    "#% increased chance Vaal Beacon Chests are Rare in Map": {
      "id": "explicit.stat_2514439422",
      "value": true
    },
    "#% increased chance Vaal Beacons summon additional Monsters in Map": {
      "id": "explicit.stat_632698321",
      "value": true
    },
    "#% increased Effectiveness of Rare Breach Monsters in Map": {
      "id": "explicit.stat_2895378479",
      "value": true
    },
    "#% increased Expedition Explosive Area of Effect in Map": {
      "id": "explicit.stat_3039133122",
      "value": true
    },
    "#% increased Expedition Monster Rarity in Map": {
      "id": "explicit.stat_2905096233",
      "value": true
    },
    "#% increased Experience gain in Map": {
      "id": "explicit.stat_57434274",
      "value": true
    },
    "#% increased Gold found in Map": {
      "id": "explicit.stat_1276056105",
      "value": true
    },
    "#% increased Pack Size for Monsters around Vaal Beacons in Map": {
      "id": "explicit.stat_890040946",
      "value": true
    },
    "#% increased Pack Size in Map": {
      "id": "explicit.stat_2017682521",
      "value": true
    },
    "#% increased Quantity of Expedition Logbooks dropped by Runic Monsters in Map": {
      "id": "explicit.stat_1083387327",
      "value": true
    },
    "#% increased Quantity of Hiveblood found in Map": {
      "id": "explicit.stat_2778285247",
      "value": true
    },
    "#% increased Quantity of Items dropped by Map Bosses": {
      "id": "explicit.stat_3119172063",
      "value": true
    },
    "#% increased Quantity of Waystones dropped by Map Bosses": {
      "id": "explicit.stat_1457896329",
      "value": true
    },
    "#% increased Quantity of Waystones found in Map": {
      "id": "explicit.stat_2777224821",
      "value": true
    },
    "#% increased Quantity of Wombgifts found in Map": {
      "id": "explicit.stat_472809816",
      "value": true
    },
    "#% increased Rarity of Items dropped by Map Bosses": {
      "id": "explicit.stat_4255069232",
      "value": true
    },
    "#% increased Rarity of Items found in Map": {
      "id": "explicit.stat_2306002879",
      "value": true
    },
    "#% increased Stack size of Simulacrum Splinters found in Map": {
      "id": "explicit.stat_3836551197",
      "value": true
    },
    "Abyss Pits in Map are twice as likely to have Rewards": {
      "id": "explicit.stat_4256531808",
      "value": false
    },
    "Abyssal Monsters have #% increased Effectiveness for each closed Pit, up to 100%": {
      "id": "explicit.stat_664606484",
      "value": true
    },
    "Abysses in Map have #% increased chance to lead to an Abyssal Depths": {
      "id": "explicit.stat_2722831300",
      "value": true
    },
    "Abysses in Map spawn #% increased Monsters": {
      "id": "explicit.stat_944630113",
      "value": true
    },
    "Areas with Map Powerful Map Bosses contain an additional Shrine": {
      "id": "explicit.stat_3042527515",
      "value": false
    },
    "Areas with Powerful Map Bosses contain an additional Azmeri Spirit": {
      "id": "explicit.stat_775597083",
      "value": false
    },
    "Areas with Powerful Map Bosses contain an additional Essence": {
      "id": "explicit.stat_2162684861",
      "value": false
    },
    "Areas with Powerful Map Bosses contain an additional Strongbox": {
      "id": "explicit.stat_3040603554",
      "value": false
    },
    "Breach Hives in Map have an additional wave of Hiveborn Monsters": {
      "id": "explicit.stat_2734787892",
      "value": false
    },
    "Breaches in Map have #% increased Pack Size": {
      "id": "explicit.stat_1210760818",
      "value": true
    },
    "Can only be applied to Precursor Tower Maps Completing the Tower makes all nearby Maps accessible": {
      "id": "explicit.stat_3418590244",
      "value": false
    },
    "Can Reroll Favours at Ritual Altars in your Maps twice as many times": {
      "id": "explicit.stat_2500154144",
      "value": false
    },
    "Deferring Favours at Ritual Altars in Map costs #% reduced Tribute": {
      "id": "explicit.stat_1345835998",
      "value": true,
      "negative": true
    },
    "Delirium Encounters in Map are #% more likely to spawn Unique Bosses": {
      "id": "explicit.stat_3962960008",
      "value": true
    },
    "Delirium Fog in Map applies #% increased Deliriousness to Players": {
      "id": "explicit.stat_1769611692",
      "value": true
    },
    "Delirium Fog in Map dissipates #% slower": {
      "id": "explicit.stat_3350944114",
      "value": true,
      "negative": true
    },
    "Delirium Fog in Map lasts # additional seconds before dissipating": {
      "id": "explicit.stat_3226351972",
      "value": true
    },
    "Delirium Fog in Map spawns #% increased Fracturing Mirrors": {
      "id": "explicit.stat_551040294",
      "value": true
    },
    "Delirium Fog in Map spawns #% increased Mirror Shards": {
      "id": "explicit.stat_900933517",
      "value": true
    },
    "Delirium Fog in your Maps never dissipates": {
      "id": "explicit.stat_1084853859",
      "value": false
    },
    "Delirium Monsters in Map have #% increased Pack Size": {
      "id": "explicit.stat_3465791711",
      "value": true
    },
    "Expeditions contain # Additional Boss encased in ice in Map": {
      "id": "explicit.stat_1183698646",
      "value": true
    },
    "Expeditions contain # Additional Verisium Sentries in Map": {
      "id": "explicit.stat_1109460697",
      "value": true
    },
    "Expeditions contain # Vaal Relic in Map": {
      "id": "explicit.stat_2852112245",
      "value": true
    },
    "Expeditions contain 1 buried Strongbox in Map": {
      "id": "explicit.stat_181823691",
      "value": false
    },
    "Expeditions have +#% Surpassing chance to Duplicate Runic Monsters in Map": {
      "id": "explicit.stat_779964546",
      "value": true
    },
    "Favours Deferred at Ritual Altars in Map reappear #% sooner": {
      "id": "explicit.stat_28208665",
      "value": true
    },
    "Favours Rerolled at Ritual Altars in Map have #% chance to cost no Tribute": {
      "id": "explicit.stat_937291386",
      "value": true
    },
    "Map also counts as a Desert Map": {
      "id": "explicit.stat_3517228691",
      "value": false
    },
    "Map also counts as a Forest Map": {
      "id": "explicit.stat_864099561",
      "value": false
    },
    "Map also counts as a Grass Map": {
      "id": "explicit.stat_3160511599",
      "value": false
    },
    "Map also counts as a Mountain Map": {
      "id": "explicit.stat_1583884108",
      "value": false
    },
    "Map also counts as a Swamp Map": {
      "id": "explicit.stat_3755999954",
      "value": false
    },
    "Map also counts as a Water Map": {
      "id": "explicit.stat_3271982291",
      "value": false
    },
    "Map Bosses are Hunted by Azmeri Spirits": {
      "id": "explicit.stat_2588474575",
      "value": false
    },
    "Map Bosses grant #% increased Experience": {
      "id": "explicit.stat_3860150265",
      "value": true
    },
    "Map Bosses have # additional Modifier": {
      "id": "explicit.stat_1458461453",
      "value": true
    },
    "Map contains # additional Azmeri Spirit": {
      "id": "explicit.stat_358129101",
      "value": true
    },
    "Map contains # additional Rare Chests": {
      "id": "explicit.stat_231864447",
      "value": true
    },
    "Map contains #% increased number of Runic Monster Markers": {
      "id": "explicit.stat_1640965354",
      "value": true
    },
    "Map contains an additional Abyss": {
      "id": "explicit.stat_1070816711",
      "value": false
    },
    "Map contains an additional Essence": {
      "id": "explicit.stat_395808938",
      "value": false
    },
    "Map contains an additional Shrine": {
      "id": "explicit.stat_1468737867",
      "value": false
    },
    "Map contains an additional Summoning Circle": {
      "id": "explicit.stat_2839545956",
      "value": false
    },
    "Map has # additional random Modifier": {
      "id": "explicit.stat_588512487",
      "value": true
    },
    "Map has #% chance to contain four additional Abysses": {
      "id": "explicit.stat_2890355696",
      "value": true
    },
    "Map has #% increased chance to contain a Summoning Circle": {
      "id": "explicit.stat_267210597",
      "value": true
    },
    "Map has #% increased chance to contain Azmeri Spirits": {
      "id": "explicit.stat_3815617979",
      "value": true
    },
    "Map has #% increased chance to contain Essences": {
      "id": "explicit.stat_1825943485",
      "value": true
    },
    "Map has #% increased chance to contain Rogue Exiles": {
      "id": "explicit.stat_1352729973",
      "value": true
    },
    "Map has #% increased chance to contain Shrines": {
      "id": "explicit.stat_689816330",
      "value": true
    },
    "Map has #% increased chance to contain Strongboxes": {
      "id": "explicit.stat_4279535856",
      "value": true
    },
    "Map has #% increased Magic Monsters": {
      "id": "explicit.stat_3873704640",
      "value": true
    },
    "Map has #% increased Monster Rarity": {
      "id": "explicit.stat_4142653832",
      "value": true
    },
    "Map has #% increased number of Rare Monsters": {
      "id": "explicit.stat_3793155082",
      "value": true
    },
    "Map is inhabited by # additional Rogue Exile": {
      "id": "explicit.stat_3550168289",
      "value": true
    },
    "Monsters from Verisium Remnants drop #% increased Verisium": {
      "id": "explicit.stat_3520418269",
      "value": true
    },
    "Monsters have #% increased Effectiveness": {
      "id": "explicit.stat_2065500219",
      "value": true
    },
    "Monsters Sacrificed at Ritual Altars in Map grant #% increased Tribute": {
      "id": "explicit.stat_159726667",
      "value": true
    },
    "Rerolling Favours at Ritual Altars in Map costs #% reduced Tribute": {
      "id": "explicit.stat_2282052746",
      "value": true,
      "negative": true
    },
    "Revived Monsters from Ritual Altars in Map have #% increased chance to be Magic": {
      "id": "explicit.stat_1031644647",
      "value": true
    },
    "Revived Monsters from Ritual Altars in Map have #% increased chance to be Rare": {
      "id": "explicit.stat_3979184174",
      "value": true
    },
    "Ritual Altars in Map allow rerolling Favours an additional time": {
      "id": "explicit.stat_120737942",
      "value": false
    },
    "Ritual Favours in Map have #% increased chance to be Omens": {
      "id": "explicit.stat_4219853180",
      "value": true
    },
    "Slaying Rare Monsters in Map pauses the Delirium Mirror Timer for # seconds": {
      "id": "explicit.stat_2323782229",
      "value": true
    },
    "The first unearthed Runic Monster will be a Rare Monster in Map": {
      "id": "explicit.stat_3963944561",
      "value": false
    },
    "Unique Monsters have # additional Rare Modifier": {
      "id": "explicit.stat_3371085671",
      "value": true
    },
    "Unstable Breaches in Map have #% increased chance to contain Vruun, Marshal of Xesht": {
      "id": "explicit.stat_2433436306",
      "value": true
    },
    "Unstable Breaches in Map spawn # additional Rare Monsters when Stabilised": {
      "id": "explicit.stat_3762913035",
      "value": true
    },
    "Unstable Breaches in Map take an additional second to collapse after timer is filled": {
      "id": "explicit.stat_4104094246",
      "value": false
    },
    "Verisium Remnants have +#% chance to add an additional Runic Modifier in Map": {
      "id": "explicit.stat_3871299443",
      "value": true
    },
    "Wombgifts have #% chance to drop one Level higher in Map": {
      "id": "explicit.stat_2889272422",
      "value": true
    }
  }
};

export function atlasModifierTrade(kind, text) {
  const entry = MODIFIER_TRADE_STATS[kind] && MODIFIER_TRADE_STATS[kind][text];
  return entry && typeof entry === 'object' ? entry : null;
}
