'use strict';

/**
 * PoE1 Bestiary beasts for the Services bulk exchange picker.
 *
 * GGG's PoE1 trade static data lists 51 beasts under the `Beasts` group but
 * gives them no image fields, so buildServicesMeta's icon-driven bulk catalog
 * drops every one of them. These ids and names are taken verbatim from that
 * group (snapshot: `.tools/poe1-static-raw.json`) and are the values the trade
 * site expects for a bulk exchange item.
 */

const BEAST_GROUP = 'Beasts';
const BEAST_KIND = 'beast';
const BEAST_ICON = './assets/beast.svg';

/** 51 PoE1 Bestiary beasts, in GGG trade-static order. */
const POE1_BEAST_BULK_ITEMS = [
  { id: 'farric-tiger-alpha', name: 'Farric Tiger Alpha' },
  { id: 'farric-flame-hellion-alpha', name: 'Farric Flame Hellion Alpha' },
  { id: 'farric-frost-hellion-alpha', name: 'Farric Frost Hellion Alpha' },
  { id: 'farric-lynx-alpha', name: 'Farric Lynx Alpha' },
  { id: 'farric-chieftain', name: 'Farric Chieftain' },
  { id: 'farric-ape', name: 'Farric Ape' },
  { id: 'farric-goatman', name: 'Farric Goatman' },
  { id: 'farric-wolf-alpha', name: 'Farric Wolf Alpha' },
  { id: 'farric-magma-hound', name: 'Farric Magma Hound' },
  { id: 'farric-pit-hound', name: 'Farric Pit Hound' },
  { id: 'farric-gargantuan', name: 'Farric Gargantuan' },
  { id: 'farric-ursa', name: 'Farric Ursa' },
  { id: 'farric-taurus', name: 'Farric Taurus' },
  { id: 'farric-goliath', name: 'Farric Goliath' },
  { id: 'saqawine-retch', name: 'Saqawine Retch' },
  { id: 'saqawine-vulture', name: 'Saqawine Vulture' },
  { id: 'saqawine-rhoa', name: 'Saqawine Rhoa' },
  { id: 'saqawine-rhex', name: 'Saqawine Rhex' },
  { id: 'saqawine-cobra', name: 'Saqawine Cobra' },
  { id: 'saqawine-blood-viper', name: 'Saqawine Blood Viper' },
  { id: 'saqawine-chimeral', name: 'Saqawine Chimeral' },
  { id: 'fenumal-queen', name: 'Fenumal Queen' },
  { id: 'fenumal-scrabbler', name: 'Fenumal Scrabbler' },
  { id: 'fenumal-devourer', name: 'Fenumal Devourer' },
  { id: 'fenumal-plagued-arachnid', name: 'Fenumal Plagued Arachnid' },
  { id: 'fenumal-hybrid-arachnid', name: 'Fenumal Hybrid Arachnid' },
  { id: 'fenumal-widow', name: 'Fenumal Widow' },
  { id: 'fenumal-scorpion', name: 'Fenumal Scorpion' },
  { id: 'craicic-vassal', name: 'Craicic Vassal' },
  { id: 'craicic-squid', name: 'Craicic Squid' },
  { id: 'craicic-watcher', name: 'Craicic Watcher' },
  { id: 'craicic-sand-spitter', name: 'Craicic Sand Spitter' },
  { id: 'craicic-shield-crab', name: 'Craicic Shield Crab' },
  { id: 'craicic-savage-crab', name: 'Craicic Savage Crab' },
  { id: 'craicic-spider-crab', name: 'Craicic Spider Crab' },
  { id: 'craicic-maw', name: 'Craicic Maw' },
  { id: 'craicic-chimeral', name: 'Craicic Croaker' },
  { id: 'farrul-first-of-the-plains', name: 'Farrul, First of the Plains' },
  { id: 'saqawal-first-of-the-sky', name: 'Saqawal, First of the Sky' },
  { id: 'fenumus-first-of-the-night', name: 'Fenumus, First of the Night' },
  { id: 'craiceann-first-of-the-deep', name: 'Craiceann, First of the Deep' },
  { id: 'the-black-morrigan', name: 'Black Mórrigan' },
  { id: 'wild-bristle-matron', name: 'Wild Bristle Matron' },
  { id: 'wild-hellion-alpha', name: 'Wild Hellion Alpha' },
  { id: 'wild-brambleback', name: 'Wild Brambleback' },
  { id: 'vivid-watcher', name: 'Vivid Watcher' },
  { id: 'vivid-vulture', name: 'Vivid Vulture' },
  { id: 'vivid-abberarach', name: 'Vivid Abberarach' },
  { id: 'primal-rhex-matriarch', name: 'Primal Rhex Matriarch' },
  { id: 'primal-crushclaw', name: 'Primal Crushclaw' },
  { id: 'primal-cystcaller', name: 'Primal Cystcaller' }
];

function isBeastBulkItem(item) {
  return Boolean(item && (item.kind === BEAST_KIND || item.group === BEAST_GROUP));
}

/**
 * Add the PoE1 Bestiary beasts to an icon-resolved bulk item list.
 *
 * Existing entries are left exactly as they are; a beast whose id or name is
 * already present is skipped rather than duplicated or overwritten. PoE2 (and
 * any other game) has no Bestiary bulk group, so its list is returned as a copy.
 */
function mergeBeastBulkItems(game, items, icon = BEAST_ICON) {
  const base = Array.isArray(items) ? items.slice() : [];
  if (game !== 'poe1') return base;
  const seenIds = new Set();
  const seenNames = new Set();
  for (const item of base) {
    if (!item) continue;
    if (item.id != null) seenIds.add(String(item.id));
    if (item.name != null) seenNames.add(String(item.name).toLowerCase());
  }
  for (const beast of POE1_BEAST_BULK_ITEMS) {
    if (seenIds.has(beast.id) || seenNames.has(beast.name.toLowerCase())) continue;
    base.push({ id: beast.id, name: beast.name, icon, group: BEAST_GROUP, kind: BEAST_KIND });
  }
  base.sort((a, b) => String(a?.name ?? '').localeCompare(String(b?.name ?? '')));
  return base;
}

module.exports = {
  BEAST_GROUP,
  BEAST_KIND,
  BEAST_ICON,
  POE1_BEAST_BULK_ITEMS,
  isBeastBulkItem,
  mergeBeastBulkItems
};
