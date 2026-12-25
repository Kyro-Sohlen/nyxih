# PoE 1 guide research — 2026-12-25

> Research snapshot for the 1.0.1241 guide batch. Applied changes are in Development/CHANGELOG.md under Release 1.0.1241.

# PoE1 campaign research — current sources (2026-12-25)

**Scope.** Read-only research for Nyxih. I read `data/poe1-campaign.json` (dataVersion `3.27-campaign.7`, updated 2026-12-08), `data/poe1-act-steps.json`, `data/poe1-area-guide.json`, `src/renderer/js/guide-tips.js` (PoE1 groups and act quick tips), and the PoE1 after-campaign checklist in `src/renderer/js/views/feed.js` (lines 186–195) before searching. No source/data files were edited.

**Baseline.** 3.30.0 released 2026-11-13; latest confirmed is **3.30.0f** (2026-12-11) plus its hotfix (2026-12-12); no 3.30.0g or 3.31 was found on 2026-12-25. Key recent milestones used below: 3.27.0 (2025-10-31), 3.29.0 (2026-07-24), 3.30.0 (2026-11-13).

**Confidence labels.** **High** = official patch notes and/or a current poewiki page (revision date supplied where checked). **Medium** = a single community-maintained wiki guide entry not repeated on the area page. No in-game testing was done.

## Highest-value additions and corrections

1. **Global tip (3.29 gem-socket rework) — add under "Weapons, flasks & links".**  
   Proposed: "Since 3.29 any gem fits any socket regardless of colour; matching the socket's colour only adds +10% gem quality. Sockets roll white by default, Chromatic Orbs now force just one socket non-white and are no longer sold by town vendors — don't spend Chromatics on gear you'll replace."  
   Evidence: [Version 3.29.0 — Gem Socket Changes](https://www.poewiki.net/wiki/Version_3.29.0) (official notes mirrored; section "Gem Socket Changes"); [Timesaver 3.29 socket guide](https://timesaver.gg/blog/poe-3-29-socket-colours-chromatic-orbs-rgb-recipe) (updated 2026-09-09).  
   Confidence: **High**. The existing 1-Scouring "set all sockets White" bench option is real again in 3.30, so it is not wrong — but "fix off-colour links" is stale framing. The RGB-linked vendor recipe still exists (current wiki, Sockets section, priority 2 after 6-link), it is just much rarer now.

2. **Global tip (3.27 free Identify; scrolls) — replace the "keep a stack of Scrolls of Wisdom" framing in "Crafting, vendors & loot".**  
   Proposed: "Since 3.27 the town caster/jewellery vendor can Identify every item in your inventory free (Ctrl+Alt+LMB); Helena does it in your hideout, and Nessa only gets it after The Cavern of Anger. Scrolls of Wisdom are vastly rarer after Act 1, so don't hoard or buy them."  
   Evidence: [Version 3.27.0](https://www.poewiki.net/wiki/Version_3.27.0) (official notes, "New Content and Features"); [Identify](https://www.poewiki.net/wiki/Identify) (last revised 2026-02-26).  
   Confidence: **High**.

3. **New 3.30 tip group (Covens campaign loop) — absent from the card.**  
   Proposed: "Covens: clear covenite packs around cauldrons to pick a Fate, then invoke it before the area's unique boss — campaign Fates are Tier 1 and empowered bosses can drop boss-specific Viscera. Bring any Viscera back to town to unlock your Wickerman (head, torso, upper limb, lower limb; stats snapshot when an instance opens)."  
   Evidence: [Covens league](https://www.poewiki.net/wiki/Covens_league) (rev. 2026-11-19); [Fate](https://www.poewiki.net/wiki/Fate) (rev. 2026-12-04); [Viscera](https://www.poewiki.net/wiki/Viscera) (rev. 2026-12-21); [3.30.0 notes](https://www.pathofexile.com/forum/view-thread/4013680).  
   Confidence: **High**. Extra detail for tooltip/notes: the third Fate slot is locked during the campaign and opens automatically in maps; two copies of a Fate upgrade/triple the first Fate's reward (hotfix 3 allows three copies, with the first and third tripling).

4. **After-campaign checklist — replace "Pantheon upgrades picked up" with the 3.30 mechanic.**  
   Proposed: "3.30: use a Divine Vessel on a non-unique Map to make it Deified — bosses get +25% damage and attack/cast speed, +100% Toughness, +25% AoE and +50% item rarity — then kill the specific boss that drops a captured soul. Use the filled vessel to upgrade a Pantheon power."  
   Evidence: [Divine Vessel](https://www.poewiki.net/wiki/Divine_Vessel) (rev. 2026-12-01; exact 3.30 modifiers and "specific bosses drop a captured soul"); [3.30.0 notes](https://www.pathofexile.com/forum/view-thread/4013680).  
   Confidence: **High**.

5. **Global tip (3.27 gold respec) — add to "Bandits & passive points".**  
   Proposed: "Since 3.27 act vendors respec passives for gold (the cost rises with allocated points), and the passive tree has a one-click full refund for gold. Ascendancy passives cost more gold; the 20 quest respec points are no longer the only route."  
   Evidence: [Version 3.27.0](https://www.poewiki.net/wiki/Version_3.27.0) ("You are now able to fully refund your Passive Tree with one click for a gold cost"; Atlas refunds via Kirac); [Passive skill](https://www.poewiki.net/wiki/Passive_skill) (gold respec, vendors in every act, ascendancy costs more), accessed 2026-12-25.  
   Confidence: **High**.

6. **CONFLICT / CORRECTION — Act 10 Reliquary step names the wrong quest and item.** Current step: "Find Elixir of Allure (Map to Tsoatha)" (`data/poe1-act-steps.json:2182`, zone line 2179; same wording in `data/poe1-campaign.json:1524`).  
   Proposed: "Reliquary: find The Teardrop for Lilly's Map to Tsoatha. The Elixir of Allure is in The Ossuary (Bone Pits) for Weylam's No Love for Old Ghosts — two respec points."  
   Evidence: [No Love for Old Ghosts](https://www.poewiki.net/wiki/No_Love_for_Old_Ghosts) (rev. 2026-06-23: "search the Ossuary for the Elixir of Allure"); [Map to Tsoatha](https://www.poewiki.net/wiki/Map_to_Tsoatha) (search the Reliquary for The Teardrop; rare-belt reward).  
   Confidence: **High**.

7. **CONFLICT / CORRECTION — Safe Passage is in The Cathedral Rooftop, not The Torched Courts; its reward is a flask choice.** Current step is filed under The Torched Courts (`poe1-act-steps.json:2153–2158`) and says only "Flask reward (Safe Passage)".  
   Proposed: "Act 10 The Cathedral Rooftop: kill Plaguewing and rescue Bannon for Safe Passage, then return to Lani. Reward is a choice of Divine Life, Divine Mana, Silver, Sulphur, Basalt, Stibnite, Quartz, Aquamarine or Corundum Flask."  
   Evidence: [Safe Passage](https://www.poewiki.net/wiki/Safe_Passage) (objective: rescue Bannon in the Cathedral Rooftop; 3.15 reward list); [Plaguewing](https://www.poewiki.net/wiki/Plaguewing) (location: The Cathedral Rooftop). Both accessed 2026-12-25.  
   Confidence: **High**.

8. **CONFLICT / CORRECTION — The Silver Locket is a Broken Bridge quest, not a Crypt reward.** Current Act 7 Crypt reward text: "Flask reward (The Silver Locket - optional)" (`poe1-act-steps.json:1560`).  
   Proposed: "Act 7 The Broken Bridge: find Weylam's Silver Locket in the lockbox buried near the Broken Bridge and return it for a choice of Diamond, Granite, Jade, Sulphur, Quartz, Aquamarine or Corundum Flask."  
   Evidence: [The Silver Locket](https://www.poewiki.net/wiki/The_Silver_Locket) (walkthrough: buried near the Broken Bridge; 3.15 reward list).  
   Confidence: **High**.

9. **Act 10 Ossuary secret — hidden Facetor's Lens with 10 million stored XP.** Proposed: "In the Act 10 Ossuary's Trial of Ascendancy, click the wall switch just before the zig-zag walls to open a hidden room; its 'Hidden Gem' chest contains a Facetor's Lens holding 10 million stored experience (once per character)."  
   Evidence: [Facetor's Lens](https://www.poewiki.net/wiki/Facetor%27s_Lens) ("hidden room inside the Trial of Ascendancy in The Ossuary (Act 10) (once per character)"); [Guide:Campaign landmarks](https://www.poewiki.net/wiki/Guide:Campaign_landmarks) (rev. 2026-12-03).  
   Confidence: **High**.

10. **Act 8 Grand Promenade secret — Twilight's End random unique.** Proposed: "The Grand Promenade's riddle door opens after stepping on the Solaris pressure plate in The Lunaris Temple Level 1 and the Lunaris plate in The Solaris Temple Level 1; the 'Twilight's End' chest inside holds a random unique (a rare in Ruthless)."  
   Evidence: [The Grand Promenade § Landmarks](https://www.poewiki.net/wiki/The_Grand_Promenade) (3.25 secret); [Guide:Campaign landmarks](https://www.poewiki.net/wiki/Guide:Campaign_landmarks).  
   Confidence: **High**.

11. **Act 5 Reliquary secret — the vault keys and Vault Hoard.** Proposed: "In the Act 5 Reliquary, two random chests hold the Key of Strength and Key of Devotion for the vault near the waypoint; open it for treasure piles and the Vault Hoard (rares)."  
   Evidence: [The Reliquary (Act 5)](https://www.poewiki.net/wiki/The_Reliquary_(Act_5)); [Guide:Campaign landmarks](https://www.poewiki.net/wiki/Guide:Campaign_landmarks).  
   Confidence: **High**.

12. **Act 6 Karui Fortress secret — Trial of the Ancestors tattoo pack.** Proposed: "In Act 6 The Karui Fortress, cross the red totem bridge to the small central island and kill the Trial of the Ancestors pack — it drops 1–2 random tattoos on its first kill."  
   Evidence: [The Karui Fortress](https://www.poewiki.net/wiki/The_Karui_Fortress) (3.28.0: Tukohama tribe pack drops tattoos); [Guide:Campaign landmarks](https://www.poewiki.net/wiki/Guide:Campaign_landmarks) (first kill, 1–2 tattoos).  
   Confidence: **High**.

13. **Act 9 Vastiri Desert secret — three offering statues, one rare jewel.** Proposed: "In the Vastiri Desert, the ruined platform north-east of The Descent entrance has three clickable statues — Viridian, Crimson and Sapphire Offering — each gives a rare jewel of the matching type."  
   Evidence: [Guide:Campaign landmarks](https://www.poewiki.net/wiki/Guide:Campaign_landmarks) (rev. 2026-12-03). This entry is not repeated on the area page.  
   Confidence: **Medium–High** (single maintained wiki guide entry).

14. **Act 9 Refinery secret — hidden bunker and Trigger Socketed Spell recipe.** Proposed: "In Act 9 The Refinery, click the sewer grate 'Refinery Tunnels' to enter a hidden mini-Heist bunker containing the 'Trigger a Socketed Spell when you Use a Skill' crafting recipe."  
   Evidence: [The Refinery](https://www.poewiki.net/wiki/The_Refinery) (recipe text and "door icon will not appear until the sewer grate is clicked"); [Guide:Campaign landmarks](https://www.poewiki.net/wiki/Guide:Campaign_landmarks).  
   Confidence: **High**.

15. **Act 1 Upper Prison secret — hidden Chemist's Strongbox (flasks).** Proposed: "In The Upper Prison, the switch on the column in the hallway with the crucified skeleton opens a hidden room with a rare Chemist's Strongbox that drops flasks (the room is empty in Ruthless)."  
   Evidence: [The Upper Prison](https://www.poewiki.net/wiki/The_Upper_Prison) (3.24 secret); [Guide:Campaign landmarks](https://www.poewiki.net/wiki/Guide:Campaign_landmarks).  
   Confidence: **High**.

16. **Crafting tip (3.29 bench + campaign recipes worth taking).** Proposed: "Since 3.29 a Crafting Bench is in every town from Act 2 on. Worth grabbing: The City of Sarn (10–14% MS boots), The Chamber of Innocence (15–19% MS), The Beacon (+26–40 life), The Feeding Trough (+41–55 life), The Belly of the Beast Level 2 (+21–28% single res) and Doedre's Cesspool (+29–35% single res, not jewellery)."  
   Evidence: [Version 3.29.0](https://www.poewiki.net/wiki/Version_3.29.0) ("There is now a Crafting Bench available in every Town from Act 2 onwards"); [Exiled Bench crafting bench guide](https://www.exiledbench.com/blog/poe-crafting-bench-guide) (updated 2026-11-19; recipe locations from poedb; 3.30 recipe moves noted).  
   Confidence: **High** for the bench change; **Medium–High** for the individual recipe locations (third-party, poedb-derived). The existing zone steps' "Crafting bench recipe" labels are now merely recipe unlocks, not the town bench itself.

17. **Act 6 town unlock (3.27) — Faustus / Merchant's Tabs.** Proposed: "At Act 6 Lioneye's Watch, talk to Faustus to unlock Merchant's Tabs and asynchronous trade; once met, he moves to your hideout."  
   Evidence: [Version 3.27.0](https://www.poewiki.net/wiki/Version_3.27.0) ("When you reach Act 6, find Faustus in Lioneye's Watch…"; "Faustus is now in your Hideout once you have met him…").  
   Confidence: **High**.

18. **CORRECTION — Act 9 "The Ruler of Highgate" is a rescue, not just "Kill Garukhan".** Current step title: "Kill Garukhan (The Ruler of Highgate)…" (`poe1-act-steps.json:2052`; `poe1-campaign.json:1437`).  
   Proposed: "Act 9 The Quarry: enter the arena from its west or east side, kill Kira, save Oyun and kill Garukhan; hand the Sekhema Feather to Irasha or Tasuni for the Book of Skill (+1 point)."  
   Evidence: [The Ruler of Highgate](https://www.poewiki.net/wiki/The_Ruler_of_Highgate) (objective "Rescue Oyun"; boss Garukhan, Queen of the Winds; reward given by Irasha or Tasuni).  
   Confidence: **High**.

## Current Nyxih claims that conflict with current sources

- **`poe1-act-steps.json:2182` (The Reliquary)** — "Find Elixir of Allure (Map to Tsoatha)" is wrong on both halves (see #6). The related "No Love for Old Ghosts — 2 respec" reward at the Ossuary is correct, but the Ossuary step never tells the player to find the Elixir there.
- **`poe1-act-steps.json:2153–2158` (The Torched Courts)** — Safe Passage/Plaguewing/Bannon belong to **The Cathedral Rooftop**; "Flask reward" is now a named choice of flasks (see #7).
- **`poe1-act-steps.json:1560` (The Crypt reward)** — the Silver Locket flask reward belongs to **The Broken Bridge** (see #8).
- **`poe1-act-steps.json:561` (Act 2 The Dread Thicket)** — direction "Side exit from The Riverways" is wrong. The Act 2 Dread Thicket is connected to **The Northern Forest**; [The Dread Thicket (Act 2)](https://www.poewiki.net/wiki/The_Dread_Thicket_(Act_2)) (2.0 change and current infobox). This is a second, duplicate Dread Thicket entry in the route data.
- **`poe1-act-steps.json:255` (second Fetid Pool entry)** — direction "Side path off The Coast — follow the shoreline west" is wrong. [The Fetid Pool](https://www.poewiki.net/wiki/The_Fetid_Pool) is connected to **The Mud Flats** (the earlier "The Fetid Pool (optional)" entry says Mud Flats correctly). This is a duplicated zone entry with contradictory directions.
- **`poe1-act-steps.json:2262` (Act 10 Kitava reward)** — "−60% all elemental resistances, −30% chaos resistance (permanent)" is wrong for chaos: the penalty is to **all resistances including chaos**, −30% after Part One and −30% more after Part Two (−60% total). [Resistance § Resistance penalties](https://www.poewiki.net/wiki/Resistance). `guide-tips.js:105` already states this correctly, so the two files disagree.
- **`poe1-act-steps.json:2052` / `poe1-campaign.json:1437`** — "Kill Garukhan" omits the actual objective (rescue Oyun from Kira) and the west/east arena entrance (see #18).
- **Soft conflict (`guide-tips.js:99,113,123`)** — "off-colour links" / "fix off-colour links": since 3.29 colour never gates socketing (see #1). The 3.30 all-white bench craft is still valid, but should be described as undoing colour rolls, not as fixing usability. The "linked red+green+blue = 1 Chromatic" recipe is still valid per the current wiki; do **not** remove it, but it is now rare because sockets default to white.
- **Soft conflict (`guide-tips.js:133`)** — "Town vendors sell Scrolls of Wisdom for gold … keep a stack of each while leveling" is not false, but prioritises the wrong thing after 3.27's free whole-inventory Identify and the large post-Act-1 scroll drop-rate cut (see #2).

## Where older or third-party sources disagree / should not be trusted

- Pre-3.25 bandit rewards (Alira mana regen, Oak physical damage, Kraityn attack speed, Eramir giving 2 points) are still repeated by old guides. Current wiki [Deal with the Bandits](https://www.poewiki.net/wiki/Deal_with_the_Bandits) and Nyxih's 3.25+ values are correct. Also, any Book of Reform can be vendored back for the 20 Orbs of Regret used to make it (the amulet is lost) — a small extra tip if wanted.
- Exile Companion's rewards page (updated December 2026) has an "at a glance" line "Passive respec points | 4 steps" that contradicts its own detailed per-act tables and Nyxih's correct 20 respec points. Don't import that count. Its detailed list otherwise matches Nyxih (except the Act 10 Elixir/Teardrop mix-up also present in Nyxih).
- The [Guide:Campaign landmarks](https://www.poewiki.net/wiki/Guide:Campaign_landmarks) page was last revised 2026-12-03, but its version-history table ends at 3.28.0 and some rows still say "current temporary league mechanic usually drops a 4/5-Link". Ignore those volatile rows; the static secret/reward entries used above are cross-confirmed on area pages where linked.
- Some 3.29 socket coverage claims the RGB vendor recipe was removed. The current [Vendor recipe system § Sockets](https://www.poewiki.net/wiki/Vendor_recipe_system) still lists 6-linked → 20 Fusing (priority 1), linked RGB → 1 Chromatic (priority 2), 6-socket → 7 Jeweller's (priority 3). What changed is availability: sockets are white by default, so naturally RGB-linked items are far rarer.

## Lower-priority verified leads (not counted above)

- 3.29: Scion is playable by default; freeing her from the Upper Sceptre of God is no longer required ([Version 3.29.0](https://www.poewiki.net/wiki/Version_3.29.0), New Content and Features).
- 3.29: the Act 8 Solaris Temple Level 1 waypoint was moved closer to the Level 2 entrance (same source).
- 3.28: Scion has the new Reliquarian ascendancy class; its Notables borrow unique-item powers and change each league ([Version 3.28.0](https://www.poewiki.net/wiki/Version_3.28.0)).
- Labyrinth is repeatable after the first run: every completion gives a Divine Font use (the only source of transfigured gems), and the first completion gives 2 Ascendancy points; the Eternal Labyrinth requires level 68 and an Offering to the Goddess ([The Lord's Labyrinth](https://www.poewiki.net/wiki/The_Lord%27s_Labyrinth), rev. 2026-11-19). Nyxih's lab facts otherwise match [Trial of Ascendancy](https://www.poewiki.net/wiki/Trial_of_Ascendancy) (rev. 2026-05-24): 12 campaign trials, shared per league, 6 Normal / 3 Cruel / 3 Merciless.
- 3.30: Vaal side area modifiers in the campaign now grant Item Rarity instead of Item Quantity; from Act 6 Rare/Magic items can roll Item Tiers 2–5 ([3.30.0 notes](https://www.pathofexile.com/forum/view-thread/4013680)). The latter is already in Nyxih's tips.
- 3.27: in-game Trade Market and `,` shortcut, plus gold-funded Atlas passives via Kirac (`Version 3.27.0`); optional extra post-campaign notes, not campaign-critical.

*All page revisions cited were checked via the poewiki API on 2026-12-25. This report is research only; nothing in the repository was modified except this file.*
