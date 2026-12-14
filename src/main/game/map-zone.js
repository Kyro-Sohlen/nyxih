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
  /hideout|atlas|realmgate|sanctum|trial of|arena|rogue harbour|karui shores|menagerie|tane's lab|mine encampment|kingsmarch|ziggurat|clearfell encampment|ardura caravan|the hideaway|all that remains|the epilogue|oriath/i;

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
  ].map((name) =>
    name
      .toLowerCase()
      .replace(/^the\s+/, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  )
);

function isMapZone(campaignState) {
  const zone = campaignState?.zone;
  if (!zone || zone.known !== false || !zone.name) return false;
  if (NON_MAP_ZONE.test(zone.name)) return false;
  if (/(?:^|\s)Map$/i.test(zone.name) || /Maven's Invitation/i.test(zone.name)) return true;
  const normalized = String(zone.name)
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (UNIQUE_MAP_NAMES.has(normalized)) return true;
  const level = Number(campaignState?.character?.level);
  return !Number.isFinite(level) || level >= 60;
}

module.exports = { isMapZone };
