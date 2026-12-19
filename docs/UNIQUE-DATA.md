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
| Rows without own mods but sharing a name with a modded row | 295 |
| Game-data uniques not present in the database | 6 (unreleased/untraded, no trade base) |

PoE 2 uses three tiers, in order:

1. A cached layout from the cache directory.
2. The local unique database (`matrixRecognition.unique`, or the
   best-populated same-name row for newer base variants).
3. For plain/OCR copies only, a live GGG identified-listing fallback.

Advanced clipboard headers are authoritative for implicit/explicit/support
domains and roll bounds, so advanced copies skip the live fallback. The
same-name row is validated against at least one parsed mod template, so a
different unique with the same name is not applied. Runtime-only variable
uniques (Against the Darkness, Flesh Crucible, From Nothing, Heart of the Well,
Megalomaniac, Pale Sovereign's Demand, Prism of Belief) never use a fixed
layout.

### Remaining PoE 2 gaps

These 29 names have no local modifier rows:

Against the Darkness, Caged Mammoth, Clear Skies, Cruel Hegemony, Demigod's
Virtue, Flesh Crucible, Forgotten By Time, Freedom of Faith, From Nothing,
Heart of the Well, Loreweave, Mastered Domain, Megalomaniac, Pale Sovereign's
Demand, Prism of Belief, Season of the Hunt, Tabula Rasa, The Burden of
Leadership, The Changing Seasons, The Dancing Dervish, The Desperate Alliance,
The Grand Project, The Last Flame, The Master's Reach, The Peacemaker's Draught,
The Remembered Tales, Unforeseen Consequences, Visions of Paradise, Wraeclast
Besieged.

Seven of these are runtime-only variable uniques. Tabula Rasa has no mods.
The remaining 21 are new/special league items absent from the local snapshot.
Advanced copies still work without a lookup; plain/OCR copies of those 21 names
use the fallback below.

## GGG rate-limit behaviour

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
