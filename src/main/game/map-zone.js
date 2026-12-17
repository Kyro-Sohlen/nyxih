'use strict';

/**
 * Map/waystone area detection for the pinned timer.
 *
 * Campaign map areas are not in the campaign index (zone.known === false). Their
 * names usually end with "Map" (PoE1) while unique maps use area names; PoE2
 * waystone areas are unknown endgame zones at level 60+. The name check must run
 * before the character-level check: the tracked character can be stale or a
 * low-level alt, and a real "Cemetery Map" should still switch to the map timer.
 */

const NON_MAP_ZONE =
  /hideout|atlas|realmgate|sanctum|trial of|arena|rogue harbour|karui shores|menagerie|tane's lab|mine encampment|kingsmarch|ziggurat|clearfell encampment|ardura caravan|the hideaway|all that remains|the epilogue|oriath|arid reservoir|sacred temple/i;

function normalizeAreaName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const UNIQUE_MAP_NAMES = new Set(
  [
    "Acton's Nightmare",
    "Coward's Trial",
    "Death and Taxes",
    "Doryani's Machinarium",
    'Hall of Grandmasters',
    'Hallowed Ground',
    'Maelström of Chaos',
    "Oba's Cursed Trove",
    'Perandus Manor',
    'Pillars of Arun',
    "Poorjoy's Asylum",
    'The Beachhead',
    'The Putrid Cloister',
    'The Twilight Temple',
    'The Vinktar Square',
    'Whakawairua Tuahu',
    'Vinktar Square'
  ].map(normalizeAreaName)
);

// PoE2 1.0.0c map areas (poe2wiki List of maps + 1.0.0c client export). Many do
// not end in "Map"; some reuse campaign zone names (e.g. Molten Vault), so this
// list must win over the campaign index. Hideouts and quest areas are excluded.
// 1.0.0c enabled Cabaret, Cloister, Colony, Domicile, Ghetto, Mausoleum,
// Mezzanine, Plaza, Septic and Wharf; Necropolis and Vaal City also came in with
// the renamed map areas.
const POE2_MAP_NAMES = new Set(
  [
    'Alpine Ridge', 'Arid Plains', 'Augury', 'Azmerian Ranges', 'Backwash',
    'Barren Atoll', 'Bastille', 'Bazaar', 'Bleached Shoals', 'Bloodwood',
    'Blooming Field', 'Bluff', 'Burial Bog', 'Caldera', 'Canyon', 'Castaway',
    'Cenotes', 'Channel', 'Cliffside', 'Confluence', 'Craggy Peninsula', 'Creek',
    'Crimson Shores', 'Crux of Nothingness', 'Crypt', 'Decay', 'Deforestation',
    'Derelict Mansion', 'Deserted', 'Digsite', 'Epitaph', 'Exhumed Ruins',
    'Flotsam', 'Forge', 'Fortress', 'Frigid Bluffs', 'Frozen Falls', 'Gothic City',
    'Grazed Praerie', 'Greenhouse', 'Grimhaven', 'Headland', 'Hidden Grotto',
    'Hive', 'Hive Colony', 'Hive Fortress', 'Ice Cave', 'Lofty Summit',
    'Lost Towers', 'Lush Isle', 'Marrow', 'Mesa', 'Mineshaft', 'Mire',
    'Molten Vault', 'Moor of the Fallen Skies', 'Moment of Zen',
    'Mournful Cliffside', 'Necropolis', 'Oasis', 'Obscure Island',
    'Ornate Chambers', 'Overgrown', 'Penitentiary', 'Pit', 'Plantation',
    'Precursor Tower', 'Ravine', 'Razed Fields', 'Reservoir', 'Riverhold',
    'Riverside', 'Rockpools', 'Rugosa', 'Rupture', 'Rustbowl',
    'Sacred Reservoir', 'Sanctuary', 'Sandspit', 'Savannah', 'Sealed Vault',
    'Secluded Temple', 'Scorched Cay', 'Seepage', 'Sinking Spire', 'Sinkhole',
    'Slash', 'Sinter Rift', 'Slick', 'Sloughed Gully', 'Snowfall',
    'Spider Woods', 'Sprawling Jungle', 'Spring', 'Stagnant Basin',
    'Steaming Springs', 'Steppe', 'Stronghold', 'Sulphuric Caverns', 'Sump',
    'Sun Temple', 'The Assembly', 'The Copper Citadel', 'The Ezomyte Megaliths',
    'The Fractured Lake', 'The Iron Citadel', 'The Jade Isles',
    'The Silent Cave', 'The Stone Citadel', 'Trenches', 'Untainted Paradise',
    'Vaal City', 'Vaults of Kamasa', 'Wayward Isle', 'Wetlands', 'Willow',
    'Woodland', 'Cabaret', 'Cloister', 'Colony', 'Domicile', 'Ghetto',
    'Mausoleum', 'Mezzanine', 'Plaza', 'Septic', 'Wharf', 'Necropolis',
    'Vaal City'
  ].map(normalizeAreaName)
);

// Leveling side areas that are not in the campaign index and are never maps.
const POE2_NON_MAP_AREAS = new Set(
  ['Arid Reservoir', 'Sacred Temple', 'Precursor Tower (initial)', 'Ancient Gateway', 'Hilda\'s Campsite', 'The Withered Willow', 'Caer Tarth', 'Ruins of Kingsmarch', 'The Reliquary Vault'].map(
    normalizeAreaName
  )
);

function isMapZone(campaignState, gameArg) {
  const zone = campaignState?.zone;
  if (!zone || !zone.name) return false;
  const game = gameArg || campaignState?.game || 'poe1';
  const zoneName = String(zone.name);
  // Client log: Generating level N area "MapWorlds..." is the authoritative
  // map signal, including maps whose area name has no "Map" suffix (Cemetery)
  // and characters whose level was not seen in this log.
  if (zone.mapHint === true || campaignState?.mapHint === true) return true;
  // Explicit map names win even when they collide with a campaign area name
  // (PoE2 Molten Vault vs The Molten Vault) or match NON_MAP_ZONE words
  // (PoE1 Arena Map, Coward's Trial).
  if (/(?:^|\s)Map$/i.test(zoneName) || /Maven's Invitation/i.test(zoneName)) return true;
  const normalized = normalizeAreaName(zoneName);
  if (UNIQUE_MAP_NAMES.has(normalized)) return true;
  // "The Molten Vault" is an Act 3 campaign zone; "Molten Vault" is the map.
  // The campaign zone must never switch to the timer during leveling, while a
  // high-level endgame character in a map logged with the article still can.
  if (game === 'poe2' && /^the\s+molten\s+vault$/i.test(zoneName.trim())) {
    const level = Number(campaignState?.character?.level);
    return Number.isFinite(level) && level >= 65;
  }
  if (game === 'poe2' && POE2_MAP_NAMES.has(normalized)) return true;
  if (NON_MAP_ZONE.test(zoneName)) return false;
  if (zone.known !== false) return false;
  if (game === 'poe2' && POE2_NON_MAP_AREAS.has(normalized)) return false;
  const level = Number(campaignState?.character?.level);
  return !Number.isFinite(level) || level >= 60;
}

module.exports = { isMapZone };
