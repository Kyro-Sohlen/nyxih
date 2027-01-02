'use strict';

/**
 * Query construction for /api/trade/search.
 *
 * Rares and magics filter by trade *category* (armour.quiver, weapon.bow, …),
 * because that is how the live market is priced; filtering by exact base type
 * narrows a common item to a handful of listings. Uniques filter by name.
 *
 * Kept separate from the client so the exact JSON that goes to GGG can be
 * printed, diffed and tested without touching the network.
 */

/**
 * @param {object} item parsed item
 * @param {{id: string, min: number|null}[]} filters one entry per enabled stat
 * @param {{category?: string|null}} options
 */
/**
 * The only status Nyxih searches with: the trade site's "Instant Buyout and In
 * Person". Offline sellers trade through Faustus now, so `any` and the online-only
 * modes are deliberately not offered.
 */
const STATUS = 'available';

function buildQuery(
  item,
  filters = [],
  {
    category = null,
    variantFlag = true,
    withBase = true,
    exactBase = false,
    miscFilters = true,
    fracturedOnly = false,
    corruptedOnly = false,
    nonCorruptedOnly = false,
    twiceCorruptedOnly = null,
    mapBonuses = true,
    rarityOverride = null,
    game = 'poe1',
    ee2Exact = false
  } = {}
) {
  const heist = {};
  const misc = {};
  const propertyGroups = { armour: {}, weapon: {}, socket: {} };
  const mapPropertyFilters = {};
  let typeIlvl = null;
  let typeQuality = null;
  for (const filter of filters) {
    const miscProperty = /^misc\.([a-z_]+)$/.exec(filter.id);
    if (miscProperty) {
      const value = {};
      if (Number.isFinite(filter.min)) value.min = filter.min;
      if (Number.isFinite(filter.max)) value.max = filter.max;
      if (!Object.keys(value).length) continue;
      if (game === 'poe2' && miscProperty[1] === 'ilvl') typeIlvl = value;
      else if (game === 'poe2' && miscProperty[1] === 'quality') typeQuality = value;
      else misc[miscProperty[1]] = value;
      continue;
    }
    const property = /^(armour|weapon|socket)\.([a-z_]+)$/.exec(filter.id);
    if (property) {
      const value = {};
      if (Number.isFinite(filter.min)) value.min = filter.min;
      if (Number.isFinite(filter.max)) value.max = filter.max;
      if (Object.keys(value).length) {
        const key = game === 'poe2' && property[1] === 'socket' && property[2] === 'count'
          ? 'rune_sockets'
          : property[2];
        propertyGroups[property[1]][key] = value;
      }
      continue;
    }
    const mapProperty = /^map\.([a-z_]+)$/.exec(filter.id);
    if (mapProperty) {
      const value = {};
      if (Number.isFinite(filter.min)) value.min = filter.min;
      if (Number.isFinite(filter.max)) value.max = filter.max;
      if (Object.keys(value).length) mapPropertyFilters[mapProperty[1]] = value;
      continue;
    }
    if (!/^heist_/.test(filter.id)) continue;
    const value = {};
    if (Number.isFinite(filter.min)) value.min = filter.min;
    if (Number.isFinite(filter.max)) value.max = filter.max;
    if (Object.keys(value).length) heist[filter.id] = value;
  }

  let statFilters = filters
    .filter(
      (filter) =>
        !/^heist_/.test(filter.id) &&
        !/^misc\./.test(filter.id) &&
        !/^map\./.test(filter.id) &&
        !/^(armour|weapon|socket)\./.test(filter.id) &&
        !/^meta\./.test(filter.id)
    );
  const makeStatEntry = (filter, id = filter.id) => {
    // Option stats carry their option in a "|N" suffix. GGG accepts the full
    // qualified id, and some stats (e.g. Prism of Belief skill choices) ONLY
    // match that way; the older base-id + value.option form returned 0 there.
    const entry = { id, disabled: false, hide: false };
    const value = {};
    if (filter.negated) {
      // "50% reduced X" is the same stat as "increased X" with value -50.
      if (Number.isFinite(filter.max)) value.min = -filter.max;
      if (Number.isFinite(filter.min)) value.max = -filter.min;
    } else {
      if (Number.isFinite(filter.min)) value.min = filter.min;
      if (Number.isFinite(filter.max)) value.max = filter.max;
    }
    if (Object.keys(value).length) entry.value = value;
    return entry;
  };

  const andEntries = [];
  const orGroups = [];
  let magebloodGroups = [];
  if (/^mageblood$/i.test(String(item.name || '').trim())) {
    const duplicate = filters.find((filter) => filter.id === 'meta.mageblood_duplicates');
    const legacySpecs = statFilters.filter((filter) =>
      /^explicit\.stat_264262054\|\d+$/.test(String(filter.id || ''))
    );
    if (duplicate && legacySpecs.length) {
      statFilters = statFilters.filter(
        (filter) => !/^explicit\.stat_264262054\|\d+$/.test(String(filter.id || ''))
      );
      const rawDuplicates = Number.isFinite(duplicate.min)
        ? duplicate.min
        : Number.isFinite(duplicate.max)
          ? duplicate.max
          : 4 - legacySpecs.length;
      let duplicates = Math.max(0, Math.min(3, Math.round(rawDuplicates)));
      if (legacySpecs.length + duplicates > 4) {
        duplicates = Math.max(0, 4 - legacySpecs.length);
      }
      const plainLegacy = () => legacySpecs.map((filter) => makeStatEntry(filter));
      const legacyWithValue = (value) =>
        legacySpecs.map((filter) => ({
          id: filter.id,
          disabled: false,
          hide: false,
          value: { ...value }
        }));
      if (duplicates === 0) {
        andEntries.push(...plainLegacy());
      } else if (legacySpecs.length + duplicates === 4) {
        if (duplicates === 3) {
          andEntries.push(...legacyWithValue({ min: 4 }));
        } else {
          andEntries.push(...plainLegacy());
          const values =
            duplicates === 2
              ? [{ min: 1 }, { min: 2 }, { min: 3 }]
              : [{ min: 1 }, { min: 2 }, { max: 2 }];
          magebloodGroups.push({
            type: 'count',
            value: { min: duplicates === 2 ? 4 : 7 },
            filters: legacySpecs.flatMap((filter) =>
              values.map((value) => ({
                id: filter.id,
                disabled: false,
                hide: false,
                value: { ...value }
              }))
            )
          });
        }
      } else {
        // EE2 hard cases: at least one legacy among all 14 has the required
        // copy count. For one duplicate the copy needs two listings; for two
        // duplicates one listing of any legacy type is enough.
        andEntries.push(...plainLegacy());
        const allLegacyIds = Array.from(
          { length: 14 },
          (_, index) => `explicit.stat_264262054|${index + 1}`
        );
        magebloodGroups.push({
          type: 'count',
          value: { min: 1 },
          filters: allLegacyIds.map((id) => ({
            id,
            disabled: false,
            hide: false,
            value: duplicates === 1 ? { min: 2 } : { min: 1 }
          }))
        });
      }
    }
  }
  for (const filter of statFilters) {
    if (/^item\.has_empty_modifier(?:\||$)/.test(String(filter.id || ''))) {
      const option = Number(String(filter.id).split('|')[1] || 0);
      const emptyId =
        option === 1
          ? 'pseudo.pseudo_number_of_empty_prefix_mods'
          : option === 2
            ? 'pseudo.pseudo_number_of_empty_suffix_mods'
            : 'pseudo.pseudo_number_of_empty_affix_mods';
      const entryValue = Number.isFinite(filter.min) ? { min: filter.min } : {};
      orGroups.push({
        type: 'count',
        value: { min: 1, max: 1 },
        filters: [{ id: emptyId, value: entryValue, disabled: false, hide: false }]
      });
      continue;
    }
    const altIds = Array.isArray(filter.orIds)
      ? filter.orIds.filter((id) => id && id !== filter.id)
      : [];
    if (!altIds.length) {
      andEntries.push(makeStatEntry(filter));
      continue;
    }
    // Alternate stat ids supplied by a caller are OR-ed inside a count group.
    // Count groups are AND-ed with the main "and" group by the trade API, so
    // the rest of the selected mods still apply.
    orGroups.push({
      type: 'count',
      value: { min: 1 },
      filters: [...new Set([filter.id, ...altIds])].map((id) => {
        // APT's Instant Recovery percent-merge puts the value-100 OR on the
        // percent stat while the flag stat is an unvalued OR alternative
        // (`{empty_if_100}`).
        const emptyIf100Alt =
          (filter.id === 'explicit.stat_2503377690' && id === 'explicit.stat_1526933524') ||
          (filter.id === 'explicit.stat_2894297982' && id === 'explicit.stat_3549040753') ||
          (filter.id === 'explicit.stat_3738001379' && id === 'explicit.stat_1546046884') ||
          (filter.id === 'explicit.stat_3032585258' && id === 'explicit.stat_398702949') ||
          (filter.id === 'explicit.stat_2213584313' && id === 'explicit.stat_3967845372') ||
          (filter.id === 'enchant.stat_636057969' && id === 'explicit.stat_2028847114') ||
          (filter.id === 'enchant.stat_1516661546' && id === 'implicit.stat_1625819882') ||
          (filter.id === 'explicit.stat_2839577586' && id === 'enchant.stat_942531362') ||
          (filter.id === 'explicit.stat_654274615' && id === 'explicit.stat_338121249') ||
          (filter.id === 'explicit.stat_4139135963' && id === 'explicit.stat_3433724931') ||
          (filter.id === 'explicit.stat_1865744989' && id === 'explicit.stat_1119465199') ||
          (filter.id === 'enchant.stat_4264358613' && id === 'explicit.stat_4007740198') ||
          (filter.id === 'enchant.stat_1606553462' &&
            (id === 'explicit.stat_1621470436' || id === 'fractured.stat_1621470436')) ||
          (filter.id === 'explicit.stat_1588094148' && id === 'explicit.stat_849085925') ||
          ((filter.id === 'explicit.stat_2361218755' || filter.id === 'fractured.stat_2361218755') &&
            id === 'explicit.stat_2695527599') ||
          ((filter.id === 'explicit.stat_424549222' && id === 'explicit.stat_1640259660') ||
            (filter.id === 'implicit.stat_424549222' && id === 'implicit.stat_1640259660'));
        if (emptyIf100Alt) {
          return { id, disabled: false, hide: false };
        }
        return makeStatEntry(filter, id);
      })
    });
  }
  const statGroups = [];
  if (andEntries.length || !orGroups.length) statGroups.push({ type: 'and', filters: andEntries });
  statGroups.push(...orGroups);
  statGroups.push(...magebloodGroups);

  const query = {
    status: { option: STATUS },
    stats: statGroups
  };
  const setRarity = (option) => {
    if (!option) return;
    query.filters = query.filters || {};
    query.filters.type_filters = query.filters.type_filters || { filters: {} };
    query.filters.type_filters.filters = query.filters.type_filters.filters || {};
    query.filters.type_filters.filters.rarity = { option };
  };

  const tradeBase = item.tradeBase || item.baseType;
  const isMap = /^maps$/i.test(item.itemClass || '');
  const isWaystone =
    /^waystones?$/i.test(item.itemClass || '') ||
    /^waystone\s*\(tier\s+\d+\)/i.test(String(tradeBase || ''));
  const isLogbook = /^(?:expedition\s+)?logbooks?$/i.test(item.itemClass || '');
  const isHeistMission = /^(?:blueprints?|contracts?)$/i.test(item.itemClass || '');
  const isChart = /^charts?$/i.test(item.itemClass || '');
  const isSanctumResearch = /^sanctum research$/i.test(item.itemClass || '');

  if (item.rarity === 'unique') {
    // The unique name is fixed and the official trade site matches it even on
    // unidentified listings, so use it whenever it is known (clipboard name,
    // base-resolved unique, or the user's pick). Only skip the literal
    // "Unidentified"/base line, which is not a unique name.
    const uniqueName = String(item.tradeName || item.name || '').trim();
    const looksLikeBase =
      item.unidentified &&
      !item.uniqueNameKnown &&
      uniqueName.toLowerCase() === String(item.baseType || '').trim().toLowerCase();
    if (uniqueName && !/^unidentified$/i.test(uniqueName) && !looksLikeBase) {
      query.name = uniqueName;
    }
    // 77 unique names exist on more than one base (Precursor's Emblem on five
    // rings, Asphyxia's Wrath on three quivers). Name alone mixes those markets.
    if (withBase && tradeBase && !isMap) query.type = tradeBase;

    // GGG's PoE1 field is `mutated` for Foulborn. Sending `mutated:false`
    // makes the search endpoint return 502, so normal uniques omit the flag.
    if (game === 'poe1' && variantFlag && item.variant === 'foulborn') {
      misc.mutated = { option: 'true' };
    } else if (game === 'poe1' && variantFlag && item.variant === 'vestigial') {
      misc.vestigial = { option: 'true' };
    }
  } else if (exactBase && tradeBase) {
    query.type = tradeBase;
  } else if (item.unidentified && withBase && tradeBase && !isMap && !/^unidentified$/i.test(tradeBase)) {
    // Unidentified rares/jewels/normal gear are identified by their base type,
    // just like unidentified uniques; never widen to the whole item category.
    query.type = tradeBase;
  } else if (category) {
    const categoryOption =
      game === 'poe2' && category === 'map.waystone' ? 'map' : category;
    query.filters = { type_filters: { filters: { category: { option: categoryOption } } } };
  } else if (tradeBase) {
    query.type = tradeBase;
  }

  // Viscera need both: the category is the slot (arm/leg/…) and the type is the body
  // part. Category alone was matching the wrong slot and returning nothing.
  if (/^viscera$/i.test(item.itemClass || '') && tradeBase) {
    query.type = tradeBase;
    if (category) query.filters = { type_filters: { filters: { category: { option: category } } } };
  }

  // Maps are their tier and their rolls. The printed "Map (Tier N)" line is not a trade
  // type; tier and bonuses live under map_filters.
  if (isMap || isWaystone || isLogbook || isHeistMission || isChart || isSanctumResearch) {
    const mapFilters = { ...mapPropertyFilters };
    if (Number.isFinite(item.mapTier)) mapFilters.map_tier = { min: item.mapTier, max: item.mapTier };
    if (
      (isLogbook || isHeistMission || isChart || isSanctumResearch) &&
      Number.isFinite(item.areaLevel)
    ) {
      mapFilters.area_level = { min: item.areaLevel, max: item.areaLevel };
    }
    // Waystones are pinned by type ("Waystone (Tier N)") and every explicit
    // mod is ticked; sending their derived Packsize/IIR/Drop Chance/Revives
    // properties as extra map_filters duplicated those mods and made an exact
    // roll combination over-constrained. Only the tier is sent for waystones.
    if (isMap) {
      if (/blight-ravaged/i.test(tradeBase || '')) mapFilters.map_uberblighted = { option: 'true' };
      else if (/blighted/i.test(tradeBase || '')) mapFilters.map_blighted = { option: 'true' };
      if (mapBonuses !== false) {
        for (const [key, value] of Object.entries(item.mapBonus || {})) {
          // PoE2's map filters expose IIR, packsize and drop chance but not item
          // quantity; sending the PoE1 map_iiq key would reject the query.
          if (!Number.isFinite(value) || (game === 'poe2' && key === 'map_iiq')) continue;
          mapFilters[key] = { min: value };
        }
      }
    }
    if (Object.keys(mapFilters).length) {
      query.filters = query.filters || {};
      query.filters.map_filters = { filters: mapFilters };
    }
  }

  // Fractured and corrupted copies are priced differently, but they are not
  // excluded by default — the whole market shows first, and the popup offers a
  // one-click filter when the item actually carries the flag.
  if (miscFilters) {
    const hasUnrevealedCountFilter = statFilters.some((filter) =>
      /^pseudo\.pseudo_number_of_unrevealed_(?:(?:prefix|suffix)_)?mods$/.test(String(filter.id || ''))
    );
    // Keep the trade site's Unrevealed property alongside the exact visible
    // prefix/suffix count rows for a PoE2 unique. The counts identify the
    // remaining slots; this property is the site's own "Unrevealed: Yes"
    // control and stays active while either count row is enabled.
    if (
      item.isVeiled &&
      (game !== 'poe2' || (item.rarity === 'unique' && hasUnrevealedCountFilter))
    ) {
      misc.veiled = { option: 'true' };
    }
    if (game !== 'poe2' && item.sanctified) misc.sanctified = { option: 'true' };
    if (game !== 'poe2' && item.mirrored) misc.mirrored = { option: 'true' };
    if (fracturedOnly) misc.fractured_item = { option: 'true' };
    if (nonCorruptedOnly) {
      misc.corrupted = { option: 'false' };
    } else if (corruptedOnly) {
      misc.corrupted = { option: 'true' };
      // Twice-corrupted is a consequence of selecting both corruption implicits,
      // not a blanket requirement. Requiring it when only one implicit is ticked
      // (or none) hides every single-corrupted copy that matches the selected
      // implicit; callers pass twiceCorruptedOnly only when every corruption
      // implicit is actually being filtered.
      const requireTwice = twiceCorruptedOnly === null ? Boolean(item.twiceCorrupted) : Boolean(twiceCorruptedOnly);
      if (requireTwice) misc.twice_corrupted = { option: 'true' };
      else if (!item.twiceCorrupted) misc.twice_corrupted = { option: 'false' };
    }
    // Reference-style clean-state defaults. Only parsed items carry these
    // booleans (false means explicitly clean), so synthetic queries that omit
    // them keep their old broad-market behaviour. Maps deliberately leave the
    // corrupted filter open; the remaining states use the ordinary rarity
    // gates. Explicit user state toggles above always win.
    const rarity = String(item.rarity || '').toLowerCase();
    const isMapClass = /^maps?$/i.test(String(item.itemClass || ''));
    const isMapMarket =
      isMapClass || (game === 'poe2' && /^waystones?$/i.test(String(item.itemClass || '')));
    if (
      item.corrupted === false &&
      !isMapMarket &&
      /^(?:normal|magic|rare|unique)$/.test(rarity) &&
      !corruptedOnly &&
      !nonCorruptedOnly &&
      !item.sanctified
    ) {
      misc.corrupted = { option: 'false' };
    }
    if (item.mirrored === false && /^(?:normal|magic|rare)$/.test(rarity)) {
      misc.mirrored = { option: 'false' };
    }
    if (
      game === 'poe2' &&
      item.sanctified === false &&
      /^(?:normal|magic|rare)$/.test(rarity) &&
      (isMapMarket || (!item.corrupted && !item.twiceCorrupted))
    ) {
      misc.sanctified = { option: 'false' };
    }
    if ((game !== 'poe2' || ee2Exact) && item.fractured === false && !fracturedOnly) {
      misc.fractured_item = { option: 'false' };
    }
    if (
      game === 'poe2' &&
      item.corrupted === true &&
      !item.twiceCorrupted &&
      !isMapMarket &&
      /^(?:normal|magic|rare|unique)$/.test(rarity) &&
      !corruptedOnly &&
      !nonCorruptedOnly
    ) {
      misc.twice_corrupted = { option: 'false' };
    }
  }

  // Rarity: an explicit selection wins for non-unique items. Without one, keep
  // the old market-specific defaults for direct query callers (uniques, unidentified
  // copies and exact-base Exceptional equipment). The price pipeline itself supplies
  // the item's rarity by default so a white/blue/yellow item prices its own market.
  if (item.rarity === 'unique') {
    if (game !== 'poe2') setRarity('unique');
  } else if (rarityOverride && rarityOverride !== 'any') {
    setRarity(rarityOverride);
  }
  // Exceptional equipment is a Normal base whose trade type is the underlying
  // base (the listing's display typeLine still starts with "Exceptional").
  // Keep exact-base searches in that Normal market instead of mixing in
  // magic/rare items that picked up quality from other mechanics.
  if (
    !rarityOverride &&
    exactBase &&
    game === 'poe2' &&
    String(item.rarity || '').toLowerCase() === 'normal' &&
    (item.exceptional === true || /^Exceptional\s+/i.test(String(item.baseType || '')))
  ) {
    setRarity('normal');
  }

  // Unidentified items are their own market, and on uniques it can be the more
  // valuable one. Never let an unidentified item mix with identified listings.
  if (item.unidentified) {
    if (game === 'poe2') {
      if (item.rarity === 'unique') misc.identified = { option: 'false' };
      if (Number(item.unidentifiedTier) >= 5) {
        misc.unidentified_tier = { min: Number(item.unidentifiedTier) };
      }
    } else {
      misc.identified = { option: 'false' };
    }
    if (!rarityOverride && game !== 'poe2') {
      const rarity = String(item.rarity || '').toLowerCase();
      if (!isMap && ['unique', 'rare', 'magic', 'normal'].includes(rarity)) {
        setRarity(rarity);
      }
    }
  }

  if (Object.keys(misc).length) {
    query.filters = query.filters || {};
    query.filters.misc_filters = { filters: misc };
  }

  if (typeIlvl) {
    query.filters = query.filters || {};
    query.filters.type_filters = query.filters.type_filters || { filters: {} };
    query.filters.type_filters.filters = query.filters.type_filters.filters || {};
    query.filters.type_filters.filters.ilvl = typeIlvl;
  }
  if (typeQuality) {
    query.filters = query.filters || {};
    query.filters.type_filters = query.filters.type_filters || { filters: {} };
    query.filters.type_filters.filters = query.filters.type_filters.filters || {};
    query.filters.type_filters.filters.quality = typeQuality;
  }

  if (Object.keys(heist).length) {
    query.filters = query.filters || {};
    query.filters.heist_filters = { filters: heist };
  }

  for (const [group, groupFilters] of Object.entries(propertyGroups)) {
    if (!Object.keys(groupFilters).length) continue;
    query.filters = query.filters || {};
    // PoE2 exposes armour, weapon and socket values under equipment_filters.
    const groupName = game === 'poe2'
      ? 'equipment_filters'
      : `${group}_filters`;
    query.filters[groupName] = query.filters[groupName] || { filters: {} };
    Object.assign(query.filters[groupName].filters, groupFilters);
  }

  // Corruption is deliberately NOT filtered: it would hide most of the market.
  // Listings carry a corrupted badge instead.

  // PoE2 crossbows share a category with Trarthan Cannon, whose exclusive
  // implicit means "Cannot load or fire Ammunition". The ordinary crossbow
  // market is the inverse of that stat; excluding it reproduces EE2's
  // category-specific rule and prevents cannons polluting the crossbow market.
  if (
    game === 'poe2' &&
    /^crossbows?$/i.test(String(item.itemClass || '').trim()) &&
    !/trarthan\s+cannon/i.test(
      [item.tradeBase, item.baseType, item.typeLine].filter(Boolean).join(' ')
    ) &&
    !query.stats.some(
      (group) =>
        group.type === 'not' &&
        (group.filters || []).some((entry) => entry.id === 'implicit.stat_3663551379')
    )
  ) {
    query.stats.push({
      type: 'not',
      disabled: false,
      filters: [{ id: 'implicit.stat_3663551379', disabled: false, hide: false }]
    });
  }

  return { query, sort: { price: 'asc' } };
}

function tradeUrl(league, searchId, game = 'poe1') {
  if (game === 'poe2') {
    // PoE2's trade site moved to pathofexile2.com; old /trade2 links still load
    // ordinary searches but no longer support Live Search correctly.
    return `https://pathofexile2.com/trade/search/poe2/${encodeURIComponent(league)}/${encodeURIComponent(searchId)}`;
  }
  return `https://www.pathofexile.com/trade/search/${encodeURIComponent(league)}/${encodeURIComponent(searchId)}`;
}

module.exports = { buildQuery, tradeUrl, STATUS };
