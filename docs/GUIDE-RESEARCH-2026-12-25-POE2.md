# PoE 2 guide research — 2026-12-25

> Research snapshot for the 1.0.1241 guide batch. Applied changes are in Development/CHANGELOG.md under Release 1.0.1241.

# Path of Exile 2 1.0 campaign research — Nyxih read-only sweep (2026-12-25)

Read-only: read `data/poe2-campaign.json` (6 acts, 106 zones) and `src/renderer/js/guide-tips.js`; no source or data files edited. Nothing below was live-tested in game. Sources were fetched 2026-12-25 from official patch notes/wiki mirrors, PoE2 Wiki, Game8, OutputLag, OnlyFarms, Maxroll, MetaBot, RaidDex and GamesNews. "Checked" dates are as printed on those pages.

## Patch status (newer than Nyxih's notes)

- **1.0.1 is live since 2026-12-23**; **1.0.1 Hotfix 5 (2026-12-25)** is the latest hotfix. Nyxih's provenance currently stops at 1.0.0c / Hotfix 2 (2026-12-17). 1.0.1 is the first major post-launch patch: new supports (Toxic Residue, Scattered Fragments), Goldshaper/Gatecrasher/Zalatl's Ire enabled, Sanguar/Sevira/Conquerors changes, crossbow/trap/Assassin buffs, Trap fixes, Atlas changes, and the campaign-relevant fixes in item 14 below. Hotfix 5 only disables the new Secrets of the Ancients Temple Atlas effect; it has no campaign impact.
  - PoE2 Wiki, Version 1.0.1 (patch date December 23, 2026; refs official post https://pathofexile2.com/community/post/24252): https://www.poe2wiki.net/wiki/Version_1.0.1 (raw: https://www.poe2wiki.net/index.php?title=Version_1.0.1&action=raw)
  - Game8, 1.0.1 Patch Notes (last updated 2026-12-23): https://game8.co/games/Path-of-Exile-2/archives/653916
  - 1.0.1 Hotfix 5, 2026-12-25: https://poe2.infinitybuilds.gg/zh-TW/tracker/post-26966 (official post 26966)

## Highest-value additions / corrections

### 1. Act 6 / The Ziggurat Refuge — the final Book of Specialisation is Doryani's, not a Beast drop (correction)
**Proposed wording:** "The final 2 Weapon Set points are the Book of Specialisation Doryani gives the first time you speak to him in The Ziggurat Refuge for The Edge of Oblivion. The Beast kill unlocks it — take and use Doryani's book along with the first Waystone."
**Evidence:** PoE2 Wiki item "Book of Specialisation (The Edge of Oblivion)" has drop_text "Obtained by speaking to Doryani at the Ziggurat Refuge for the first time" (metadata `Act6/BeastKilledSkillBook`, release 1.0.0): https://www.poe2wiki.net/index.php?title=Book_of_Specialisation_(The_Edge_of_Oblivion)&action=raw . Game8 "All Permanent Campaign Buffs 1.0" (updated 2026-12-14) lists "The Edge of Oblivion Quest | The Ziggurat Refuge | +2 Weapon Set Passive Skill Points" and says the points are given once you defeat The Beast and speak to Doryani: https://game8.co/games/Path-of-Exile-2/archives/603933 . Game8 Weapon Set Skill Points page repeats this (search snippet). OutputLag's endgame guide (Dec 2026) step 2: "Take the Book of Specialisation from Doryani and use it": https://outputlag.com/guides/path-of-exile-2-1-0-endgame-atlas-guide-waystones/ . OutputLag's own Act 6 page (checked 2026-12-17) instead says check your bag after The Beast, so some checklists still differ; the wiki item data + Game8 quest attribution are the most specific.
**Confidence:** High that Doryani is the source; medium on whether any duplicate Beast-drop route exists.

### 2. Act 5 / The Cisterns — Rafe's Stash gives a guaranteed level 13 Uncut Spirit Gem
**Proposed wording:** "Talk to the Deranged Man (Rafe) in the Makeshift Prison in The Undercroft, then return to The Cisterns and pull the hidden switch on the sewer wall near the waypoint. Loot Rafe's Stash for a guaranteed level 13 Uncut Spirit Gem."
**Evidence:** PoE2 Wiki "The Cisterns" (1.0.0): "After speaking to Rafe in The Undercroft about his secret stash ... hidden room near the waypoint with a switch on the sewer walls ... contains a magic chest 'Rafe's Stash'. Drops a Level 13 Uncut Spirit Gem": https://www.poe2wiki.net/index.php?title=The_Cisterns&action=raw . Game8 "The Rat Eater Quest Walkthrough" (updated 2026-12-16) and "Rafe's Confession" (2026-12-16): guaranteed level 13 Uncut Spirit Gem: https://game8.co/games/Path-of-Exile-2/archives/649743 , https://game8.co/games/Path-of-Exile-2/archives/649786 . OnlyFarms (2026-12-16) says the data lists no reward for following Rafe — that is the dissenting source: https://onlyfarms.gg/guides/path-of-exile-2-act-5-walkthrough/ .
**Confidence:** High. Nyxih currently lists Rafe as optional with no reward (`The Undercroft` step 1, `The Cisterns` step 4).

### 3. Act 5 / Eternal Pantheon — Ring of Statues solution
**Proposed wording:** "Ring of Statues (Eternal Pantheon): from a lowered statue, click it and the 3rd, 4th, 6th and 7th statues clockwise — that raises only the first, so repeat for every lowered statue. All eight raised opens the sarcophagus."
**Evidence:** Game8 "Ring of Statues Puzzle Solution and Rewards" (updated 2026-12-16; puzzle state is randomized; 1-3-4-6-7 method; reward: Unique Accessory): https://game8.co/games/Path-of-Exile-2/archives/649757 . OnlyFarms/OutputLag also cover it: OutputLag Act 5 secrets, checked 2026-12-16: https://outputlag.com/guides/path-of-exile-2-act-5-secrets-lumerius-gemcrust-skull-oriath/ . Reward description differs (Game8: Unique Accessory; OutputLag: gold + random item), so only claim "opens the sarcophagus".
**Confidence:** Medium-high. Nyxih mentions the Ring of Statues only by name.

### 4. Act 5 / The Grand Arena — A Survivor...? (Cassius) loot detail and marker bug
**Proposed wording:** "In The Grand Arena, click Cassius, the Wounded, on the wall and loot every one of his equipment pieces for a random gear set. The A Survivor...? marker is bugged and can stay incomplete after looting, so reset the instance rather than chase it."
**Evidence:** Game8 "A Survivor...? Location and Rewards" (updated 2026-12-16): body of Cassius pinned to a wall; looting gives his full random equipment; "currently bugged, not being labeled as complete on the map even after interacting with or looting": https://game8.co/games/Path-of-Exile-2/archives/649756 . OutputLag: talk to him, take every piece, reset if still open: https://outputlag.com/guides/path-of-exile-2-a-survivor-grand-arena-cassius/ .
**Confidence:** Medium-high. Nyxih has only "Optional: A Survivor (Cassius)".

### 5. Act 5 / Estate of the High Templar — Hidden Room and Exhibit of Wealth exact triggers
**Proposed wording:** "Estate of the High Templar: the Hidden Room opens from the golden bust on the table beside the golden wardrobe in Dominus' Bedchamber (upper floor), not the four plinth busts. The Exhibit of Wealth is just the five orbs inside the glass case — click each to drop currency; no switch or bust progress is needed."
**Evidence:** OutputLag Act 5 secrets (checked 2026-12-16; "click the bust on the table by the golden wardrobe ... room opens in front of the big staircase on the upper floor"; Exhibit: five clickable orbs, no switch, works at 0/4 busts): https://outputlag.com/guides/path-of-exile-2-act-5-secrets-lumerius-gemcrust-skull-oriath/ ; dedicated pages https://outputlag.com/guides/path-of-exile-2-hidden-room-estate-of-the-high-templar/ and https://outputlag.com/guides/path-of-exile-2-ornate-display-exhibit-of-wealth-reliquaries/ . Game8 POI pages exist for "Exhibit of Wealth" and "Hidden Room": https://game8.co/games/Path-of-Exile-2/archives/649773 , https://game8.co/games/Path-of-Exile-2/archives/649774 . PoE2 Wiki Estate page confirms Hidden Room/golden bust and that the Gemling Apparatus gives a Gemcutter's Prism: https://www.poe2wiki.net/index.php?title=Estate_of_the_High_Templar&action=raw .
**Confidence:** Medium-high. Nyxih lists both only as names; the "Gemling Apparatus → Gemcutter's Prism" could be added too.

### 6. Act 2 / Lightless Passage → The Well of Souls — the actual unlock is Abyss desecrated-modifier crafting
**Proposed wording:** "Use The Well of Souls (via Lightless Passage off Mastodon Badlands) to unlock Abyss desecrated-modifier reveal/crafting; it also gives a waypoint you can return to."
**Evidence:** Maxroll Comprehensive League Start Leveling Guide, 1.0-updated: "The Lightless Passage — Gain access to The Well of Souls to unlock Abyss Desecrated crafting": https://maxroll.gg/poe2/getting-started/comprehensive-league-start-leveling-guide . OutputLag Act 2 secrets (checked 2026-12-11): "Using it lets you reveal Desecrated Modifiers on items from then on": https://outputlag.com/guides/path-of-exile-2-act-2-secrets-clan-relics-final-letter-missables/ . Game8 Desecrated Modifiers guide: after unlocking the Well of Souls you can teleport there from the waypoint: https://game8.co/games/Path-of-Exile-2/archives/547417 .
**Confidence:** High. Nyxih currently calls Lightless Passage / Well of Souls just "optional Abyss side area — check the encounter and loot".

### 7. Act 3 — six Ancient Beacons open the Vaal Ruins / Temple Console (Atziri's Temple entry)
**Proposed wording:** "Light all six Act 3 Ancient Beacons — Jungle Ruins, The Venom Crypts, Infested Barrens, Chimeral Wetlands, Jiquani's Sanctum and The Matlan Waterways — to open the Vaal Ruins portal. Use the Temple Console there to place rooms and start the Atziri's Temple endgame."
**Evidence:** OutputLag Act 3 secrets (checked 2026-12-11) lists the six zones and rewards: https://outputlag.com/guides/path-of-exile-2-act-3-secrets-gemrot-skull-venom-draught-missables/ . Game8 "Fate of the Vaal Walkthrough": "automatically unlocked upon activating 6 Vaal Beacons during the Ancient Beacons quest in Act 3", then use the Temple Console in the Vaal Ruins: https://game8.co/games/Path-of-Exile-2/archives/603551 . PoE2 Wiki Atziri's Temple confirms 6 beacons → Vaal Ruins portal → Temple Console: https://www.poe2wiki.net/wiki/Atziri%27s_Temple . 1.0.0 notes still fix a Scrying Pool/Act 3 map icon, i.e. the content is current.
**Confidence:** Medium-high (zone list is primarily OutputLag; the 6-beacon mechanic is corroborated).

### 8. Act 1 — 1.0 moved Finding the Forge earlier; Una can be summoned in the Grim Tangle
**Proposed wording:** "1.0: Finding the Forge now starts from Renly right after you heal the Hooded One in Clearfell, not after freeing him from the Tree of Souls. Una can also be summoned into the Grim Tangle immediately after freeing the Hooded One."
**Evidence:** Official Version 1.0.0 patch notes, "Quest Changes" (PoE2 Wiki mirror, 2026-12-11; official post https://pathofexile2.com/community/post/683): https://www.poe2wiki.net/wiki/Version_1.0.0 . Quoted verbatim in GamesNews' 1.0 leveling guide (updated 2026-12-23): https://www.gamesnews.gg/guides/poe-2-leveling-guide-1-0-acts-permanent-buffs-passive-points .
**Confidence:** High.

### 9. Tip — Act 1 vendors max out at item level 15 (Grand flask trap)
**Proposed wording:** "Act 1 vendors cap at item level 15, so a Grand Life/Mana Flask cannot be bought in Act 1 — the only source there is a lucky Ogham Manor drop. Buy the tier in Act 2."
**Evidence:** Maxroll league-start guide (1.0-updated), Quick Reference: "The Act 1 Vendors max out at Item Level 15, so the only way to get a Grand Life or Mana Flask in Act 1 is as a lucky drop from Ogham Manor": https://maxroll.gg/poe2/getting-started/comprehensive-league-start-leveling-guide ; repeated by GamesNews (2026-12-23): https://www.gamesnews.gg/guides/poe-2-leveling-guide-1-0-acts-permanent-buffs-passive-points .
**Confidence:** High for the vendor cap/drop claim (Maxroll is the primary source).

### 10. Tip — checkpoint fast-travel + instance reset; Ctrl+click the Hooded One to identify all
**Proposed wording:** "Click a discovered checkpoint to travel to any other checkpoint in the zone; 'Respawn at Checkpoint' also resets the instance, which can reroll random-drop quest items such as Clan Relics or the Sacrificial Heart. Ctrl+click The Hooded One to identify everything in your inventory at once."
**Evidence:** Maxroll league-start guide, "PoE 2 Campaign Life Hacks" (1.0-updated): https://maxroll.gg/poe2/getting-started/comprehensive-league-start-leveling-guide . Note the Hooded One shortcut is described there as campaign-specific.
**Confidence:** Medium-high (practical, not patch-note verified).

### 11. Post-campaign — four permanent Expedition boons from 10-rune Verisium Remnants
**Proposed wording:** "After the campaign, 10-rune Verisium Remnants (area level 78+) can grant four one-time permanent boons: Olroth +1 Weapon Set point, Vorana +5% all elemental resistances, Uhtred +10 Spirit, Medved +5% maximum Life and Mana."
**Evidence:** MetaBot's 1.0.0b checklist lists all four as Endgame permanent bonuses (no fish/chaos-res entries counted there): https://metabot.gg/en/path-of-exile-2/permanent-bonuses . Game8 "All Expedition Boons and How to Get" (updated 2026-09-06; 4 boons, 10-rune Verisium Remnants only, all four obtainable): https://game8.co/games/Path-of-Exile-2/archives/618681 . ePOE Expedition guide (recipes "checked against PoE2DB's recipe symbols"; all at level 78+): https://epoe.io/blog/path-of-exile-2-expedition-guide . A Chinese Gamersky guide dated 2026-12-23 gives the same four boons and the shared fixed positions 2–4 and 8–10: https://www.gamersky.com/handbook/202612/2278027.shtml .
**Confidence:** High for effects and "10-rune / lvl 78+"; medium for the exact sequences in the appendix (one checked recipe source + a corroborating Chinese table).

Appendix — exact 10-rune sequences (1→10), per ePOE/PoE2DB: Olroth: Oath → Wisdom → Power → Prismatic → Cold → Rebirth → Adaptive → Protective → Time → Bond. Vorana: Death → Wisdom → Power → Prismatic → Toxic → Moon → Tidal → Protective → Time → Bond. Uhtred: Ward → Wisdom → Power → Prismatic → Lightning → Soul → Arcane → Protective → Time → Bond. Medved: Rage → Wisdom → Power → Prismatic → Rage → Volcanic → Life → Protective → Time → Bond. A Remnant must actually offer the eligible recipe.

### 12. Post-campaign — the Martyr point is already claimable in Conquerors of Wraeclast softcore
**Proposed wording:** "In Conquerors of Wraeclast softcore trade the first level-100 Martyr has already been sacrificed: all characters in the league can claim +1 passive point from the Mote of the Martyr's Power at the Site of the Chosen, at the foot of the Origin Tower in the Precursor Fortress."
**Evidence:** Game8 "Martyr of the First Edict" (updated 2026-12-16) lists Conquerors of Wraeclast's Martyr as ResurrectEndlessFlame (Acolyte of Chayula), with HC/SSF and Standard still TBD; the sacrifice is the first level-100 character in that league and destroys the character; once claimed, all other characters can claim a permanent passive point at Site of the Chosen: https://game8.co/games/Path-of-Exile-2/archives/651634 . OutputLag endgame guide: Site of the Chosen is at the foot of the Origin Tower, "holds the free Martyr passive point in Conquerors of Wraeclast trade softcore": https://outputlag.com/guides/path-of-exile-2-1-0-endgame-atlas-guide-waystones/ . PoE2 Wiki Passive Skill Tree confirms the Mote of the Martyr's Power point: https://www.poe2wiki.net/index.php?title=Passive_Skill_Tree&action=raw .
**Confidence:** High for the mechanic and current softcore status; time-bound (other modes can gain it later).

### 13. Post-campaign — what to do after the first Waystone; where core Atlas points come from
**Proposed wording:** "After the first Waystone, talk to Doryani again, clear the nearest Precursor Tower and light its Precursor Beacon to reach the Ancient Gateway. Core Atlas points (75 for the tree) come only from Fortress icon maps and quest objectives, not plain maps."
**Evidence:** OutputLag "PoE2 1.0 Endgame and Atlas Guide" (Dec 2026): steps 3–5 and Atlas section ("Points come from two places only: Fortress maps marked with an icon, and quest objectives. Plain maps ... give nothing"; full tree 75): https://outputlag.com/guides/path-of-exile-2-1-0-endgame-atlas-guide-waystones/ .
**Confidence:** Medium-high.

### 14. Patch 1.0.1 — campaign/party bug fixes worth a guide note
**Proposed wording:** "1.0.1 (23 Dec): the Supplies objective now completes only after every supply chest in the area is opened, not on the first; Foreboding Village's boss-arena checkpoint respawn no longer traps you; and party members can now see the Estate of the High Templar entrance in Fallen Estates. 1.0.1 Hotfix 3 (24 Dec) also stops Lythara's immortal Primates in the Foreboding Village battle."
**Evidence:** PoE2 Wiki Version 1.0.1 raw, Bug Fixes/Other Changes (quotes match above; patch date 2026-12-23; Hotfix 3 dated 2026-12-24): https://www.poe2wiki.net/index.php?title=Version_1.0.1&action=raw . Game8 1.0.1 notes page: https://game8.co/games/Path-of-Exile-2/archives/653916 .
**Confidence:** High.

### 15. Act 5 routing — use the Undercroft door to the Den of Pleasure
**Proposed wording:** "Use the Den of Pleasure door in The Undercroft (59), reached after Siro, rather than the Fallen Estates door (57) — it is on the main path and saves doubling back."
**Evidence:** OnlyFarms Act 5 walkthrough (published 2026-12-16), "Why this door is the better one": https://onlyfarms.gg/guides/path-of-exile-2-act-5-walkthrough/ ; OutputLag Act 5 also says the Den can be entered from either: https://outputlag.com/guides/path-of-exile-2-act-5-secrets-lumerius-gemcrust-skull-oriath/ .
**Confidence:** Medium-high (routing recommendation, not a hard requirement).

### 16. Act 4 / Solitary Confinement — The Prisoner ballista phases
**Proposed wording:** "The Prisoner stops taking damage and heals at 50%, 25% and 10% life; fire the ballista at the arena edge to break each phase, then expect a new attack after each bolt."
**Evidence:** OutputLag Act 4 secrets (checked 2026-12-11): https://outputlag.com/guides/path-of-exile-2-act-4-secrets-bosses-kingsmarch-missables/ .
**Confidence:** Medium (single reputable guide; no conflicting source found).

### 17. Act 6 — finish each dream by opening the Cocoon and talking; side objectives are loot-only
**Proposed wording:** "After each dream boss, open the Cocoon and talk to them to finish that dream. The dream side objectives — Kaladi in Asala's, the Discarded Prototype in Doryani's and the Jade Legacy in Tavakai's — give loot/XP only, no permanent reward."
**Evidence:** OutputLag Act 6 secrets (checked 2026-12-17): each dream's loop is beat the dream version, "open the Cocoon and talk to them"; side objectives carry no permanent reward; Discarded Prototype was removed from the map on Dec 17 per that page: https://outputlag.com/guides/path-of-exile-2-act-6-secrets-the-beast-dreams-oriana/ .
**Confidence:** Medium-high.

### 18. Act 5 / Cradle of the Nine — Twilight Doctrine is in a chest, not the Headmaster
**Proposed wording:** "The Twilight Doctrine XP scroll is in the chest at the far end of the Children's Library in the Cradle of the Nine, not a Rector Austerus drop; right-click it straight away."
**Evidence:** OutputLag Act 5 secrets (checked 2026-12-16) and Children's Library guide: https://outputlag.com/guides/path-of-exile-2-childrens-library/ . Nyxih already lists "Twilight Doctrine — one-time XP scroll"; this adds its exact source.
**Confidence:** Medium.

## Current Nyxih claims that conflict with current sources

1. **Act 6 final-book attribution (real correction, item 1).** `data/poe2-campaign.json` › `Nexus of Nightmare` step 1 says "Defeat The Beast; rewardText=Book of Specialisation (2 Weapon Set points)", and `The Ziggurat Refuge` step 1 only gives `First Waystone (Tier 1)`. The current item record and Game8 put the second book on Doryani in The Ziggurat Refuge when you first speak to him (The Edge of Oblivion). Move/add the rewardText to the Ziggurat Refuge Doryani step and word the Nexus step as "defeat The Beast to unlock the final book at Doryani".
2. **Finn tip was fixed during this sweep — no longer a current conflict.** At the start of research `POE2_ACT_TIPS[1]` still said "Finn's +10 max Life brew and a free charm"; at 18:34:36 the working tree changed to "then choose a Ruby/Sapphire/Topaz Charm from Finn" (git diff: `src/renderer/js/guide-tips.js`, plus test update). That matches the known live test and Game8's Ominous Altars rewards (Ruby/Sapphire/Topaz Charm only): https://game8.co/games/Path-of-Exile-2/archives/649675 . The long historical sentence inside `data/poe2-campaign.json` notes still mentions the old "Vagrant's Brew and charm" research step, though the same notes end with the 2026-12-25 correction; harmless, but a future reader may trip on it.
3. **Version framing is stale, not a factual error.** `dataVersion`/`notes`/provenance read as if 1.0.0c + its hotfixes is current. Current is 1.0.1 (+ Hotfix 5 on 2026-12-25). No campaign area/waypoint/reward change in 1.0.1 beyond item 14, so this is wording/date housekeeping.
4. **Do NOT "fix" the Venom Draught respec line.** Nyxih says the Venom Crypts choice can be changed at a respec. That matches the official Path of Exile post of 2026-12-11: all campaign character bonuses on the Passive Skill screen, "If they have multiple choices, you can now respec them from here too" (https://x.com/pathofexile/status/2131236238787223975), the PoE2 Wiki (updated quest item text: choice changeable with a respec for free) and OutputLag's permanent-bonus page. Game8's 2026-12-14 page says only Ancient Vows and Goddess of Justice are changeable and that more respec options are "planned" — Game8 is out of date here; official post wins.
5. **Act 4 Sulphite Potion (already in Nyxih) is contested — keep with caution.** Current PoE2 Wiki item flags show `is_in_game=false`, `drop_enabled=false` ("Not in game" per older revision) for Sulphite Potion: https://www.poe2wiki.net/index.php?title=Sulphite_Potion&action=raw ; but OutputLag (checked 2026-12-16), RaidDex (updated 2026-12-12: https://raiddex.com/en/path-of-exile-2/quests/the-blind-beast), pathofexile.gg (https://pathofexile.gg/path-of-exile-2-act-4-walkthrough), poe2forge (https://poe2forge.com/guides/path-of-exile-2-act-4-walkthrough/) and a GamesNews source round-up list it from the Blind Beast for +10% Lightning Resistance, and OutputLag counts it in the +40% campaign resistances total. GamesNews (2026-12-23) explicitly flags it as one-checklist-only. Do not add new claims around it until live-verified.

## Disputed claims NOT to add (single-source / unused data)

- **Act 5 +5% Chaos Resistance "book in the High Templar's estate library"** — listed by MetaBot's 1.0.0b checklist and repeated by a 2026-12-24 17173/GamerSky repost (https://news.17173.com/content/12242026/170614774.shtml), but OnlyFarms (2026-12-16) says the item exists in files and is marked unused: "Do not search for it" (https://onlyfarms.gg/guides/path-of-exile-2-act-5-walkthrough/). GamesNews flags it as MetaBot-only among checklists (https://www.gamesnews.gg/guides/poe-2-leveling-guide-1-0-acts-permanent-buffs-passive-points). Do not add.
- **Act 5 "+1 passive point for catching a fish"** — MetaBot only (its own "Where" column says Endgame); GamesNews reports PoExile says the flag exists in files but nothing in game leads to it, so PoExile does not count it. Do not add; counts stay 24 Weapon Set points / 100 Spirit.
- **Act 1-3 Runestone collection (The Runeseeker) as 1.0 campaign steps** — OutputLag's 1.0 Act 2/3 pages describe Runestones in Grim Tangle/Hunting Grounds/Ogham Farmlands, Keth/Bone Pits/Deshar and Jungle Ruins/Venom Crypts/Azak Bog unlocking Runic Vaults/Mystic Refuge. However PoE2 Wiki's "The Runeseeker (Runes of Aldur, Act 1)" is labelled "exclusive to Runes of Aldur league", the current Runeforging page puts Runestones under "In Runes of Aldur league" and the current Act 4 quest page only lists the four Torn Map Pieces/Plunder's Point route (https://www.poe2wiki.net/index.php?title=Runeforging&action=raw ; https://www.poe2wiki.net/index.php?title=The_Runeseeker&action=raw). MetaBot still lists Mystic Refuge and Lost Catacombs as 1.0.0b areas (updated 2026-12-22/24), and 1.0.0 notes mention a Scrying Pool icon fix, so the zones exist but the Act 1-3 quest flow is not confirmed. Do not add until a 1.0 live check.
- **"25 passive points"** from MetaBot includes the fish point above; the cross-checked campaign total is 24 Weapon Set points (PoE2 Wiki Book of Specialisation page: "A total of 24 Weapon Set Passive Skill Points can be acquired for each character": https://www.poe2wiki.net/index.php?title=Book_of_Specialisation&action=raw) and +100 Spirit. RaidDex's "26 passive points and 25 weapon set points" likewise bundles endgame/extra sources and is not a reason to change Nyxih's 24.

## Suggested priority if only a few edits are taken

Items **1, 2, 14** are corrections/current-patch facts and should go in first. Then **3, 5, 6, 7, 8, 11, 12** (high-value secrets/unlocks/post-campaign). Items 4, 9, 10, 13, 15–18 are useful but lower priority. Avoid the "Disputed claims" section entirely.
