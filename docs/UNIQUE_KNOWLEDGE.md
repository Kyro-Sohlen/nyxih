# Unique modifier knowledge

## Heart of the Well

- Source: https://poe2db.tw/us/Heart_of_the_Well (fetched 2026-12-22/23).
- Script: `node scripts/fetch-poe2db-unique-mods.mjs Heart_of_the_Well`.
- Local file: `data/poe2/unique-mod-pools/Heart_of_the_Well.json`.
- Possible modifiers: **73** (PoE2DB tab count checked against parsed rows).
- Each row stores slot (Prefix/Suffix), printed template, normalized template,
  roll ranges, all exact official trade stat IDs, and `mappingVariant` when a
  documented normalization was required.
- Exact trade stat mapping: **71/73**.
  - 63 matched directly.
  - 8 matched through explicit, stored normalization variants:
    - strip printed leading `+` for Surpassing Pierce / Thorns crit chance /
      max cold/fire/lightning/all-elemental resistance / minion all-resistance;
    - canonicalize fixed `Gain 1 Rage on Melee Hit` to official `Gain # Rage…`.
  - **2 remain unresolved, intentionally with no fuzzy guess:**
    - `Regenerate (1-1.5)% of maximum Life per Second if you've used a Life Flask in the past 10 seconds`
    - `(10-5)% reduced Slowing Potency of Debuffs on You`

The two remaining templates need verified trade-data investigation. The
official dictionary has related but not equivalent stats:

- generic / conditional-on-charm / low-life `Regenerate #% of maximum Life per
  second`, but not this "Life Flask in the past 10 seconds" wording;
- `#% increased Slowing Potency…` and conditional `#% reduced … if you've used
  a Charm Recently`, but not the unconditional reduced template.

Do not map either until the correct official identity is verified.

The regression test verifies 73 rows, the 71/2 mapping split, Attack Speed 5–8
→ explicit + desecrated IDs, Extra Chaos 7–13, max-cold variant mapping and
fixed Rage mapping.
