# Gem listing tooltips: sockets, tags and skill description

## The report

The in-game trade tooltip for **Rain of Blades** shows:

- two gem sockets,
- keyword tags: **Attack, Buff, Trigger, AoE, Duration**,
- `Level: 20 (Max)`, `Cost: 59 Ward`, `Cooldown Time: 10.00s`,
- `Requires: Level 90`,
- the full skill description: *"Pour your Runic Ward into conjuring blades. For
  the duration of the Buff, these blades fall on enemies Hit by your Projectile
  Attacks."*

Nyxih's listing detail showed only Level / Cost / Cooldown, a bogus
`Item Level: 0`, and `Requires: Level 90`; sockets, tags and the description were
missing.

## What GGG returns

A trade-fetch gem item carries these fields (verified with a live Rain of Blades
fetch, temporary rate budget):

- `gemSockets: ["W", "W"]` (and `sockets` with two `type: "gem"` entries),
- a value-less first property whose **name** is the raw tag markup:
  `"[Attack], [Buff], [Trigger], [AoESkill|AoE], [DurationSkill|Duration]"`,
- `secDescrText`: the skill description with trade markup
  (`[Ward|Runic Ward]`, `[Buff]`, `[Hit]`, `[Projectile]`, `[Attack|Attacks]`),
- `descrText`: "Skills can be managed in the Skills Panel.",
- `ilvl: 0` (gems have no item level).

## Why it was missing

1. `buildPreview` treated the tag property as a value-less item-class property,
   so tags were discarded (and the raw tag string became `itemClass`).
2. `gemSockets`, `secDescrText` and `descrText` were never mapped into the
   listing preview.
3. Both the Trade Search card and the Price Check GGG detail rendered no socket
   or tag row and no description; they also rendered `Item Level: 0`.
4. Price Check only switched a listing to the GGG detail when `displayMods` was
   non-empty. Gems have **no mods**, so an expanded gem listing fell back to the
   compact "No mod lines returned" view instead of the GGG card.

## The fix

- `search-service.js` `buildPreview`:
  - extracts tag-only properties (`[Attack], [Buff], …`) into `preview.tags`
    (aliases resolved, e.g. `[AoESkill|AoE]` → `AoE`);
  - sets `preview.gem`, `preview.gemSockets` (falling back to `sockets` for
    PoE1), `preview.description` (`secDescrText`) and `preview.helpText`
    (`descrText`);
  - keeps item class as `Gem` instead of the raw tags.
  - `mapFetchedListings` carries `gem`, `gemLevel` and `gemLevelMax` on the
    listing.
- `search.js` Trade Search card:
  - renders gem socket circles (`.ggg-gem-sockets`),
  - renders keyword tags (`.ggg-tags` / `.ggg-tag`),
  - renders the skill description (`.ggg-description`),
  - hides `Item Level` for gems with no item level (and hides the meta block if
    nothing remains).
- `price.js` `gggListingDetailHtml`:
  - same socket/tag/description rows and the same Item Level rule;
  - expanded detail now also opens for preview-only listings (properties/tags/
    description) even when `displayMods` is empty, which fixes gem details in
    Price Check.
- `search-ggg.css`: GGG-style socket circles, underlined uppercase tags and the
  centered description; shared by Trade Search and Price Check.
- PoE1 gems use the same generic mapping (`sockets` fallback, tags, `descrText`).

## Verified

- Live Rain of Blades fetch produced preview tags `Attack, Buff, Trigger, AoE,
  Duration`, two gem sockets, the expected cleaned description and
  `helpText`.
- `test/gem-detail.test.mjs` (4): fetch mapping, PoE1 socket/tag/description
  fallback, expanded Price Check detail (sockets, tags, Level/Cost/Cooldown,
  Requires, description, no `Item Level: 0`), and Trade Search source/CSS
  fields.
- Startup smoke renders a gem listing in Trade Search and asserts sockets, tags,
  description, stats, `Requires: Level 90` and the absence of `Item Level:`;
  capture `Documentation/media/search-gem-card.png`.
- **Game-profile clarification (0.106.1):** the 0.106.0 gem capture was rendered
  by the smoke harness inside a **PoE1-mode** Trade Search window (header `PATH
  OF EXILE`, league `Covens`), so it proved the layout but not that a live PoE2
  search/autocomplete could find the gem. The 0.106.1 capture is rendered after
  Trade Search follows the profile to **Path of Exile 2** (header `PATH OF
  EXILE 2`, league `Conquerors of Wraeclast`), and startup smoke additionally
  verifies that typing `rain of blades` finds the gem in PoE2 autocomplete.
  The listing in that capture is still a deterministic smoke fixture; the live
  PoE2 search (`type: "Rain of Blades"`) was probed separately (973 listings)
  and then run end-to-end in the installed 0.106.1 build: typing `rain of
  blades` under the **Path of Exile 2 / Conquerors of Wraeclast** header found
  the gem and the live search returned **972** listings with real gem cards
  (two sockets, ATTACK/BUFF/TRIGGER/AOE/DURATION, Level 20 (Max), Cost 59 Ward,
  Cooldown Time 10.00s, Requires Level 90, description) — see
  [search-rain-of-blades.png](../Documentation/media/search-rain-of-blades.png).
  See [TRADE-SEARCH-GAME-PROFILE.md](TRADE-SEARCH-GAME-PROFILE.md).
- Full suite and overlay audit counts are recorded in the release notes.
