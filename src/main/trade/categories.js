'use strict';

/**
 * Clipboard item class → trade site category id.
 *
 * The trade site filters by category ("armour.quiver"), not by base type. That is
 * the difference between 121 rare Sharktooth Arrow Quivers and 2,392 rare quivers
 * of any base — and it is what makes a price check useful on a common base.
 *
 * Ids verified against Awakened PoE Trade's CATEGORY_TO_TRADE_ID map.
 */

const CATEGORY_BY_CLASS = {
  'Body Armours': 'armour.chest',
  Helmets: 'armour.helmet',
  Gloves: 'armour.gloves',
  Boots: 'armour.boots',
  Shields: 'armour.shield',
  Quivers: 'armour.quiver',

  Belts: 'accessory.belt',
  Rings: 'accessory.ring',
  Amulets: 'accessory.amulet',
  Trinkets: 'accessory.trinket',

  Bows: 'weapon.bow',
  Wands: 'weapon.wand',
  Staves: 'weapon.staff',
  Warstaves: 'weapon.warstaff',
  'One Hand Swords': 'weapon.onesword',
  'Thrusting One Hand Swords': 'weapon.onesword',
  'Two Hand Swords': 'weapon.twosword',
  'One Hand Axes': 'weapon.oneaxe',
  'Two Hand Axes': 'weapon.twoaxe',
  'One Hand Maces': 'weapon.onemace',
  'Two Hand Maces': 'weapon.twomace',
  Claws: 'weapon.claw',
  Daggers: 'weapon.dagger',
  'Rune Daggers': 'weapon.runedagger',
  Sceptres: 'weapon.sceptre',
  'Fishing Rods': 'weapon.rod',

  Jewels: 'jewel',
  'Abyss Jewels': 'jewel.abyss',
  'Cluster Jewels': 'jewel.cluster',

  'Life Flasks': 'flask',
  'Mana Flasks': 'flask',
  'Hybrid Flasks': 'flask',
  'Utility Flasks': 'flask',

  Maps: 'map',
  Tinctures: 'tincture',
  'Sanctum Relics': 'sanctum.relic',
  'Sanctified Relics': 'sanctum.relic',
  Memories: 'memoryline',
  Wombgifts: 'wombgift',

  // Tradeable endgame / league item classes (categories verified against the
  // PoE1 trade filter metadata). Previously these fell through to no category
  // and a broad/meaningless search.
  Breachstones: 'map.breachstone',
  'Expedition Logbooks': 'logbook',
  'Expedition Logbook': 'logbook',
  Logbooks: 'logbook',
  Relics: 'sanctum.relic',
  'Sanctum Research': 'sanctum.research',
  Charts: 'chart',
  'Enshrouded Items': 'enshrouded',
  Blueprints: 'heistmission.blueprint',
  Contracts: 'heistmission.contract',
  'Heist Gear': 'heistequipment.heistweapon',
  'Heist Tools': 'heistequipment.heisttool',
  'Heist Cloaks': 'heistequipment.heistutility',
  'Heist Brooches': 'heistequipment.heistreward',
  'Heist Targets': 'currency.heistobjective',
  Graft: 'graft',
  Grafts: 'graft',
  Idols: 'idol',
  Corpses: 'corpse',
  Leaguestones: 'leaguestone',
  'Fishing Rod': 'weapon.rod',
  'Fishing Rods': 'weapon.rod',
  Pieces: 'currency.piece'
};

const VISCERA_CATEGORY = {
  head: 'viscera.head',
  arm: 'viscera.arm',
  body: 'viscera.body',
  leg: 'viscera.leg'
};

// The local item database stores singular class names, while clipboard text and
// trade categories use the plural printed class.
const CLASS_ALIASES = {
  Amulet: 'Amulets',
  Belt: 'Belts',
  'Body Armour': 'Body Armours',
  Bow: 'Bows',
  Claw: 'Claws',
  Dagger: 'Daggers',
  Flask: 'Utility Flasks',
  Helmet: 'Helmets',
  Jewel: 'Jewels',
  'One Handed Axe': 'One Hand Axes',
  'One Handed Mace': 'One Hand Maces',
  'One Handed Sword': 'One Hand Swords',
  Quiver: 'Quivers',
  Ring: 'Rings',
  Sceptre: 'Sceptres',
  Shield: 'Shields',
  Staff: 'Staves',
  Tincture: 'Tinctures',
  'Two Handed Axe': 'Two Hand Axes',
  'Two Handed Mace': 'Two Hand Maces',
  'Two Handed Sword': 'Two Hand Swords',
  Wand: 'Wands',
  Tablet: 'Tablets',
  Focus: 'Foci',
  'Fishing Rod': 'Fishing Rods'
};

function normalizeClass(itemClass) {
  return CLASS_ALIASES[itemClass] || itemClass;
}

const POE2_CATEGORY_BY_CLASS = {
  Claws: 'weapon.claw',
  Daggers: 'weapon.dagger',
  'One Hand Swords': 'weapon.onesword',
  'One Hand Axes': 'weapon.oneaxe',
  'One Hand Maces': 'weapon.onemace',
  Spears: 'weapon.spear',
  Flails: 'weapon.flail',
  'Two Hand Swords': 'weapon.twosword',
  'Two Hand Axes': 'weapon.twoaxe',
  'Two Hand Maces': 'weapon.twomace',
  Quarterstaves: 'weapon.warstaff',
  Talismans: 'weapon.talisman',
  Bows: 'weapon.bow',
  Crossbows: 'weapon.crossbow',
  Traps: 'weapon.trap',
  Trap: 'weapon.trap',
  Wands: 'weapon.wand',
  Sceptres: 'weapon.sceptre',
  Staves: 'weapon.staff',
  'Fishing Rods': 'weapon.rod',
  Helmets: 'armour.helmet',
  'Body Armours': 'armour.chest',
  Gloves: 'armour.gloves',
  Boots: 'armour.boots',
  Quivers: 'armour.quiver',
  Shields: 'armour.shield',
  'Tower Shields': 'armour.towershield',
  'Crest Shields': 'armour.crestshield',
  Targes: 'armour.targe',
  Foci: 'armour.focus',
  Bucklers: 'armour.buckler',
  Amulets: 'accessory.amulet',
  Belts: 'accessory.belt',
  Rings: 'accessory.ring',
  Jewels: 'jewel',
  'Life Flasks': 'flask.life',
  'Mana Flasks': 'flask.mana',
  Charms: 'flask.charm',
  Flask: 'flask',
  Runes: 'currency.rune',
  'Soul Cores': 'currency.soulcore',
  Idols: 'currency.idol',
  Waystones: 'map.waystone',
  Tablets: 'map.tablet',
  'Map Fragments': 'map.fragment',
  Logbooks: 'map.logbook',
  Breachstones: 'map.breachstone',
  Baryas: 'map.barya',
  'Pinnacle Keys': 'map.bosskey',
  'Ultimatum Keys': 'map.ultimatum',
  'Sanctum Relics': 'sanctum.relic',
  'Skill Gems': 'gem.activegem',
  'Support Gems': 'gem.supportgem',
  'Meta Gems': 'gem.metagem',
  'Meta Skill Gem': 'gem.metagem',
  'Meta Skill Gems': 'gem.metagem',
  'Skill Gem': 'gem.activegem',
  'Support Gem': 'gem.supportgem',
  'Uncut Skill Gems': 'gem',
  'Uncut Spirit Gems': 'gem',
  'Uncut Support Gems': 'gem',
  'Uncut Skill Gem': 'gem',
  'Uncut Spirit Gem': 'gem',
  'Uncut Support Gem': 'gem',
  'Divination Cards': 'card',

  // PoE2 endgame / league item classes (trade category options verified
  // against /api/trade2/data/filters).
  Tablet: 'map.tablet',
  'Expedition Logbook': 'map.logbook',
  'Expedition Logbooks': 'map.logbook',
  Logbook: 'map.logbook',
  Logbooks: 'map.logbook',
  'Trial Coins': 'map.barya',
  'Trial Coin': 'map.barya',
  Baryas: 'map.barya',
  Barya: 'map.barya',
  'Inscribed Ultimatum': 'map.ultimatum',
  'Inscribed Ultimatums': 'map.ultimatum',
  'Ultimatum Keys': 'map.ultimatum',
  'Pinnacle Key': 'map.bosskey',
  Relics: 'sanctum.relic',
  Relic: 'sanctum.relic',
  'Sanctified Relic': 'sanctum.relic',
  'One Hand Sword': 'weapon.onesword',
  'Two Hand Sword': 'weapon.twosword',
  Omen: 'currency.omen',
  Omens: 'currency.omen'
};

const POE2_EQUIPMENT = new Set([
  'Claws', 'Daggers', 'One Hand Swords', 'One Hand Axes', 'One Hand Maces',
  'Spears', 'Flails', 'Two Hand Swords', 'Two Hand Axes', 'Two Hand Maces',
  'Quarterstaves', 'Talismans', 'Bows', 'Crossbows', 'Wands', 'Sceptres',
  'Staves', 'Fishing Rods', 'Traps', 'Trap', 'Helmets', 'Body Armours', 'Gloves', 'Boots',
  'Quivers', 'Shields', 'Tower Shields', 'Crest Shields', 'Targes', 'Foci', 'Bucklers'
]);

function lookupCategory(table, itemClass) {
  const normalized = normalizeClass(itemClass);
  if (!normalized) return null;
  const candidates = [normalized];
  if (!/s$/i.test(normalized)) candidates.push(`${normalized}s`);
  else candidates.push(normalized.replace(/s$/i, ''));
  for (const candidate of candidates) {
    if (table[candidate]) return table[candidate];
  }
  return null;
}

function categoryFor(itemClass, visceraSlot, game = 'poe1') {
  const normalized = normalizeClass(itemClass);
  if (game === 'poe2') return lookupCategory(POE2_CATEGORY_BY_CLASS, itemClass);
  if (normalized === 'Viscera') return VISCERA_CATEGORY[visceraSlot] || 'viscera';
  return lookupCategory(CATEGORY_BY_CLASS, itemClass);
}

// Classes whose base type is the item's identity (endgame content/tier/level)
// rather than a generic equipment slot. These must pin their exact base, even
// when the class itself has no category filter (e.g. PoE2 Wombgifts).
const POE2_IDENTITY_CLASS =
  /^(?:tablets?|waystones?|(?:expedition\s+)?logbooks?|breachstones?|baryas?|trial coins?|pinnacle keys?|inscribed ultimatums?|(?:sanctified\s+)?relics?|wombgifts?|coins?|uncut\s+(?:skill|spirit|support)\s+gems?)$/i;
const POE1_IDENTITY_CLASS =
  /^(?:breachstones?|(?:expedition\s+)?logbooks?|(?:sanctified\s+)?relics?|memories?|charts?|enshrouded items?|blueprints?|contracts?|heist (?:gear|tools?|cloaks?|brooches?|targets?)|grafts?|idols?|corpses?|leaguestones?|fishing rods?|sanctum research)$/i;

function isEndgameClass(itemClass, game = 'poe1') {
  const normalized = normalizeClass(itemClass);
  if (!normalized) return false;
  return game === 'poe2'
    ? POE2_IDENTITY_CLASS.test(normalized)
    : POE1_IDENTITY_CLASS.test(normalized);
}

/**
 * Item classes whose printed mods are local rolls (weapon damage, armour defences,
 * attack speed). Their trade stats are the "(Local)" twins. Quivers are excluded:
 * their mods describe your bow attacks, not the quiver's own damage.
 */
const EQUIPMENT_CLASSES = new Set([
  'Body Armours',
  'Helmets',
  'Gloves',
  'Boots',
  'Shields',
  'Bows',
  'Wands',
  'Staves',
  'Warstaves',
  'One Hand Swords',
  'Thrusting One Hand Swords',
  'Two Hand Swords',
  'One Hand Axes',
  'Two Hand Axes',
  'One Hand Maces',
  'Two Hand Maces',
  'Claws',
  'Daggers',
  'Rune Daggers',
  'Sceptres',
  'Fishing Rods'
]);

function isEquipment(itemClass, game = 'poe1') {
  const normalized = normalizeClass(itemClass);
  if (game === 'poe2') return POE2_EQUIPMENT.has(normalized);
  return EQUIPMENT_CLASSES.has(normalized);
}

module.exports = {
  categoryFor,
  isEquipment,
  normalizeClass,
  POE2_CATEGORY_BY_CLASS,
  POE2_EQUIPMENT,
  CATEGORY_BY_CLASS,
  EQUIPMENT_CLASSES,
  VISCERA_CATEGORY,
  POE2_IDENTITY_CLASS,
  POE1_IDENTITY_CLASS,
  isEndgameClass
};
