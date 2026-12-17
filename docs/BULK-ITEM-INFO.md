# Bulk item details: hover summary + click-to-expand wiki info

> **1.0.0c update (0.108.6):** the PoE 2 Wiki moved the Reforging currency
> pages to **Sanguar Resin**, **Sanguar Thread** and **Sanguar Oil** and now
> says they are available in “Acts 1-3”. Smoke/audit fixtures use the new
> pages and names; old Crimson Copper/Leather/Silver pages are gone.

The bulk price card already lists the other items in the same family. Each of
those rows — and the checked item itself — can now tell you what the item is,
how it is used, and where it is known to drop.

## Where the information comes from

The price feeds (poe.ninja and GGG's trade exchange) only provide names, icons,
values, volume and trend. They do **not** include item descriptions or drop
locations. That information is read on demand from the community wikis:

- **PoE1:** [PoE Wiki](https://www.poewiki.net/) (`www.poewiki.net`)
- **PoE2:** [PoE 2 Wiki](https://www.poe2wiki.net/) (`www.poe2wiki.net`)

Both are MediaWiki sites. Nyxih reads the page's `Item` template fields
(`description`, `help_text`, `drop_text`, `drop_level`, `is_drop_restricted`,
`augment_stat_text`, `acquisition_tags`) plus the `Mechanics` section, cleans the
wiki markup, and shows it with a **source link** to that exact page and a
"community-maintained; drop info may be incomplete" note.

The wiki text is fetched over the network on demand and cached in the user's
Nyxih data folder for 7 days (missing pages 1 day). **No wiki text is bundled
with the app.** Wiki content is CC BY-NC-SA 3.0 and remains attributed and
linked.

## How it looks and behaves

- **Hover:** once details have loaded, hovering a family row (or the main
  "Item details" toggle) shows a native tooltip with the effect/description and
  the known drop source.
- **Click a family row:** it expands like a price-check listing row, showing:
  - **What it is** — the wiki's short classification (e.g. "Sanguar Resin is a
    currency item that replaces a suffix modifier with an Upgrading
    Forgemark.")
  - **Effect** — the in-game description (e.g. "Apply an Upgrading Forgemark to
    a modifier of your choice on a Weapon or Quiver…"). For soul cores this is
    the socketed effect text.
  - **How to use** — the item help text.
  - **Where to find it** — the known drop/acquisition text, drop level,
    drop-restricted flag and acquisition tags when present.
  - **Mechanics** — the wiki's mechanics section when it adds something beyond
    the effect/help text.
  - **Source** — opens the exact wiki page in the browser.
- **Main item:** the checked item has an **Item details** toggle under its
  header, using the same panel (e.g. Runic Astrolabe → what it does + bosses in
  the Atlas after an Originator Voidstone).
- If the wiki has no page for an item, the panel says so and offers a wiki
  search link. If the wiki is unreachable, it shows an unavailable note and the
  price card still works normally.

Examples from the current pages:

- **Runic Astrolabe:** adds an Empowered Shaped Region with an Expedition
  Encounter; drops from Atlas bosses after socketing an Originator Voidstone.
- **Sanguar Resin / Sanguar Thread:** Upgrading Forgemarks for weapons/quivers
  or armour/belts; obtained from Conquerors of Wraeclast encounters; drop level
  9; mechanics notes they only appear in Acts 1–2 and cannot be used above item
  level 35.
- **Soul Core of Tacati:** Martial Weapon: 25% increased Magnitude of Poison;
  Armour: +13% to Chaos Resistance; place into an Augment Socket; can appear as
  a reward in Trial of Chaos; drop level 35.
- **Omen of Fortune:** consumed by an Orb of Chance to force a unique result;
  can appear as a Ritual reward; drop level 80.

## Cost and latency

- **No extra poe.ninja or GGG calls.** Details use a separate wiki request.
- One **batched** wiki API request per family fills the checked item and all
  visible siblings (≤17 titles; up to 40 per request). E.g. the Forgemarks card
  requests its 17 pages in one call.
- Measured: ~250–500 ms for a 10–17 item family (PoE2 Forgemarks wikitext 28 KB
  in ~405 ms; PoE1 Astrolabe 18 KB in ~460 ms; PoE2 Soul Core batch 1.5 KB in
  ~250 ms).
- Fetched **after** the price card renders, so the price appears immediately;
  details and hover titles fill in when the response arrives.
- Cached for 7 days per item (missing pages 1 day), so revisiting the same
  family, or checking another item in it, makes **no wiki request**.
- A price card never waits on the wiki; if the request fails the card is
  unaffected.

## Files

- `src/main/trade/item-info.js` — wiki hosts, batch MediaWiki fetch, wikitext
  cleaning + `Item` template parsing, `resolveRequestedPages` (normalisation and
  redirects), disk/memory cache, graceful missing/unavailable fallbacks.
- `src/main/ipc.js` — `nyxih:trade:item-info` handler (validation, 40-name cap,
  smoke fixture, cache dir).
- `src/preload/preload.js` — `itemInfo` bridge.
- `src/renderer/js/views/price.js` — expandable family-row markup
  (`data-info-toggle`, `data-info-panel`, `data-wiki-url`) and the main
  "Item details" toggle.
- `src/renderer/js/price-window.js` — family prefetch, info cache, tooltip
  titles, dropdown rendering, escaped text, external wiki-link handler and
  auto-height fitting.
- `src/renderer/styles/windows.css` — row buttons, caret, detail panel,
  info blocks and source link.
- `test/item-info.test.mjs` — markup cleaning, `Item` parsing for a currency,
  soul core and missing page, API redirect/normalisation resolution, and
  source/UI/IPC contracts.
- `test/fixtures/item-info.json` — short captures of the wiki info used by the
  startup smoke (Runic/Timeless Astrolabe, Sanguar Resin/Thread, Soul Core of
  Tacati/Puhuarte).
- `src/main/main.js` — `priceInfoOk` smoke block: opens the main Runic details,
  a Sanguar Thread family row and the main Soul Core details; asserts effect,
  drop text, wiki source and hover title; captures
  `price-bulk-runic-info`, `price-bulk-sanguar-resin-info`,
  `price-bulk-soul-core-info`.

Screenshot: [Sanguar Thread details expanded](../Documentation/media/price-bulk-sanguar-resin-info.png).

## Limits

- Drop information is community-maintained and often content-level ("can drop
  anywhere", "Reward in Trial of Chaos", "Conquerors of Wraeclast encounters"),
  not drop rates or guaranteed locations.
- Some wiki pages are missing, ambiguous, or named differently; those rows show
  a search link instead of details.
- PoE2 wiki pages are newer and can change between patches; details are cached
  for 7 days.
- The first lookup for a family needs internet access; cached families work
  offline.
- The bulk family card is the current scope. Normal price-check listing cards
  already expand on click; Trade Search already has its own item preview.
