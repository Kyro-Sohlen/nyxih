# Unique item data and fallback behaviour

Audit date: 2026-12-19. This covers the bundled SQLite unique tables and the
Price Check path for items that are not commonly checked (uniques with special
mods, base variants and names).

## PoE 1

Source: `data/poe1/db/nyxih-poe1.sqlite` (built from the local PoE 1 data).

| Measure | Count |
| --- | --- |
| Unique rows | 1,326 |
| Unique names | 1,319 |
| Unique variants | 2,743 |
| Unique modifier rows | 18,761 |
| Unique signatures | 8,539 |
| Unique rows without modifier rows | 1 (**Tabula Rasa**, which has none) |

Coverage is complete. PoE 1 unique classification uses
`matrixRecognition`/`poeDb.classifyText` from the bundled database. There is no
live GGG unique-layout search on this path. A legacy cached layout is still used
if one exists, but new copies do not require a network call.

## PoE 2

Source: `data/poe2/db/nyxih-poe2.sqlite` (PoB unique data plus local game data),
game data version 1.0.0c.

| Measure | Count |
| --- | --- |
| Unique rows | 830 |
| Unique names | 528 |
| Unique variants | 582 |
| Unique modifier rows | 4,218 |
| Unique signatures | 2,803 |
| Names with local modifier rows | 499 |
| Names without local modifier rows | 29 |
| Names with a bundled seed/manual layout for those gaps | 21 |
| Names with any local layout (SQLite + bundled) | 520 |
| Rows without own mods but sharing a name with a modded row | 295 |
| Game-data uniques not present in the database | 6 (unreleased/untraded, no trade base) |

PoE 2 uses four tiers, in order:

1. A cached layout from the cache directory.
2. A bundled seed/manual layout for the 21 unique names that the SQLite snapshot
   does not cover (`data/poe2/unique-layouts-seed.json` and
   `data/poe2/unique-layouts-manual.json`).
3. The local unique database (`matrixRecognition.unique`, or the
   best-populated same-name row for newer base variants).
4. For plain/OCR copies of a future name that is in none of the above, a live
   GGG identified-listing fallback.

Advanced clipboard headers are authoritative for implicit/explicit/support
domains and roll bounds, so advanced copies skip the live fallback. The
same-name row is validated against at least one parsed mod template, so a
different unique with the same name is not applied. Runtime-only variable
uniques (Against the Darkness, Flesh Crucible, From Nothing, Heart of the Well,
Megalomaniac, Pale Sovereign's Demand, Prism of Belief) never use a fixed
layout.

### Names without SQLite modifier rows

These 29 names have no local modifier rows:

Against the Darkness, Caged Mammoth, Clear Skies, Cruel Hegemony, Demigod's
Virtue, Flesh Crucible, Forgotten By Time, Freedom of Faith, From Nothing,
Heart of the Well, Loreweave, Mastered Domain, Megalomaniac, Pale Sovereign's
Demand, Prism of Belief, Season of the Hunt, Tabula Rasa, The Burden of
Leadership, The Changing Seasons, The Dancing Dervish, The Desperate Alliance,
The Grand Project, The Last Flame, The Master's Reach, The Peacemaker's Draught,
The Remembered Tales, Unforeseen Consequences, Visions of Paradise, Wraeclast
Besieged.

Twenty-one of these now have bundled local layouts: 17 from identified GGG
listings and four from public game/wiki data because they have no identified
trade listings (Demigod's Virtue, Forgotten By Time, The Dancing Dervish and
The Remembered Tales). Seven are runtime-only variable uniques. Tabula Rasa has
no mods. All 21 non-variable gaps therefore work locally for plain/OCR copies
too; advanced copies still use their own copied headers.

The seed refresh command is:

```powershell
npm run data:poe2:unique-seed
```

It uses the normal GGG trade limiter and only fetches names that still have no
SQLite mod rows. The manual file is preserved separately so a refresh does not
remove the four public-data entries. The manual entries use public PoE 2 game
data, poe2wiki (CC BY-NC-SA 3.0) and the public trade stat text list.

## GGG rate-limit behaviour

- No unique name in the current bundled database reaches the live unique-layout
  fallback: PoE 1 is local, the 21 missing PoE 2 names have bundled layouts, and
  the seven variable uniques never use a fixed layout. The fallback is now gated
  off for every name the bundled unique list knows; it remains only for a new
  name that appears in trade before the next data/seed refresh.
- A live unique-layout fallback costs one trade search plus one fetch (two GGG
  calls) and is only reached for a PoE 2 **plain/OCR** unique with no local
  mods. PoE 1 never reaches it; advanced PoE 2 copies never reach it.
- A live fallback that finds no identified listing is cached as a **miss for
  six hours**, so repeated checks do not spend the same search+fetch again.
- The application does not bulk-prefetch unique layouts on startup. Prefetching
  hundreds of uniques would consume the shared GGG rate budget.

## How to re-run the audit

```powershell
node scripts/matrix-completeness.mjs
node scripts/audit-poe2-matrix.mjs
node --test test/unique-layout-advanced.test.mjs
node --test test/unique-layout-negative-cache.test.mjs
node --test test/matrix-completeness.test.mjs
```
