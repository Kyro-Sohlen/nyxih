# Stat handling audit — searches and "Open in trade"

Date: 2026-12-14 · Applies to Nyxih 0.97.3.

This audit covers every trade-stat path: price-check queries, the Trade Search
builder and its "Open on site" URL, and the price-list **Open in trade** query. It
uses the local crafting matrix, the cached GGG trade-stat table and live checks
against the official trade API/site.

## Data sources

| Source | Size / scope |
| --- | --- |
| Cached GGG trade stats — PoE1 (`trade-stats-poe1.json`) | 18,678 entries; 93 `(Local)` twins; 7,931 numberless; 453 multi-`#`; 2,258 option entries |
| Cached GGG trade stats — PoE2 (`trade-stats-poe2.json`) | 9,325 entries; 40 `(Local)` twins; 4,529 numberless; 107 multi-`#`; 3,836 option entries |
| PoE1 matrix DB (`data/poe1/db/nyxih-poe1.sqlite`) | 118,899 modifier→trade rows over 8,696 stat IDs; 18,459 known trade texts; 60,640 modifier texts |
| PoE2 matrix DB (`data/poe2/db/nyxih-poe2.sqlite`) | 13,878 modifiers; no modifier→trade mapping table (classification comes from the cached GGG table) |

Run the offline part with `npm run audit:stats`.

## Findings and fixes

### 1. Open in trade sent global Accuracy / Attack Speed

**Cause:** `mapListing()` did not put `itemClass` on its listing object, so
`listingSearchUrl()` saw no equipment class and resolved stats with
`preferLocal: false`. A weapon's `+32 to Accuracy Rating` and `7% increased
Attack Speed` became the global trade stats.

**Fix:** `mapListing()` now carries `itemClass`; `listingSearchUrl()` also falls
back to the cached item index's base group (`weapon` / `armour`) when the trade
API omits the class (PoE2 fetch currently does). Local preference is a single
shared rule (`preferLocalStat`): weapons use local twins for their own rolls;
armour/shields only for defences/block; attack speed and accuracy printed on
gloves/boots/armour are global.

**Live proof (PoE2, Conquerors of Wraeclast, Charged Dirk):**

| Query | Result |
| --- | --- |
| Fixed query (local Accuracy/Attack Speed, numberless implicit without values) | **1 result**, account `PantyPastrami#6568` — the exact listed item |
| Old query (global Accuracy/Attack Speed + implicit `0/0`) | **0 results** |

### 2. Numberless implicits were sent with min/max 0

**Cause:** the listing builder wrote `{min: value, max: value}` for any finite
numeric value; trade mods without rolls carry `0`/nothing, and a numberless
implicit such as “Impales inflicted with this Weapon are Electrified” then
required a `0` roll that does not exist.

**Fix:** min/max are only emitted when the resolved trade stat has a `#`
placeholder. The live query above keeps the implicit as a presence filter and
finds the listing; the same rule is covered by unit tests for numberless,
rolled and option stats.

### 3. Local-only stats lost the requested type

**Cause:** local twins were found by resolving the global text first and then
looking up `"<text> (Local)"`. For stats that only exist as a local twin in the
requested type (implicit Armour/ES, PoE2 rune/enchant/crafted/desecrated rolls),
the global hit was `explicit.*`, so the result stayed `explicit.*` even when the
mod was implicit or a rune. On the trade site that is the wrong stat bucket.

**Fix:** when local preference is active, `resolveMod()` first looks up the
requested type's local twin directly (`localTwinFor`), and the post-resolution
fallback never moves a stat to a different type.

**Audit result:**

- PoE1: 93/93 local twins resolve from printed text to the exact same type + id; 54/54 global rows with a local twin switch to it.
- PoE2: 40/40 local twins; 33/33 global rows.
- PoE1 matrix DB: local stats × item classes match the class rule 199/199
  (cache-covered local stats; `Hidden Items` excluded as an internal class).

### 4. Price search missed local twins for non-explicit mod types

**Cause:** price resolution only preferred local when the effective mod type was
explicit/implicit. Fractured/crafted rolls in exact-base mode and PoE2 rune
rolls resolved globally; the old armour-speed special case was narrower than the
real rule.

**Fix:** both price and listing paths call `preferLocalStat(itemClass, text,
type, game)`. The PoE1 matrix DB check above confirms:

- Attack speed, accuracy, physical/elemental/chaos damage, leech and poison local
  twins roll on weapons.
- Defence/block local twins roll on armour/shields/foci.
- Gloves/boots/helmets roll local defences, but their attack speed is global.
- Rings/jewels/flasks are never local.

### 5. Multi-placeholder and compound stats

The official trade site treats a stat with several `#` slots as the **average**
of those rolls (e.g. 1–25 lightning is searched as average 13; Adds 6–10 is
searched as 8). This is documented by the trade community
([1](https://www.pathofexile.com/forum/view-thread/3721495),
[2](https://www.pathofexile.com/forum/view-thread/3926562)) and matches what the
trade site displays for Adds 8/8.

**Fix:** value extraction now matches the printed line against the resolved
trade template and averages only the actual `#` captures. Literal constants are
ignored — e.g. “Adds 5 to 10 … per 20 Intelligence” averages 5 and 10 (7.5), not
the 20; “Alternating every 5 seconds: Take 4% / 7%” averages 4 and 7.

### 6. Option stats sent the display ID with `|option`

**Cause:** trade stats represent choices as `explicit.stat_123|2`. The trade API
expects `{id: "explicit.stat_123", value: {option: 2}}`; price queries sent the
`|2` form, and Trade Search sent it with min/max instead of an option.

**Fix:**

- Listing builder already converted these correctly.
- `buildQuery()` (price checks) converts `|N` IDs to base id + `value.option`.
- `search-service.buildBody()` does the same for Trade Search and raw probes.
- Trade Search renders option stats without MIN/MAX boxes.

### 7. General invariants verified

- Numberless stats never get min/max in price queries (`groupMin` returns null
  for zero roll/bounds) or listing queries.
- Option stats carry only `value.option`, never min/max.
- PoE1 matrix DB: every modifier→trade mapping (118,899 rows) points at a known
  trade stat id; 4 DB-only and 4 cache-only stats are live hotfix drift in the
  cached GGG table, not mapping errors.
- `mapListing()` + real API response: mapped the live Charged Dirk listing with
  all seven mods and derived the same local/global filters as the manual query.

### 8. Unique mods, choice-pool stats and corruption (0.98.0 follow-up)

The PoE1 testing pass exposed two gaps that the local/global audit did not
cover: unique filters were skipping numberless/fixed rows (including
price-defining random-pool lines like Zana's Ingenuity's "Elemental Resistances
cannot be Penetrated"), and corruption metadata was not reflected in default
selection or twice-corrupted queries. Unique items now tick every resolved mod,
and the matrix's variant metadata classifies random choice/pool rows for the
price-aware fallback (keep presence + stable rolls, drop choice numeric rows,
at most two fallback searches). Corruption defaults are item-kind aware:
corrupted uniques/gems search corrupted copies, rares and other gear do not;
corrupt outcomes (including numberless Glancing Blows in their own block) are
parsed as implicit, labelled corrupted, auto-ticked and uncheckable, with an
explicit `C` badge/section. Single/double-corrupt queries use `corrupted` +
`twice_corrupted` correctly, and Twice Corrupted is only forced when both
corruption outcomes are ticked. A live Covens check of Zana's Ingenuity with both
presence mods found 5 listings (30–85 div). Details, sources and live checks are
in [POE1-OVERLAY-AUDIT.md](POE1-OVERLAY-AUDIT.md). Unidentified items of every
kind (unique/jewel/rare/magic/normal/map/gem/cluster) force `identified=false`.
Unidentified uniques resolve their fixed unique name from the base (one
candidate auto-selected, several prompt a chooser) and send name + base type;
unidentified rares/jewels send base type + rarity.

## Tests

`test/listing-trade.test.mjs` (12 tests) covers:

- local Accuracy/Attack Speed on weapons, no min/max for numberless implicits,
  kept values for rolled implicits, fallback value from printed roll;
- class-aware local preference (weapons vs gloves, quivers, shields, armour,
  rings);
- multi-`#` averaging and literal-constant exclusion;
- option stats in listing queries, price queries and Trade Search;
- implicit/rune/fractured local twins preserving their type.

Regression suites: `npm run test:matrix` (194 tests as of 0.99.3; unique/corrupt/
unidentified unique-name resolution, guide-tips, area-ID classification/helper
visibility/map auto-start gating, running-game detection/profile policy and
PoE1 companion/regex coverage), `npm run audit:overlay` (81 checks), overlay
smoke (source + installed).

## Residual limits

- PoE2's local matrix has no modifier→trade mapping table; trade classification
  uses the cached GGG stat table plus item-class/group context.
- PoE2 trade fetch responses do not expose `itemClass`, so the listing path
  relies on the cached item index base group when deciding weapon vs armour
  local preference. If the item index cannot be loaded, local twins can still
  fall back to global (the query remains valid, just broader).
- Price-check values are intentionally thresholds (tier floor / margin), not
  exact averages; "Open in trade" uses exact min=max average.
- Currency/bulk exchange and gem/mercenary special pipelines are outside this
  audit.

## References

- Official trade API endpoints: `/api/trade/search`, `/api/trade/fetch`,
  `/api/trade2/...`; stat tables from `/api/trade/data/stats` and
  `/api/trade2/data/stats`.
- Trade community on averaging multi-`#` filters:
  [forum thread](https://www.pathofexile.com/forum/view-thread/3721495),
  [forum thread](https://www.pathofexile.com/forum/view-thread/3926562).
- Official trade search request format: [PoEDB API notes](https://poedb.tw/us/API:Trade).
