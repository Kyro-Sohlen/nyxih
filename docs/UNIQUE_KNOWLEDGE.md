# Unique modifier knowledge

## Heart of the Well

- Source: https://poe2db.tw/us/Heart_of_the_Well (fetched 2026-12-22).
- Script: `node scripts/fetch-poe2db-unique-mods.mjs Heart_of_the_Well`.
- Local file: `data/poe2/unique-mod-pools/Heart_of_the_Well.json`.
- Possible modifiers: **73** (PoE2DB tab count verified against parsed rows).
- Each row stores slot (Prefix/Suffix), printed template, normalized template,
  roll ranges, and all official trade stat IDs found by exact normalized-text
  match in the local trade database.
- Exact trade stat mapping: **63/73**. The remaining 10 are intentionally
  unresolved (no fuzzy guesses):
  - `+(30-50)% Surpassing chance to Pierce a target`
  - `Regenerate (1-1.5)% of maximum Life per Second if you've used a Life Flask in the past 10 seconds`
  - `+1% to all Maximum Elemental Resistances`
  - `+(2-4)% to Thorns Critical Hit Chance`
  - `+1% to Maximum Cold Resistance`
  - `+1% to Maximum Fire Resistance`
  - `+1% to Maximum Lightning Resistance`
  - `Minions have +(3-4)% to all Elemental Resistances`
  - `Gain 1 Rage on Melee Hit`
  - `(10-5)% reduced Slowing Potency of Debuffs on You`

These ten are the next mapping-correction targets: verify whether they need a
different printed template (fixed numbers/ranges/descending range) or a newer
official stat entry; do not fuzzy-match them.

The regression test verifies the 73 rows, the 63/10 mapping split, the
Attack Speed roll range 5–8 and its explicit + desecrated stat IDs, and the
Chaos damage range 7–13.
