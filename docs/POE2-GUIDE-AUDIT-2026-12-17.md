# PoE 2 1.0 guide audit — 2026-12-17

Triggered by a user report from **Vastiri Outskirts, Act 2**: the guide's first
optional step said *“Run the league mechanic → Uncut spirit gem (level 5)”*.
The user was right that this reward is wrong for Path of Exile 2 1.0
(Conquerors of Wraeclast). The audit found the same class of error throughout
Acts 1–4.

## What was wrong

Acts 1–4 inherited their area tips from **PoE Overlay II 1.76.0** campaign data.
Twenty-four of those rows were **0.5 Runes of Aldur league-mechanic rewards**,
still labelled generically as “Run the league mechanic” (and one “Finish the
league mechanic encounter” in Ngakanu):

- 23 × “Run the league mechanic” (Acts 1–4).
- 1 × “Finish the league mechanic encounter” → Greater Jeweller’s Orb (Ngakanu).
- Examples: Vastiri Outskirts → Uncut Spirit Gem (Level 5), The Grim Tangle →
  Uncut Skill Gem (Level 3), The Manor Ramparts → Uncut Skill Gem (Level 5),
  Matlan Waterways → Uncut Spirit Gem (Level 10), Temple of Kopec → Uncut
  Spirit Gem (Level 11), Kedge Bay → Support Gem (Level 4), Ngakanu → Greater
  Jeweller’s Orb.

Those values match the **0.5 Runes of Aldur** campaign list (Maxroll’s 0.5
cheat sheet and ExileData’s “Expedition remnant” rows), not 1.0. In 1.0 the
campaign league mechanic is **Conquerors of Wraeclast**: guarded supply caches
in campaign areas, recruits from bosses/rares, and optional battle missions
run by Varric. The old guaranteed gem/currency rewards do not apply.

### Vastiri Outskirts specifically

| Claim | Verdict for 1.0 (1.0.0c) |
| --- | --- |
| “Run the league mechanic → Uncut spirit gem (level 5)” | **Wrong.** This was the 0.5 Runes of Aldur expedition-remnant reward. 1.0 has Conquerors supply caches here, with no Spirit Gem reward. |
| Defeat Rathbreaker → Uncut skill gem (level 5) | Reward is real but **comes from Zarka** on turn-in, together with 200 gold — not from Rathbreaker’s corpse. |
| Raided Camp → Uncut support gem (level 2) | **Correct** (standalone optional chest). |
| Act 2 Spirit Gems | Golden Tomb in The Lost City (first open) and Rattlecage in the first Trial of the Sekhemas (first kill since 1.0). Neither is in Vastiri Outskirts. |

Sources checked: Onlyfarms 1.0 Act 2 walkthrough (2026-12-15), Mobalytics 1.0
Act 2 guide, Game8 Raided Camp, official 1.0.0 notes (Rattlecage spirit gem),
poe2wiki Gemrot Skull / Sandswept Marsh, ExileData area/quest pages.
Mobalytics’ “League Mechanic Rewards” page still lists an Exalted Orb for
Vastiri Outskirts (and older Spirit Gem rows in some caches); it was written
around the 0.5.5 event league and says Act 5/6 locations are pending, so it was
not used as a 1.0 campaign source.

## What changed

### 1. Removed every stale league-mechanic step

All 24 rows are gone. The areas keep their real 1.0 quests, bosses and optional
encounters. Conquerors gets accurate, minimal guidance instead:

- **Clearfell** — “Free Varric and start A Call to Arms”.
- **Mausoleum of the Praetor** — Forged in Blood: extra enemy, rare weapon from
  Varric’s cache.
- **Vastiri Outskirts** — guarded Conquerors supply caches (no gem reward).
- **Ziggurat Encampment** — Act 3 mission areas and levels.
- **Kingsmarch** — Act 4 mission areas (level 47).

### 2. Reward attribution corrected (1.0 quest turn-ins)

- **Vastiri Outskirts:** Rathbreaker carries no reward text; Zarka pays
  **Uncut skill gem (level 5) · 200 gold**.
- **The Halani Gates:** Jamanra/stairs no longer claim the gem; the Zarka/Asala
  turn-in gets **Uncut skill gem (level 7)** (The Trail of Corruption).
- **Buried Shrines, The Bone Pits, The Titan Grotto:** boss steps no longer
  claim Zarka’s support gem; each Zarka turn-in gets **Uncut support gem
  (level 2) · 400 gold**.
- **Keth:** Kabala now shows **2 Weapon Set points · Uncut skill gem
  (level 6–7)** (her book drop).
- **Trial of the Sekhemas:** Rattlecage notes the first-kill **Uncut spirit
  gem**.
- **Deshar:** Final Letter is turned in to Shambrin for the 2 Weapon Set points.

### 3. Other 1.0 errors found and fixed

- **Act 1:** Clearfell lost duplicate Mud Burrow and Campsite reward rows;
  Areagne’s first-defeat support gem moved to The Grelwood (it was hidden under
  a Freythorn “league mechanic” row); the post-Geonor Hooded One turn-in notes
  The Mad Wolf of Ogham’s support gem; the duplicate Lost City “Look for Golden
  Tomb” row was removed.
- **Act 2:** Bell Chest (Traitor’s Passage), Shrine of Bones (Mastodon Badlands)
  and Guarded Sarcophagus (Buried Shrines) added as optional 1.0 rewards.
- **Act 3:** Rootdredge’s Level 9 Uncut Skill Gem was already right; Mektul’s
  turn-in now shows Oswald’s full 1.0 payment (1,000 gold, Artificer’s Orb,
  Level 10 Uncut Skill Gem, Forgemaster’s Bench). The duplicate Azak Bog reward
  on the Waterways pointer is gone.
- **Act 4:** Isle of Kin was the worst old row: Blind Beast now gives **Blank
  Greater Rune** only (no Sulphite Potion or Level 12 skill gem); Mimbok at the
  Beast Pen gives **Uncut support gem (level 4) + Uncut skill gem (level 12)**.
  Added Harano (Uncut Spirit Gem, level 13), Navali’s Rest (Greater Mind Rune),
  Shrouded Falls chest (Uncut Spirit Gem, level 12), Egg Cave and Clawcrunch
  (Uncut Support Gem, level 4). Ngakanu’s old “league mechanic → Greater
  Jeweller’s Orb” was removed.

`dataVersion` is now **1.0-guide-nyxih-7**. `test/poe2-campaign.test.mjs` locks
the removed rows, Vastiri/Zarka attribution and the corrected rewards;
`test/guide-tips.test.mjs` reflects the Isle of Kin correction.

## Remaining limits

- The guide is informational; Conquerors battles, supply-cache counts and some
  optional rare drops are random or route-dependent.
- Gem levels from PoE Overlay II were kept only where a 1.0 source confirms
  them (e.g. Rootdredge 9, Kabala 6–7, Diamora/Solitary Confinement 12).
- The audit covers Acts 1–4; Acts 5–6 already came from the 2026-12-14 1.0
  research in `docs/POE2-ACT4-5-RESEARCH.md`.

## Sources

- Onlyfarms 1.0 walkthroughs: [Act 1](https://onlyfarms.gg/guides/path-of-exile-2-act-1-walkthrough/),
  [Act 2](https://onlyfarms.gg/guides/path-of-exile-2-act-2-walkthrough/),
  [Act 3](https://onlyfarms.gg/guides/path-of-exile-2-act-3-walkthrough/),
  [Act 4](https://onlyfarms.gg/guides/path-of-exile-2-act-4-walkthrough/)
  (published 2026-12-15/16, checked against 1.0.0/1.0.0b notes).
- [Mobalytics Act 2 guide](https://mobalytics.gg/poe-2/guides/guythatdies-how-to-complete-act-2).
- [Game8 Raided Camp](https://game8.co/games/Path-of-Exile-2/archives/641437).
- [poe2wiki Gemrot Skull](https://www.poe2wiki.net/wiki/Gemrot_Skull) and
  [Sandswept Marsh](https://www.poe2wiki.net/wiki/Sandswept_Marsh).
- [ExileData Vastiri Outskirts](https://exiledata.com/campaign/area/vastiri-outskirts)
  and the 0.5 Runes of Aldur reward table in [Maxroll’s archived cheat sheet](https://maxroll.gg/poe2/resources/campaign-league-mechanic-rewards-cheat-sheet)
  (used only to identify where the stale values came from).
- Official 1.0.0, 1.0.0b and 1.0.0c patch notes.
