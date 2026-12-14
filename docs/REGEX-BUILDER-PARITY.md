# Regex Builder online-tool parity check (2026-12-14)

The PoE1/PoE2 Regex Builder was re-audited against public builders after hide
filters were found missing. This page records what the online tools expose and
what Nyxih ships.

## Tools checked

- [PoE Price Check — PoE1 Regex Builder](https://poepricecheck.eu/tools/poe-map-regex/) (Maps, Vendor, Heist, Logbooks; source of the generated modifier lists)
- [PoE Price Check — PoE2 Regex Builder](https://poepricecheck.eu/tools/poe2-regex/) (Waystones, Tablets, Vendor)
- [Exiles Base](https://exilesbase.com/) — extra PoE1/PoE2 categories (flasks, scarabs, tattoos, runegrafts, chaos recipe, items/jewels, price-threshold searches)
- [poe2source Regex Builder](https://poe2source.com/tools/regex) — item/jewel/waystone/tablet modifier builder with Want/Avoid
- [PoE Wiki — List of modifiers for maps](https://www.poewiki.net/wiki/List_of_modifiers_for_maps_(low_tier)), [Expedition Logbook](https://www.poewiki.net/wiki/Expedition_Logbook), [List of logbook mods](https://www.poewiki.net/wiki/List_of_logbook_mods), [Nightmare Map](https://www.poewiki.net/wiki/Nightmare_Map), [Heist Contract](https://www.poewiki.net/wiki/Contract)
- [PoE2 Wiki — List of maps](https://www.poe2wiki.net/wiki/List_of_maps) (used for the map timer, not the regex builder)

The generated modifier data in `src/renderer/js/regex-affixes-poe1.js` (map:
192 lines including 30 T17-only; logbook: 18 area bonuses/bosses + 60 explicit;
heist: 97) and `regex-affixes-poe2.js` (waystone: 82; tablet: 109) is a snapshot
of the PoE Price Check lists, checked 2026-12-14. Fragments are the shortest
unique regex pieces from that tool. The older 31-relic token list remains from
the same GGG-derived data as before.

## Feature matrix

| Feature | Online tool | Nyxih 0.98.5 |
| --- | --- | --- |
| PoE1 map modifiers | 192 Want/Avoid, incl. 30 T17 | same generated list, per-row Want/Avoid, T17 badge |
| Hide T17-only / T17 filter | checkbox | same; Nightmare/T17 preset sets `Nightmare Map` base and unchecks `Map (Tier` |
| Map quick-avoid presets | No regen, No leech, Curses, Max res, Thorns, Block, Flasks | same fragments |
| Map thresholds | Tier, Item Quantity, Rarity, Pack size, More Maps, More Currency, More Scarabs, Converts to Scarab/Unique/Conqueror/Shaper/Elder Map | same, plus Quality; legacy Item Quantity stays covered by the combined Atlas Drops field |
| Map states | (via mods) | Corrupted, Uncorrupted, Unidentified, Blighted, Blight-ravaged, Nightmare/T17 |
| Logbook factions | 4 Want/Avoid | 4 toggle buttons |
| Logbook area bonuses & bosses | 18 Want/Avoid | all 18 in the modifier list |
| Logbook explicit mods | 60 Want/Avoid | all 60 |
| Logbook thresholds | Area level, Quantity, Rarity, Pack size | same, plus numeric implicit roll minimums (Explosive Radius, Explosives, Artifacts, Remnants, Markers, Placement Range, Suffix chance) |
| Heist thresholds | Area level, Quantity, Rarity, Alert Level Reduction, Time Before Lockdown, Precious/Priceless, 9 job levels | same; job levels, target flags |
| Heist mods | 97 Want/Avoid | all 97 |
| Vendor stats | PoE1 19 stats + 4 adds; PoE2 21 stats | same; Any/All matching |
| Vendor sockets | linked group 2–6 + R/G/B counts, all colour orders | same socket regex logic |
| PoE2 waystones | 82 Want/Avoid; Tier, Rarity, Pack, Monster Rarity, Drop Chance | all 82; same thresholds + Monster Effectiveness; Corrupted, Uncorrupted, Delirious, Unidentified states |
| PoE2 tablets | 109 Want/Avoid | all 109; tablet types, uses remaining |
| PoE2 relics | supported by other tools | 31 relic modifier tokens, per-row Want/Avoid |
| Extra categories | Exiles Base: flasks, scarabs, tattoos, runegrafts, chaos recipe, generic items/jewels, price thresholds | Not in this build (see below) |

## Still not included

- Exiles Base's niche PoE1 categories (flask rolls, scarab/tattoo/runegraft name
  and price searches, chaos-recipe helper) and PoE2 generic item/jewel mod
  pools. Those need their own modifier/price datasets; the current builder
  covers the map/waystone/logbook/heist/tablet/relic/vendor toolset.
- Share links and live-price filters (the online tools' trade/exchange data).
  Nyxih saves regexes locally (`Save regex`) instead.
- English-client text only, as with the online tools.

## Caveats / things to verify in game

- Generated lists come from a third-party snapshot; 3.30 hotfixes can change
  wording. The T17-only flag, map base (`Nightmare Map`), and heist
  target/alert patterns were cross-checked against wiki pages where possible
  ([Nightmare Map](https://www.poewiki.net/wiki/Nightmare_Map), [Contract](https://www.poewiki.net/wiki/Contract)).
- "Converts to ..." threshold patterns follow the online tool (`scarab: N%`,
  `unique map: N%`, etc.); the exact printed wording is rare, so test with Extra
  text if a conversion line does not highlight.
- Vendor socket/colour searches were built from the online tool's documented
  logic (every colour order within one linked group); test the first string in
  game before relying on a 6-link/colour combination.
