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

### Every other item class

The audit compared every class in the local PoE2/PoE1 matrices against GGG's
trade category metadata (`/api/trade2/data/filters` and
`/api/trade/data/filters`) and the item-search pipeline:

**PoE2 — 96 classes in local data: 69 supported, 27 explicitly unsupported /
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

**PoE1 — 80 classes in local data: 66 supported, 14 explicitly unsupported /
legacy.**

- **Newly mapped:** Breachstones (`map.breachstone`), Expedition Logbooks
  (`logbook`), Relics/Sanctified Relics (`sanctum.relic`), Charts (`chart`),
  Enshrouded Items (`enshrouded`), Blueprints (`heistmission.blueprint`),
  Contracts (`heistmission.contract`), Heist Gear/Tools/Cloaks/Brooches/Targets,
  Graft (`graft`), Idols (`idol`), Corpses (`corpse`), Leaguestones
  (`leaguestone`), Memories (`memoryline`), Fishing Rod (`weapon.rod`).
- **Defaults:** PoE1 logbooks/blueprints/other mapped endgame items pin their
  base and default-tick explicit + heist rows. PoE1 multi-area logbook
  implicits stay available but unticked, since one logbook prints several
  areas' implicits and ticking all of them would over-constrain the search.
- **Explicitly unsupported PoE1 classes:** Archnemesis Mods, Atlas Upgrade
  Items, GiftBox, Hidden Items, Incursion Items, Instance Local Items,
  Labyrinth Items, Labyrinth Trinkets, Microtransactions, Pantheon Souls,
  Pieces, Quest Items, RemovedItem, Sentinels.
- Currency/bulk classes (stackable currency, fragments, divination cards,
  incubators, Delve socketables, Cursed Ducat/Allflame/Metamorph samples, Vault
  Keys) stay on the currency path when their rarity/class routes there.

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
  local matrix class for both games; 69/96 PoE2 and 66/80 PoE1 are supported and
  the remainder exactly matches the documented unsupported lists.
- **Smoke:** `priceTabletOk` opens the Delirium Tablet fixture and asserts the
  pinned base, Uses remaining row (ticked, min 10), no mechanic/unmatched row,
  and listing cards. Capture: `Documentation/media/price-delirium-tablet.png`.
- Full suite **342/342**; overlay audit **109** checks.
- Live GGG trade searches were kept minimal and used a temporary rate budget;
  the other new endgame classes are covered by local parser/query tests and
  verified category mappings, not every class was live-searched.
