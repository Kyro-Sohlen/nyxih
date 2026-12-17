# Bulk item pricing (PoE1): poe.ninja values, trend, and no website listings

> **1.0.0c update (0.108.6):** the Conquerors of Wraeclast Reforging currencies
> are **Sanguar Resin** (was Crimson Copper), **Sanguar Thread** (was Crimson
> Leather) and **Sanguar Oil** (was Crimson Silver). GGG's trade/static IDs and
> poe.ninja's current IDs/labels remain `crimson-copper/leather/silver` and
> “Crimson …”; Nyxih resolves display names/icons from GGG static data and the
> PoE2 family fallback accepts `sanguar (resin|thread|oil)`, so cards and
> siblings show the new names. `Crimson Iron` is unchanged. See
> [POE2-DATA-AUDIT-2026-12-17.md](POE2-DATA-AUDIT-2026-12-17.md).

## The report

For **Runic Astrolabe** (Path of Exile 1, `Currency Item`), Nyxih's price check
showed **1 Divine**, while PoE Overlay showed roughly **5 chaos** and a 7-day
gain around **+78%**.

## What was actually happening

Runic Astrolabe does route through the bulk/currency price path correctly
(`Item Class: Currency Item`, `Rarity: Currency`), and its GGG exchange id is
`runic-astrolabe`. Two things went wrong after that:

1. **poe.ninja keeps Astrolabes in their own `Astrolabe` category.** The old
   category map only tried `Currency` and `Fragment`, so every astrolabe missed
   poe.ninja and fell through to GGG's raw bulk exchange. The same gap existed
   for other modern bulk categories (Runegraft, Allflame Ember, Thread, Omen,
   Delirium Orb, Enshrouding Crystal, Artifact, Ducat).
2. **GGG's live bulk exchange book for Runic Astrolabe was effectively empty.**
   Checked on 2026-12-15 in Covens: `have=chaos, want=runic-astrolabe` returned
   **0 offers**; `have=divine, want=runic-astrolabe` returned **one stale 1:1
   offer** from 2026-12-14. The old fallback took the cheapest offer and rendered
   it, so one stale 1-divine listing became the headline price.

This was not a stale GGG data feed and not GGG's own average: GGG's exchange
endpoint only lists offers, and its chaos book had no sellers at that moment.
poe.ninja had the actual aggregate value: **4.37 chaos**, **+78.23% over 7
days**, **26 chaos traded/hour**, with the last 7 trend samples.

## The fix

### poe.ninja is the primary bulk value (PoE1)

- The category map now covers the poe.ninja PoE1 exchange categories:
  `Astrolabe`, `Runegraft`, `AllflameEmber`, `EnshroudingCrystal`,
  `DeliriumOrb`, `Omen`, `Tattoo`, `Essence`, `Thread`, `Ducat`, `Artifact`,
  `DjinnCoin`, `Oil`, `Fossil`, `Resonator`, `Scarab`, `DivinationCard`,
  `Fragment`, and `Currency`.
- Runic Astrolabe now resolves to `type=Astrolabe`, `id=runic-astrolabe`:
  **4.37 chaos** value (displayed with the chaos coin, not 1 Divine), **26 chaos
  traded/hour · +78.23% 7d**, `poe.ninja` source chip, and the other astrolabes
  as sibling prices.
- The bulk card draws a small **7-day trend sparkline** from poe.ninja's
  `sparkline.data` samples (the final point is the 7-day change), green for a
  gain and red for a loss, next to the average value and 7-day percentage.

### GGG exchange is only an aggregate fallback

- When poe.ninja has no line (or is unreachable), Nyxih still checks GGG's bulk
  exchange, but:
  - it uses the **median** of the book instead of the cheapest/first offer;
  - a one-offer book is flagged **sparse** and shown as **Indicative ≈** with
    "sparse, indicative only";
  - individual offers/listings are no longer sent to or drawn by the popup.
    The popup shows only the aggregate count/median and stock hint.
- The old "Live offers" list and "Exchange listings" section are gone. Bulk
  cards never render listing rows or `Open in trade` listing buttons; the only
  links are the normal **Open in Trade** / **Open in browser** exchange links.
- Divination cards (also bulk-traded) no longer fetch or show live exchange
  listings either; they use the same poe.ninja card category, trend, and
  sibling card prices.
- The success toast for a bulk check no longer says "0 buyable now"; it shows
  the bulk item and value instead.

### Why this matches the game market better

The GGG exchange endpoint is a live order book. For thin bulk items it can be
empty or contain a single placeholder ratio. poe.ninja aggregates completed
exchange activity and publishes a value, volume, and 7-day trend, which is the
same kind of number PoE Overlay shows. Using poe.ninja first and a median-based
GGG fallback avoids letting a single stale 1:1 offer define the price.

## Family lists in both games (0.103.9)

### Do the sibling rows cost extra API calls or time?

**No.** A poe.ninja exchange overview is a whole family (`Astrolabe`,
`Forgemarks`, `SoulCores`, `Runes`, ...). The headline value, volume, 7-day
change, sparkline and every sibling come from that **one** response. There is no
per-sibling request and no extra API call for showing the family list.

- One GET per family per league, reused locally afterwards:
  - **PoE1:** 15 minutes (poe.ninja refreshes PoE1 about every 15 minutes).
  - **PoE2:** 60 minutes (poe.ninja refreshes PoE2 roughly hourly).
- First check of an item in a family: one poe.ninja GET, then the price and the
  family are available. The next item in the same family: zero network calls.
- Measured overview sizes on 2026-12-15 (HTTP-cached at poe.ninja's edge, so cold
  times can be somewhat higher):

| Family | Items | Size | Response |
| --- | ---: | ---: | ---: |
| PoE1 Astrolabe | 10 | 5.1 KB | 97 ms |
| PoE1 Essence | 73 | 34.4 KB | 30 ms |
| PoE2 Forgemarks | 17 | 7.1 KB | 29 ms |
| PoE2 SoulCores | 52 | 22.5 KB | 32 ms |
| PoE2 Runes | 146 | 57.8 KB | 37 ms |
| PoE2 Essences | 82 | 35.6 KB | 31 ms |
| PoE2 Currency | 53 | 21.6 KB | 35 ms |

For PoE2 this replaces the old raw GGG exchange calls (which needed up to three
requests per item and could return a single stale offer). poe.ninja is now the
primary source for both games; GGG's exchange is only the fallback and is still
median-based, sparse-flagged and never shown as raw listings.

The family name is looked up in a local snapshot
(`src/main/trade/bulk-family-index.json`, generated by `npm run data:families`),
so choosing the right overview is not an extra round-trip either. New items
added after the snapshot fall back to name patterns in `ninja.js`.

### Coverage

- **PoE1:** all 19 poe.ninja exchange families — Currency, Fragment, Runegraft,
  AllflameEmber, Tattoo, Omen, DjinnCoin, Ducat, EnshroudingCrystal,
  DivinationCard, Artifact, Oil, DeliriumOrb, Scarab, Astrolabe, Thread, Fossil,
  Resonator, Essence.
- **PoE2:** all 15 exchange families — Currency, Fragments, Abyss, UncutGems,
  LineageSupportGems, Essences, SoulCores, Idols, Runes, Ritual, Expedition,
  Delirium, Breach, Verisium, Forgemarks (Forgemarks & Bloodmarks).
- Stackable bulk items route through the bulk card. Items priced through the
  gem/unique pipeline (for example uncut or lineage support gems) keep that
  path; the family list above is for the bulk-exchange families.

### PoE2 units and display

poe.ninja quotes PoE2 in **divine** (`primary: divine`, with `exalted` and
`chaos` cross-rates in `core.rates`). Nyxih now displays:

- **Exalted** for values below 1 divine (the way PoE2 items are normally quoted):
  Sanguar Resin `2.80 exalted`, Sanguar Thread `0.60 exalted`, Soul Core of
  Tacati `40.74 exalted`.
- **Divine** from 1 divine up: e.g. Omen of Chance `7.5 divine`.
- Volume follows the chosen unit: Sanguar Resin shows `5,125 exalted
  traded/hour`, Soul Core of Tacati `52,219 exalted traded/hour`; at ≥1 divine it
  shows divine/hour.
- Siblings use the same adaptive unit per row (high-value Forgemarks show divine,
  cheaper ones show exalted, each with the correct coin).

### How many siblings are shown

- Families with up to 17 items show **all** the others: a Sanguar Resin or
  Sanguar Thread check lists all 16 other Forgemarks under **Other forgemarks**.
- Larger families show the **16 nearest values** around the checked item, so a
  Soul Core or Rune check compares similar options instead of only the top 16.
  The header says so: **OTHER SOUL CORES · NEAREST 16 OF 52**,
  **OTHER RUNES · NEAREST 16 OF 146**.
- Sibling rows are aggregate values from the same overview — never listings,
  never offers, and with no "buyable now" count.
- Rows and the checked item also carry **item details** (what it is, how to use
  it, known drop info, mechanics) in a hover summary + click-to-expand panel;
  see [BULK-ITEM-INFO.md](BULK-ITEM-INFO.md).

## Files

- `src/main/trade/ninja.js` — complete PoE1 category map,
  `parseNinjaOverview()` (average, volume, 7d change, sparkline, siblings,
  divine rate), cache/TTL unchanged (~15 minutes).
- `src/main/trade/client.js` — `sparkline` on poe.ninja results; removed
  divination-card live offers and raw exchange listings; added
  `aggregateLiveOffers()` (median, count, stock, sparse) for the GGG fallback;
  no raw offers are returned for bulk items.
- `src/renderer/js/views/price.js` — bulk card value label (`Value ≈` /
  `Indicative ≈` / `Buy ≈`), 7-day sparkline (`currencyTrendHtml`), no exchange
  listings/offers, new sibling category labels.
- `src/renderer/js/price-window.js` — bulk success toast instead of
  "N buyable now".
- `src/renderer/styles/windows.css` — `.currency-trend` / `.currency-spark`
  styling; removed `.currency-offers`.
- `test/currency-pricing.test.mjs` — category mapping, Runic Astrolabe poe.ninja
  parsing (4.37 chaos / +78.23% / 7 sparkline points), median/sparse fallback,
  and source contracts against raw listings.
- `test/fixtures/price-result-runic-astrolabe.json` — real captured price-check
  response used by the startup smoke; `src/main/ipc.js` selects it when the
  printed item is Runic Astrolabe.
- `src/main/main.js` — smoke `priceBulkOk` check and `price-bulk-runic` capture.
- `src/main/trade/bulk-family-index.json` — current item-id → family snapshot for
  all PoE1 (19) and PoE2 (15) exchange families; `scripts/build-bulk-family-index.mjs`
  (`npm run data:families`) refreshes it.
- `src/main/trade/ninja.js` — both game bases, per-game TTLs, family lookup,
  PoE2 fallback patterns, PoE2 divine/exalted/chaos conversion, `familyTotal`.
- `src/main/trade/client.js` — passes the item id to `ninjaPrice`, selects up to
  16 nearest siblings (`selectFamilySiblings`), carries `exaltedIcon` and
  `familyTotal`, and tries `exalted → divine → chaos` for a PoE2 GGG fallback.
- `src/renderer/js/views/price.js` — `currencyValueFor` (adaptive chaos/divine or
  exalted/divine), `formatCurrencyValue`, `currencyVolumeFor`, nearest-family
  header, adaptive sibling prices; `price-window.js` toast uses the same helper.
- `test/fixtures/price-result-sanguar-resin.json`,
  `price-result-sanguar-thread.json`, `price-result-soul-core-of-tacati.json` —
  captured PoE2 family responses for the smoke.
- `src/main/main.js` — `priceBulkPoe2Ok` smoke checks for both Forgemark items
  and Soul Core of Tacati, plus captures `price-bulk-sanguar-resin`,
  `price-bulk-sanguar-thread`, `price-bulk-soul-core`.

## Verified

- Controlled PoE1 `priceCheck` for Runic Astrolabe in Covens (`2026-12-15`):
  `source: poe.ninja`, `currency.id: runic-astrolabe`, `currency.lowest: 4.37`,
  `currency.change: 78.23`, `currency.volume: 26`, 7 sparkline samples,
  `listings: []`, no `offers`; no GGG exchange request was needed.
- Startup smoke renders the Runic Astrolabe fixture and asserts: title,
  4.37 chaos coin, poe.ninja source, volume, +78.23% 7d, green sparkline,
  sibling astrolabes, `Value ≈`, zero listing cards, no Exchange listings, no
  Live offers, and no "0 buyable now" toast. Screenshot:
  `Documentation/media/price-bulk-runic.png`.
- PoE2 family checks (controlled, `Conquerors of Wraeclast`, 2026-12-15 fixture
  values; live 2026-12-17 values were ≈4.39 exalted for Resin and ≈0.97 for
  Thread, same family/16 siblings):
  - Sanguar Resin → Forgemarks, `2.80 exalted` (+272.3% 7d, 5,125 exalted/hr),
    family 17, all 16 siblings shown (Sanguar Thread last at 0.60 ex).
  - Sanguar Thread → Forgemarks, `0.60 exalted` (+44.13% 7d, 777 exalted/hr).
  - Soul Core of Tacati → SoulCores, `40.74 exalted` (+523.4% 7d, 52,219
    exalted/hr), family 52, nearest 16 of 52.
  - No GGG exchange request was needed for any of these.
- Startup smoke asserts the same cards (Exalted coin, source, volume, change,
  green sparkline, family header/sibling count, `Value ≈`, zero listing cards or
  offers, no "buyable now" toast) and captures:
  `Documentation/media/price-bulk-sanguar-resin.png`,
  `Documentation/media/price-bulk-sanguar-thread.png`,
  `Documentation/media/price-bulk-soul-core.png`.
- Test/audit counts are recorded in the release entry
  (`Development/CHANGELOG.md`).

## Notes and limits

- Those numbers are a 2026-12-15 snapshot; values move. poe.ninja updates PoE1
  roughly every 15 minutes and PoE2 roughly hourly; the app reuses an overview
  for 15 minutes (PoE1) or 60 minutes (PoE2). Runic Astrolabe was 4.37 chaos at
  the 0.103.8 fix and 4.75 chaos at the 0.103.9 re-check; the 0.103.8 fixture
  and screenshot above intentionally keep the original 4.37 capture.
- The league must be the poe.ninja league id. PoE1's current league is `Covens`
  (saved per game); PoE2's is `Conquerors of Wraeclast`. The app keeps a separate
  league for each game.
- PoE2 now uses poe.ninja families as the primary bulk source, with GGG exchange
  only as the median/indicative fallback. Runic Astrolabe remains PoE1 only.
- Gem-class items (uncut gems, lineage support gems) still use the gem price
  path; the family cards are for the bulk-exchange (Stackable Currency /
  fragment / rune / soul-core / omen / etc.) families.
- A GGG fallback with no poe.ninja coverage can still be thin; it is labelled
  sparse/indicative rather than presented as a firm market price.
