# Unique modifier knowledge

## Heart of the Well

- Source: https://poe2db.tw/us/Heart_of_the_Well.
- Script: `node scripts/fetch-poe2db-unique-mods.mjs Heart_of_the_Well`.
- Local file: `data/poe2/unique-mod-pools/Heart_of_the_Well.json`.
- Possible modifiers: **73** (PoE2DB tab count checked against parsed rows).
- Pool family: **desecrated** — all four modifiers on Heart of the Well are
  custom Desecrated modifiers, so the knowledge rows map only to official
  **Desecrated** trade stat IDs (the earlier explicit-family duplicates were
  removed from this pool).
- Exact trade stat mapping: **73/73** official Desecrated IDs.
  - 63 matched directly after the live official dictionary was refreshed.
  - 10 matched through explicit stored normalization variants:
    - strip printed leading `+` for Surpassing Pierce, Thorns crit chance,
      maximum cold/fire/lightning/all-elemental resistances and minion
      all-resistance;
    - canonicalize fixed `Gain 1 Rage on Melee Hit` to `Gain # Rage on Melee Hit`;
    - `Regenerate … Life Flask … past 10 seconds` → official normalized
      `past # seconds` (official normalized template also marks the fixed window
      as a placeholder);
    - unconditionally printed reduced Slow Potency → official Desecrated
      template with the `if you've used a Charm Recently` condition;
    - Jewel-only official text `Recover #% of maximum Mana on Kill (Jewel)`.

### Why two templates looked missing

The local GGG trade-stat cache was **9 hours old and missing 6 newly published
IDs** (9,462 vs 9,468 live): including
`desecrated.stat_3161573445` (Life Flask regeneration) and new Slowing Potency
rows. The coverage audit was using the cached dictionary without enforcing
freshness. The release-gate audit now **always fetches the live official
dictionary** unless the operator explicitly passes `--offline`; the dictionary
was refreshed from live GGG, and the PoE2 matrix DB rebuilt to
9,468 official / 9,468 local IDs with 0 missing / 0 stale.

The regression test verifies 73 rows, 73/73 Desecrated mappings, the 10 stored
normalization variants, and key ranges/IDs for Attack Speed, Chaos, max-cold,
Rage, Life Flask regen and Slow Potency.

Runtime `intelligence.uniquePool.rolls` also compares each parsed modifier's
actual printed value with the stored pool range: `{ actual, min, max, quality,
isMax }`. Heart regression checks 7 [5–8] = 0.667, 7 [7–13] = 0, 10 [4–10] = 1
isMax and fixed Rage 1 with null range.

## Batch index ingest

`node scripts/fetch-poe2db-unique-mods.mjs --all` walks the PoE2DB unique index
and stores every unique page that exposes a possible-modifier pool. Fixed
uniques without a random pool table are reported as skipped, not invented.

Latest batch snapshot (after correcting one-cell tables, `<br>` line parts,
PoE2DB taxonomy badge removal, negative-range normalization, explicit
numeric-placeholder variants, and combined-template fallback for presentational
line breaks):

- 509 unique pages processed
- 14 pages with a random modifier pool stored
- 495 fixed/no-pool pages skipped
- 381 possible modifiers captured
- **366 of 381** templates currently have exact official stat-ID mappings
- **14** remain unmapped + one empty Undying Hate row with no printed text (page row
  with no mod description) and stays explicit/invalid for mapping, not guessed.

The 14 stored pools include Heart of the Well (73/73), Loreweave (87/97),
Grip of Kulemak (91/92), Against the Darkness (23/25), Undying Hate (18/19),
The Unborn Lich (11/11), The Watcher in the Dark (11/11), Morior Invictus
(10/10), Rite of Passage (9/10), Sunsplinter (9/9), Glimpse of Chaos (8/8),
Flesh Crucible (6/6), Cursecarver (5/5) and Headhunter (5/5).

The 14 unmapped templates are now the next explicit trade-mapping correction
queue; no fuzzy matching or silent guesses are used for them.
