# Bulk item pricing (PoE1): poe.ninja values, trend, and no website listings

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
- Test/audit counts are recorded in the release entry
  (`Development/CHANGELOG.md`).

## Notes and limits

- Those numbers are a 2026-12-15 snapshot; poe.ninja updates roughly every 15
  minutes and the app caches each category overview for 15 minutes.
- The league must be the poe.ninja league id. PoE1's current league is `Covens`
  (saved per game); PoE2's is `Conquerors of Wraeclast`. The app keeps a separate
  league for each game.
- PoE2 bulk checks still use GGG exchange offers (now aggregated as median,
  sparse-flagged, and with no raw listing rows). The poe.ninja PoE2 exchange
  categories are not wired in this pass; Runic Astrolabe is PoE1 only.
- A GGG fallback with no poe.ninja coverage can still be thin; it is labelled
  sparse/indicative rather than presented as a firm market price.
