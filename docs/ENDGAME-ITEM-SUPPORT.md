# Endgame item support: Tablets + full item-class coverage review

## The report

A **Delirium Tablet** was not recognised by Price Check:

```
Item Class: Tablet
Rarity: Normal
Delirium Tablet
--------
Item Level: 1
--------
{ Implicit Modifier }
Adds a Mirror of Delirium to a Map
10 uses remaining
--------
Can be used in a personal Map Device to add modifiers to a Map.
```

The user also asked for a review of **every other item class** so there are no
silent "not supported" gaps or broad fallback searches.

## Why Tablets failed

1. **Singular class alias missing.** Trade's category is `map.tablet`, mapped
   under `Tablets`, but the clipboard prints `Item Class: Tablet`.
   `normalizeClass` had no `Tablet → Tablets` alias, so `categoryFor('Tablet')`
   returned `null`.
2. **No exact-base pin.** `isImportantBase` only covered jewellery, flasks,
   charms, jewels, special implicits and req≥60 bases. A Delirium Tablet was
   never pinned to `Delirium Tablet`.
3. **Two implicit lines, neither filterable as printed.** Trade indexes the
   mechanic + uses as one combined implicit (`implicit.stat_3879011313`:
   `"Adds a Mirror of Delirium to a Map \n# use remaining"`) plus a dedicated
   pseudo stat (`pseudo.pseudo_number_of_uses_remaining`:
   `"# uses remaining (Tablets)"`). The parser split the clipboard into
   `"Adds a Mirror of Delirium to a Map"` and `"10 uses remaining"`, both
   unmatched. `-1 Prefix Modifier allowed` on the previous Twisted Amulet report
   had the same header/class problem; this report generalised it.
4. **No uses filter.** Nothing turned `10 uses remaining` into an editable
   number row, so listings could not be narrowed by remaining uses.
5. **Normal items with only implicit/endgame mods got no defaults.**

## The fix

### Tablets (normal + unique)

- `categories.js`: `Tablet → Tablets → map.tablet`; new **endgame identity**
  classes pin their exact base.
- `client.js`: detects tablets by class or `tower_augment` base tag, extracts
  `tabletUses` from `N uses remaining`, skips the two unfilterable tablet
  implicit lines (the pinned base fixes the mechanic), and adds an editable
  **Uses remaining** row backed by `pseudo.pseudo_number_of_uses_remaining`
  (`min: 10` for a fresh tablet, MAX empty; default-ticked).
- Unique tablets keep the unique name + base (`Clear Skies` + `Delirium
  Tablet`), the uses filter and their unique modifiers.
- The trade query for the sample: `type: "Delirium Tablet"` plus
  `{ pseudo.pseudo_number_of_uses_remaining: { min: 10 } }`. Live result:
  **5,056** listings, 10 fetched (first 2 exalted); `exactBase: true`,
  `unmatched: []`.

### Uncut gems (0.106.1)

All **42** PoE2 Uncut Skill/Spirit/Support Gem levels (`uncut-skill-gem-1..20`,
`uncut-spirit-gem-4..20`, `uncut-support-gem-1..5`) have trade/currency ids and
price through the currency path (poe.ninja `UncutGems` family / exchange
fallback) when the profile is Path of Exile 2. They are in-person trades, not
Instant Buyout, so an item search with `status: securable` returns 0; Price
Check does not depend on that. A PoE2 uncut gem checked in the PoE1 profile now
explains the game mismatch. See
[TRADE-SEARCH-GAME-PROFILE.md](TRADE-SEARCH-GAME-PROFILE.md).

### Every other item class

The audit compared every class in the local PoE2/PoE1 matrices against GGG's
trade category metadata (`/api/trade2/data/filters` and
`/api/trade/data/filters`) and the item-search pipeline:

**PoE2 — 100 classes in local data: 70 supported, 30 explicitly unsupported /
legacy.**

- **Newly mapped endgame classes:** Tablet(s), Waystones, Expedition Logbook,
  Breachstones, Trial Coins (Baryas), Inscribed Ultimatum, Pinnacle Keys,
  Relics, Sanctified Relics, Wombgifts (base-type-only; no category on trade),
  Coin (base-type-only; trade has no Coin category), Uncut Skill/Spirit/Support
  Gems (`gem` category), Meta Skill Gem (`gem.metagem`), Vault Keys and Idols
  (currency/bulk path; poe.ninja families exist).
- **Trade-search fixes:**
  - Endgame item classes pin their exact base, so Waystone tiers, Tablet
    mechanics, Logbook biomes and Relic slots cannot mix.
  - Every explicit modifier on an endgame item is default-ticked (Waystones,
    Logbooks, Relics, Ultimatums, Breachstones, …).
  - Magic items now default-tick their valuable modifiers too (previously only
    rares and grown normals did).
  - PoE2 endgame random implicits (relic rolls, logbook/ultimatum/trial/
    breachstone level lines) default-tick when trade indexes them; unresolved
    base-property lines are no longer reported as "Read but not filterable".
  - Waystones send `type: "Waystone (Tier N)"` + `map_tier` + explicit mods.
    Derived Packsize/IIR/Drop Chance/Revives properties are **not** duplicated
    into `map_filters`; that over-constrained an exact waystone roll combination.
- **Explicitly unsupported PoE2 classes** (no trade market mapped; these are
  legacy/PoE1-only data rows, internal items, quests or systems without a trade
  category): Archnemesis Mods, Atlas Upgrade Items, Blueprints, Contracts,
  ConventionTreasure, Delve Stackable Socketable Currency, GiftBox, Heist
  Brooches/Cloaks/Gear/Targets/Tools, Hidden Items, Incubators, Incursion Items,
  Instance Local Items, Memories, Microtransactions, Pantheon Souls, Pieces,
  Quest Items, Sentinels, Transcendent Arm, Transcendent Leg,
  UncutReservationGem_OLD, UncutSkillGem_OLD, UncutSupportGem_OLD.

**PoE1 — 80 classes in local data: 64 supported, 16 explicitly unsupported /
legacy / unverified.**

- **Mapped:** Breachstones (`map.breachstone`), Expedition Logbooks (`logbook`),
  Relics and Sanctified Relics (`sanctum.relic`), Memories (`memoryline`),
  Sanctum Research (`sanctum.research`), Charts
  (`chart`), Enshrouded Items (`enshrouded`), Blueprints
  (`heistmission.blueprint`), Contracts (`heistmission.contract`), Heist
  Gear/Tools/Cloaks/Brooches/Targets, Graft (`graft`), Idols (`idol`), Corpses
  (`corpse`), Leaguestones (`leaguestone`), Fishing Rod (`weapon.rod`), and
  Pieces (`currency.piece`, unique fragments).
- **Logbooks (edge-case pass):**
  - area/faction identity now maps to GGG's `pseudo_logbook_area_*` /
    `pseudo_logbook_faction_*` presence filters and default-ticks them;
  - `Area contains an additional Underground Area` is parsed and sent as
    `implicit.stat_1160596338`;
  - plural `Area contains N additional Chest Markers` is normalised to GGG's
    singular `implicit.stat_4160330571` (a rolled regional implicit, optional);
  - `Area Level` is sent as `map_filters.area_level`; rolled area implicits stay
    unticked because one logbook prints several areas' rolls.
- **Blueprints / Contracts:** `Area Level` is sent as
  `map_filters.area_level`; revealed wing/escape/reward and job requirement
  rows are default-ticked (e.g. `heist_lockpicking`, `heist_demolition`).
- **Rolled implicits:** ranged base implicits now default-tick for Tinctures,
  Heist equipment and Grafts; Relic/Breachstone/Enshrouded random implicits
  default-tick. Fixed base implicits (Idols, Charts' "Voyage Modifier…") stay
  optional because the base pin covers them.
- **Sanctum Research:** base pinned (`Forbidden Tome` vs the other research
  items) with `type: "Forbidden Tome"` + category `sanctum.research`; live
  probe: 2,396 listings.
- **Charts:** new display names like `Chart (Abyssal Plain)` resolve through
  GGG's item list to the real trade type (`AbyssalPlain`) and carry
  `area_level`. Caveat: the cached trade types do not contain `Thermal Vents
  Chart`; that chart needs a data refresh before it can be searched.
- **Currency classes:** Stackable Currency, Currency, Divination Cards, Map
  Fragments, Misc Map Items, Delve Socketable Currency, Incubators, Cursed
  Ducat and Embers of the Allflame route by class/rarity to the currency path.
- **Explicitly unsupported PoE1 classes:** Archnemesis Mods, Atlas Upgrade
  Items, GiftBox, Gold, Hidden Items, Incursion Items, Instance Local Items,
  Labyrinth Items, Labyrinth Trinkets, Metamorph Samples, Microtransactions,
  Pantheon Souls, Quest Items, RemovedItem, Sentinels, Vault Keys.
  - `Gold`, `Metamorph Samples` are not tradeable; `Vault Keys` has no matching
    trade type; `RemovedItem` is internal (Fleshgraft/Growing Wombgift print as
    Graft/Wombgifts and are handled under those classes). PoE1 `Memories` and
    `Sanctified Relics` now use the official `memoryline` and `sanctum.relic`
    categories after the EE2 category audit.
  - PoE1 **Charms** are absent from the local 80-class matrix and have no trade
    category in the current filter metadata; they are not supported until the
    PoE1 data refresh adds them.

### No silent fallback

If an item class is neither mapped to a category, pinned by base, a gem/map
route, nor a currency route, Price Check now returns
`unsupported-class` with the parsed rows intact and the message
`No trade category is mapped for item class "…" yet.` It does **not** run a
category-less broad search that could show unrelated items.

## Verification

- **Delirium Tablet live check** (temporary rate budget): 5,056 available,
  10 fetched, first 2 exalted; `exactBase: true`, `unmatched: []`,
  uses filter enabled min 10. Fixture:
  `test/fixtures/price-result-delirium-tablet.json`.
- **Preview/query regression checks:** normal + unique Tablet, Waystone (tier +
  explicit mods + query body), Logbook (biome suppressed, explicit ticked),
  Relic (implicit ticked), Uncut gem, Inscribed Ultimatum, Trial Coin,
  Breachstone, Pinnacle Key, Wombgift, Coin, PoE1 logbook/blueprint, plus
  unsupported-class guard and currency routing.
- **Class coverage lock:** `test/endgame-classes.test.mjs` enumerates every
  local matrix class for both games; **69/96 PoE2** and **64/80 PoE1** are
  supported and the remainder exactly matches the documented unsupported lists.
- **PoE1 live probes** (temporary rate budget, Covens): Forbidden Tome in
  `sanctum.research` → 2,396; Prismatic Tincture in `tincture` → 4,028.
  Earlier `Sanctified Relic`/`Kirac's Memory` probes returned 0 before the
  EE2 category audit; those classes now map to `sanctum.relic`/`memoryline`
  and are covered by local preview/query tests. `Timeworn Reliquary Key` and
  `Aegis Tulgraft` remain unmapped/legacy probes.
- **PoE1 preview/query tests:** logbook area/faction/Underground/area-level,
  chest-marker singularisation, blueprint/contract area level + jobs, tincture/
  heist equipment/Graft rolled implicits, Idol fixed implicit stays optional,
  Relic random implicit, Sanctum Research base pin, new-chart trade type.
- **Smoke:** `priceTabletOk` opens the Delirium Tablet fixture and asserts the
  pinned base, Uses remaining row (ticked, min 10), no mechanic/unmatched row,
  and listing cards. Capture: `Documentation/media/price-delirium-tablet.png`.
- Full suite **452/452**; overlay audit **125** checks.
- Live GGG trade searches were kept minimal and used a temporary rate budget;
  the other new endgame classes are covered by local parser/query tests and
  verified category mappings, not every class was live-searched.
