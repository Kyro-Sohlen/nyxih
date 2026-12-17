# Area classification audit — PoE1/PoE2 area guide vs map timer

> **2026-12-17 1.0.0c update.** The PoE2 area index was rebuilt from the
> installed 1.0.0c client (`world_areas.json`, build 27434897):
> `data/area-index/poe2.json` still has **557 classified areas** (199 map, 111
> hideout, 167 campaign, 63 endgame, 6 town, 11 ignored) and 558 raw world
> areas, but **18 map area names changed** — including the 10 newly enabled
> maps (Cabaret, Cloister, Colony, Domicile, Ghetto, Mausoleum, Mezzanine,
> Plaza, Septic, Wharf) and renamed areas (Kingdom's Edge→Deserted, Divine
> Heights→Lofty Summit, Precipice→Forge, Trail→Creek, Urban Park→Riverhold,
> Marooned→Sandspit, Suburb→Necropolis, Overlook→Vaal City,
> Academy→Epitaph). Estate, Farmlands and Prison hideouts are enabled; their
> area IDs were already classified as hideouts. PoB `WorldAreas.json` display
> names are stale (e.g. MapCabaret = "Seepage (Map)"), so the builder now uses
> it only for `isMap`/`isHideout` flags while names/tags come from the 1.0.0c
> client. `src/main/game/map-zone.js` adds the 10 new map names plus Necropolis
> and Vaal City to the map-name fallback. See
> [POE2-1.0.0c-RESEARCH.md](POE2-1.0.0c-RESEARCH.md).

Read-only audit of local data for the proposed rule: campaign/area-guide zones + hideouts => guide, everything else => map timer.
No application code or data was changed. Figures are from the local files and the two local `Client.txt` logs at audit time (the PoE2 log is live).
Repro scripts/outputs: `.tools/research/area/` (`log-analysis.json`, `log-sequences.json`, `poe1-audit.json`, `poe2-audit.json`).

**"Client.txt always reports area entry" — nuance:** every real world-area load in both logs is preceded by
`Generating level N area "<ID>"` (PoE1: 4,404 entries / 4,407 Generating; PoE2: 459 SCENE entries / 346 Generating, excess = duplicate SCENE lines).
But it is not one entry per transition: PoE1 logs `: You have entered <Area>.`; PoE2 logs no `You have entered` at all, only
`[SCENE] Set Source [<Area>]`, plus noise (`(null)`, `(unknown)`, `Act N`). Sub-arenas inside a zone (Merveil's Lair, the Abberath fight) produce no separate entry.

## 1. Sources, schemas, counts

| Source | Schema / scale | Classifies | Limits |
| --- | --- | --- | --- |
| `data/poe1-campaign.json` | schemaVersion 2; `acts[10]` of `{id,name,town,zones[{name,objectives[]}]}`; 159 zones; 128 unique normalized names; 31 names repeat across acts (The Lower Prison 1/6, Highgate 4/9, Control Blocks 5/10, ...); `labs[3]`; `verified:false` | Guide zone/act names, towns, objectives | No maps, hideouts or side areas; 4 labels have no `world_areas`/Client.txt entry: Merveil's Lair, The Black Core, The Valley of the Fire Drinker, Kitava's Arena |
| `data/poe1-act-steps.json` (170) / `poe1-area-guide.json` (159) | `{act,zone,steps[]}`; zone strings add `(Town)`, `(optional)`, `(return)`; guide omits e.g. The Hidden Underbelly, Solaris/Lunaris Concourse, Grand Promenade, The Aspirants' Plaza, The Black Core | Route/guide content per zone | Not a complete area set; not the zone oracle |
| `.tools/poe1-data-current/world_areas.json` | 1,935 `id -> {act,area_level,name,is_town,is_hideout,tags[],bosses[],connections[],parent_town,...}`; 13 `is_town`; 119 `is_hideout:true` (150 hideout-ish IDs); 53 `1_SideArea*`; 219 `MapWorlds*`; 591 IDs matching `^Map(?!EndlessLedge)`; 569 tag `map` (incl. 41 non-Map league/boss instances: BreachBoss* 25, AzmeriLeagueBoss, LegionLeague, HarvestLeague, AfflictionTown*, AbyssLeagueBoss3, FaridunLeagueBoss, AuguryLeagueBoss); 73 `unique_map`; 718 `Map*` (127 `MapEndlessLedge*`, 56 `MapSideArea*`); 975 other non-map IDs (Delve 90, Heist 90, Labyrinth 297, Sanctum 32, Expedition 28, Incursion 20, Betrayal 16, Menagerie 5, `AnyAfflictionEndgameArea`=Simulacrum, `MavenHub`=The Maven's Crucible) | Everything: campaign IDs, side areas, hideouts, towns, maps, non-map endgame/league | `act`/`is_hideout`/`tags:map` are not clean oracles (hideouts mostly act 1; 31 Hideout IDs unflagged; one hideout name lacks "Hideout": `Hideout61_3`=Winding Pier; `tags:map` includes league bosses) |
| `.tools/poe1-data-current/base_items.json` / `uniques.json`; `data/poe1/pob/ModMap.json`, `ModFoulbornMap.json` | 491 Map-class base items (e.g. "Cemetery Map", "Dunes Map"); 33 unique Map items (e.g. The Perandus Manor, Replica Cortex, The Tower of Ordeals); POB files are mod definitions only | Item-level map/unique-map names | Item names append " Map" for normal maps and include replicas/memories absent from area data; Client.txt reports area names ("Cemetery"), not item names. `world_areas` remains the area-name oracle |
| `data/poe2-campaign.json` | schemaVersion 2; `acts[6]`, 105 zones (18/21/20/20/18/8); towns Clearfell Encampment, The Ardura Caravan, Ziggurat Encampment, Kingsmarch, The Hideaway, All That Remains; `verified:true`, `dataVersion:"1.0-guide-nyxih-3"` | Guide zone/act names and towns | No maps/hideouts/side areas; Acts 5–6 guide text is partial (zone set is complete) |
| `.tools/poe2-pob-1.0/WorldAreas.json` | 543 `id -> {act,baseName,name,isHideout,isMap,level,tags,...}`; 209 `isMap` (== tag `map`: 20 Conquerors_*_Endgame, ExpeditionLeagueBoss, RitualLeagueBoss, 12 MapUberBoss_*, 175 other Map*), 95 `isHideout`, 239 non-map/non-hideout; acts 1:127 (95 hideouts+32), 2:50, 3:29, 4:29, 5:25, 6:9, 10:271 (209+62), 11/12/13:1 each | Maps, hideouts, non-maps by ID; `baseName` is the Client.txt name | POB = GGG 1.0 build 27312575 (558 entries) minus 15, incl. `G_Endgame_Town`=The Ziggurat Refuge, `G5_3_2`, `G6_7`; `name` carries " (Map)/(Act N)" annotations; 10 `MapHideout*` are isMap; Personal/Guild hideouts unflagged; empty baseName on `Conquerors_Village_Defence2` |
| `.tools/poe2-data-27312575/world_areas.json` (558) vs `.tools/poe2-data-current/world_areas.json` (448) | 1.0 build export vs older snapshot; `current` lacks G5/G6 and has P1–P3 placeholders | 1.0 hub/campaign cross-check | Do not mix versions; `data-current` is not 1.0 |
| `src/main/game/map-zone.js`, `campaign-tracker.js`, `main.js` | Current live classifier: `Generating` hint => `/^Map/`; `NON_MAP_ZONE` regex; hardcoded `UNIQUE_MAP_NAMES` (17), `POE2_MAP_NAMES` (117), `POE2_NON_MAP_AREAS` (9); Molten Vault level hack; tracker does not filter `Act N` SCENE lines | Live mode/display switch (`applyCampaignMapMode`, `applyMiniSurfaces`) | Name/level heuristics and stale lists; see §4 measurements |
| Local Client.txt logs | PoE1: 138,502 lines, 4,404 entries / 4,407 Generating, 400 IDs, 314 names, 508 map entries (104 names), 1,225 hideout entries (55 names), 70 same-name re-entries, 3 orphan hints. PoE2: 459 SCENE entries / 346 Generating, 113 no-hint repeats (all same name), 704 noise (463 null, 50 unknown, 191 `Act N`), 48 IDs, 46 names, 14 hideout entries, 0 map entries | Live ID + display name, 1:1 with transitions | PoE2 has no `You have entered`; duplicates/noise; no PoE2 map entries in this log (map display names inferred from POB); sub-areas unlogged; tail cut can split hint from entry |

**PoE1 totals:** 1,935 entries = 591 timer IDs (under `^Map(?!EndlessLedge)`) + 150 hideout-ish + 219 campaign-style/epilogue IDs (including the 53 side areas) + 975 other non-map IDs.
With the recommended map rule, 962 entries are non-map but fail the current classifier at level 85 (Delve 82, EndGame_Labyrinth 72, Heist rooms 81, Synthesis 36, Incursion 20, Descent 41, MapEndlessLedge 127, ...).
`MapWorlds*`: 219 entries, 213 display names, 21 `unique_map` names. The current 17-name `UNIQUE_MAP_NAMES` covers 15/21 and misses Caer Blaidd, Darbel's Promise, Mao Kun, Olmec's Sanctum, Untainted Paradise, Vaults of Atziri, plus The Apex of Sacrifice/The Alluring Abyss; it includes The Beachhead (map, not `unique_map`).

**PoE2 endgame non-map entries (acts 10–13, 65 total in POB):**
Expedition logbooks 11 (Barren Atoll, Stagnant Basin, Exhumed Ruins, Sloughed Gully, Moor of Fallen Skies, Craggy Peninsula, Grazed Prairie, Bleached Shoals, Lush Isle, Frigid Bluffs, Scorched Cay);
Expedition subareas 17 (Derelict Catacombs, Smuggler's Den, Sprawling Jungle, Obscure Island, Secluded Temple, Mournful Cliffside, ...);
Conquerors castles/PvP 9 (Rathmire Castle, Ezomyte Castle, Morukoa Castle, Karui Castle, Lazarin Castle, Maraketh Castle, The Last Bastion, Frozen Lake, The Sanguar Sanctuary), towns 3 (Ezomyte/Karui/Maraketh Town, acts 11/13/12), other endgame 4 (Coastal Warcamp, Vulnerable Colony, Desert Forum, Barren Marsh), Recruit 1;
Delirium/Simulacrum 5 (Simulacrum of Delusion ×2, Garukhan's Tomb, Sunken Pyramid, Loathsome Mire); Abyss 3 (Lightless Void, Dark Domain, The Well of Souls); Breach 1 (Twisted Domain); Chayula 3 (Monastery of the Keepers, Hive Fortress, Hive Colony);
Incursion 1 (Vaal Ruins); EndgameDoodad 2 (The Chained Beast, The Fallen Star); hubs/UI 5 (The Realmgate, Player Hideout ×2, Precursor Vault, Atlas).
POB marks 209 entries `isMap:true`, including 20 Conquerors_*_Endgame maps, ExpeditionLeagueBoss (Kalguuran Tomb), RitualLeagueBoss (Crux of Nothingness), and 12 MapUberBoss_* arenas (The Copper/Iron/Jade/Stone Citadels and quest variants, The Withered Willow, The Origin Tower, Ruins of Kingsmarch, The Burning Monolith, Caer Tarth, Western/Eastern Enigma Chamber).
Decide explicitly whether those special arenas stop the timer; don't let `/^Map/` decide.

## 2. Local campaign JSON vs WorldAreas

**PoE1:** 155/159 campaign names match a `world_areas` name. Missing: Merveil's Lair, The Black Core, The Valley of the Fire Drinker, Kitava's Arena — none exist as world areas; the local log never logs them as entries (the player killed Abberath seven times after entering Prisoner's Gate and no other zone entry followed), confirming sub-arena labels.
`The Aspirants' Plaza` matches `Labyrinth_Airlock`; `The Den` also matches `HeistBoss_Twins`="The Den".
Extra world areas in acts 1–10: 55 = 53 `1_SideArea*` (Strange Sinkhole, Sealed Corridors, Reclaimed Barracks, ...) + `2_9_SubareaRefinery` (Refinery Tunnels) + `3_3_8_4` (The Eternal Laboratory).
Two side areas were entered in the log (`1_SideArea3_11` Sealed Corridors, `1_SideArea5_2` Reclaimed Barracks).
Campaign zones never entered in this log: 7 (Fetid Pool, Merveil's Lair, The Black Core, The Valley of the Fire Drinker, The Hidden Underbelly, The Solaris Concourse, Kitava's Arena).
No current map display name collides with a campaign name (0 across 759 map-ish entries), but 60 map/non-map collisions exist: 52 MapSideArea/1_SideArea pairs plus Cemetery×ExpeditionCemetery, Necropolis×NecropolisLeague, Vaal Temple×ExpeditionVaalTemple, Laboratory×HeistDungeon, Sulphur Vents×Delve_SubmergedPassage, Cage×Descent2_6_boss, Arachnid Tomb×Descent5, Tower of Ordeals×UltimatumBossArena.

**PoE2:** all 105 campaign zones match POB entries by `baseName` in acts 1–6 — no missing campaign zone.
Duplicate IDs matching campaign names: The Halani Gates (G2_3, G2_3a, G2_3s), Trial of the Sekhemas (G2_13 + 16 Sanctum_* entries), Deshar (G2_8, G2_8a), Arastas (G4_8a/b), Ngakanu (G4_11_1a/b).
48 extras in acts 1–6: Conquerors campaign-league 26 (Forest Outpost, Ogham Prison, Bandit Caravan, Fortified Gate, Arid Reservoir, Sacred Temple, Twilight Watchtower ×3, ...), ExpeditionSubArea_Kalguur 3 (Skull of the Titan, Mystic Refuge, Deserted Post; Act 1's Lost Catacombs matches campaign), Abyss_Depths 3, Incursion 3 (Vaal Ruins, Atziri's Temple, Lost Temple), G*_WorldMap 6, UI/login 4, Personal+Guild hideout 2, MapHideoutShoreline 1.
**Act 4:** 20/20 campaign zones matched; extras 7 = 4 Conquerors (Kinfolk Bestiary, Embattled Tribe, Raider Village, Lost Men Ritual Site) + ExpeditionSubArea_Kalguur_Act4 (Deserted Post) + G4_WorldMap + MapHideoutShoreline_Claimable (Shoreline Hideout).
**Act 5:** 18/18 matched; extras 7 = 6 Conquerors (Twilight Watchtower ×3, Garrisoned Estate, Enslavement Quarry, Heretical Temple) + G5_WorldMap.
**Act 6:** 8/8 matched; extra only G6_WorldMap.
POB drops 15 build entries: DNT/test IDs (`G4_6`, `G4_12`, `G4_ship`, `G5_3_2` Ice Cistern, `G6_7`, ...) and the endgame town `G_Endgame_Town`=The Ziggurat Refuge — add the latter to the non-map set.
Map/campaign name collision: `MapVaalFoundry` "Molten Vault" vs `G3_9` "The Molten Vault". Map/non-map collisions: Twilight Watchtower (`Conquerors_Lighthouse_Endgame` vs `Conquerors_Docks/Lighthouse/Lighthouse2`) and Molten Vault.
Ten hideout names are both map (`MapHideout*_Claimable`, isMap=true) and hideout (`Hideout*`): Canal, Estate, Farmlands, Felled, Gardens, Jungle, Limestone, Prison, Rooftop, Shrine; Shoreline is isMap=false (`MapHideoutShoreline_Claimable`).

## 3. Proposed classification algorithm

1. **Parse the ID hint first.** Keep the last `Generating level N area "<ID>"` per game; consume it on the next non-noise area entry. In the local logs every transition has exactly one hint, and every no-hint PoE2 entry is a same-name repeat. Filter PoE2 noise before pairing (`(null)`, `(unknown)`, `Act \d+`); dedupe a repeat entry when no fresh hint precedes it. Keep `You have entered` (PoE1) and `[SCENE] Set Source` (PoE2) as entry triggers.
2. **Classify by ID:** hideout -> map -> campaign/side/known non-map -> ignore UI/noise -> unknown. Hideout first handles `MapHideout*`, `PersonalHideout`, `GuildHideout*`, `PlayerAtlasHideout*`, `Hideout61_3` (Winding Pier), and the PoE2 hideout-name collisions. Use explicit ID sets, not `^Map`: PoE2 `MapLeaguePortal` (The Realmgate) and `MapHideoutShoreline_Claimable` (Shoreline Hideout) start `Map` but are non-map, while `Conquerors_*_Endgame` maps and `MapHideout*` need explicit treatment.
3. **PoE1 sets:** timer = IDs matching `^Map(?!EndlessLedge)` (MapWorlds current + unique, MapSideArea inside maps, legacy MapTier/Map2Tier/MapAtlas/MapAtziri); guide = campaign JSON names + campaign IDs (`^[12]_\d` with act 1–10, `1_SideArea*`, `2_9_SubareaRefinery`, `3_3_8_4`, `Labyrinth_Airlock`) + `is_town`/hub names + hideouts + all other `world_areas` IDs (Delve, Heist, Sanctum, Labyrinth, Menagerie, Simulacrum, league bosses, ...). Treat `MapEndlessLedge*` as non-map/ignore. Derive unique-map names from `unique_map` on `MapWorlds*` (21) and the map-name index from `MapWorlds*` + `MapAtziri*`; don't rely on the 17 hardcoded names.
4. **PoE2 sets:** timer = POB/GGG `isMap:true` IDs (209) minus product overrides (recommended: also exclude `MapHideout*` if hideouts always guide); guide = campaign JSON names + G/act IDs + campaign side/league extras + hideouts + all POB non-map IDs (including all 65 act 10–13 non-maps) + `G_Endgame_Town` from the 1.0 build. Ignore `CharacterSelect`, `CurrentTown`, `G_login`, `GallowsLoginFilming`, `G*_WorldMap`, `TN_WorldMap` as non-areas. Keep explicit overrides for `ExpeditionLeagueBoss`, `RitualLeagueBoss`, `MapUberBoss_*`, `MapHideout*`.
5. **Name fallback (only if no hint):** compare against a generated name index: hideout (exact/suffix) -> campaign name **with the article preserved** (so "The Molten Vault" never equals map "Molten Vault") -> map names -> known non-map names -> unknown timer. For names present in both map and non-map sets (Twilight Watchtower, Cemetery, Laboratory), prefer guide/non-map unless the ID proves map; The Den is campaign vs Heist boss. `POB name` annotations (" (Map)") are not Client.txt names. Do not strip "The" when resolving map-vs-campaign collisions in the guide index (the tracker currently does in `normalizeZone`).
6. **Keep the user's fallback, but only for unknown:** campaign/hideout and *known* non-map game areas -> guide; known map IDs -> timer; unknown -> timer. This adds a known-non-map guide bucket, so "everything else => timer" only applies to genuinely unknown areas. New league areas not in data still fall through to timer unless an override prefix is added; refresh the generated index each league. Keep `NON_MAP_ZONE`-style words only as a last-resort guard for unknown names, never before the map sets (it currently turns real maps `Conquerors_GoblinCamp_Endgame` "Raucous Menagerie" and `Conquerors_Temples_Endgame` "Gemling Sanctum" into guide).
7. **Derive vs maintain:** derive campaign names/IDs, side areas, hideouts, towns, maps, unique maps, and non-map sets from `poe1-campaign.json` + `poe1-data-current/world_areas.json` and `poe2-campaign.json` + POB 1.0 + build 27312575, shipped as a generated area index (IDs + base names). Maintain as small overrides only: `MapHideout*`/hideout-in-map policy, `MapLeaguePortal`, `G_Endgame_Town`, `ExpeditionLeagueBoss`/`RitualLeagueBoss`/`MapUberBoss_*` arena policy, PoE1 `MapEndlessLedge*`, campaign boss labels, and new-league prefixes until data catches up. Replace the hand lists `POE2_MAP_NAMES`/`POE2_NON_MAP_AREAS`/`UNIQUE_MAP_NAMES` with the generated index.

## 4. Test cases, measurements, risks

**Expected-mode cases (zone-based):**
- PoE1 guide: The Coast / Lioneye's Watch / Aspirants' Plaza (`Labyrinth_Airlock`); `HideoutSpace` Celestial Nebula Hideout; `Hideout61_3` Winding Pier; `1_SideArea3_11` Sealed Corridors; `AzmeriLeagueBoss` Crux of Nothingness; `MavenHub` The Maven's Crucible; `ChayulaLeague` Monastery of the Keepers; `BeyondRealmBeidat` The Pale; `AnyAfflictionEndgameArea` Simulacrum; `Delve_Hub` Azurite Mine Encampment; `Delve_Main` Azurite Mine; `HeistHub` The Rogue Harbour; `HeistDungeon1` Laboratory; `3_Labyrinth_boss_2` Aspirant's Trial; `EndGame_Labyrinth_OH_straight` Estate Path; `ExpeditionCemetery` Cemetery (map-name collision).
- PoE1 timer: `MapWorldsDunes` Dunes; `MapWorldsCemeteryUnique` Hallowed Ground.
- PoE2 guide: `G3_9` The Molten Vault; `Conquerors_ForestCamp` Forest Outpost (level 5 and level 85); `ExpeditionSubArea_Kalguur_Act2` Skull of the Titan; `Sanctum_1_Foyer_1` Trial of the Sekhemas; `Abyss_Hub` The Well of Souls; `Conquerors_Lighthouse` Twilight Watchtower; `ExpeditionLogBook_Atoll` Barren Atoll; `ExpeditionSubArea_MedvedBoss` Sprawling Jungle; `Conquerors_Castle_Vampire` Frozen Lake; `Delirium_Act1Town` Simulacrum of Delusion; `ChayulaLeague_TowerBoss` Hive Colony; `MapLeaguePortal` The Realmgate; `G_Endgame_Town` The Ziggurat Refuge; `HideoutSummit` Plateau of the Gods Hideout; `MapHideoutShoreline_Claimable` Shoreline Hideout.
- PoE2 timer: `MapVaalFoundry` Molten Vault; `Conquerors_Lighthouse_Endgame` Twilight Watchtower; `Conquerors_GoblinCamp_Endgame` Raucous Menagerie; `Conquerors_Temples_Endgame` Gemling Sanctum.
- Open decision: `MapHideoutCanal_Claimable` Canal Hideout (10 such are isMap=true) — recommended guide per "hideouts => guide"; override if claimable hideout maps should time.

**Current-classifier gaps measured:**
- PoE1 log at level 85: 87 of 91 non-map/non-campaign IDs become timer (0 at level 30); only 4 are correctly guide (The Forbidden Sanctum, Trial of Burning Rage, Syndicate Hideout, The Menagerie). The misses include Labyrinth sections, ChayulaLeague (×30), AzmeriLeagueBoss (×17), ChayulaLeagueTowerBoss (×9), BeyondRealmBeidat (×5), MavenHub (×4), AbyssLeagueBoss (×4), the two entered side areas.
- PoE2 POB at level 85: 105 non-map entries falsely timer, 2 real maps falsely guide; at level 30: 17 false timers, 21 false guides; with hints dropped at 85: 103 false timers, 18 false guides.
- PoE2 log at level 85: 7 Conquerors_* entries become timer (0 at level 30).
- Current PoE2 name list: 117 names match 99/186 map names; 87 missing; 18 are non-map/absent (9 logbook names, 2 Chayula, 4 ExpeditionSubArea, 3 spelling/absent). `POE2_NON_MAP_AREAS` (9) includes 6 isMap=true names (Ancient Gateway, Hilda's Campsite, The Withered Willow, Caer Tarth, Ruins of Kingsmarch, The Reliquary Vault) and only 2 campaign-league matches (Arid Reservoir, Sacred Temple).

**Level should not affect mode (recommend zone-based).** Current hacks prove the failure: `G3_9` The Molten Vault with a level-85 character returns timer because `map-zone.js` special-cases that name at level>=65; a level-30 character in a real map is saved only by the hint; a level-85 character doing campaign/labs/Delve/Heist/Conquerors or a stale alt flips to timer. Level is also unknown for a live zone with no tracked character. Use level only inside existing act/sequence logic for the guide, never as the guide-vs-timer switch; if a tiebreak is unavoidable, use it only for unknown names with no ID.

**Log edge cases to test:**
- PoE2 `[SCENE] Set Source [Act 2]` must be ignored — `parseLogLine` currently returns `{type:'zone', zone:'Act 2'}` (191 lines in the log; `tail.js` filters it, `campaign-tracker.js` does not) and at level 85 `isMapZone` turns it into timer.
- Duplicate SCENE lines (113, all same-name, no fresh hint) must not reset/re-classify the current area; 38 same-name repeats *with* fresh hints are real re-entries. PoE1's 70 consecutive same-name entries all have fresh hints (e.g., Silo ×3, Lioneye's Watch), so dedupe-by-name is wrong there.
- 3 orphan Generating lines and a tail cut between hint and entry require the name fallback. PoE2 hideout names also end in "Hideout" (Plateau of the Gods Hideout, Shrine Hideout, Labyrinth Hideout, Limestone Hideout) and PoE1/2 share hideout names.
- Map names never end in "Map" in Client.txt: 219/219 PoE1 `MapWorlds` names and 508/508 logged map entries; 209/209 PoE2 map baseNames. The `/Map$/` test is effectively dead.
- Name collisions: The Den (campaign) vs `HeistBoss_Twins` The Den; `POB name` has " (Map)" but Client.txt uses baseName; `Conquerors_Village_Defence2` has empty baseName; PoE2 `MapHideout*`/`PersonalHideout`/`GuildHideout__` need ID rules.
- `ExpeditionCemetery` "Cemetery" is a non-map Expedition area that shares a map display name; `MapWorldsCemetery` and `ExpeditionCemetery` require ID resolution.

**Version/data risks:** POB 543 vs build 558 (drops G_Endgame_Town, G5_3_2, G6_7, DNT/test) vs `.tools/poe2-data-current` 448 (older; no G5/G6, P1–P3); PoE1 `world_areas` is 3.27.0 and contains legacy/race/test IDs; PoE1 campaign JSON is `verified:false` and 4 guide labels are not real world areas; PoE2 campaign Acts 5–6 guide steps are partial while zone names are complete; 31 PoE1 duplicate zone names across acts are resolved by sequence/level in the guide and must not be collapsed. The local PoE2 log contains 0 map entries, so PoE2 waystone map display names/duplicates remain to verify in game.

## 5. Bottom line

- Use the `Generating` area ID as the primary oracle and the entry line as display/fallback; only this resolves The Molten Vault vs Molten Vault, Twilight Watchtower, Cemetery, Laboratory, Hive Colony and the MapHideout/Realmgate cases cleanly.
- Make mode purely zone-based; remove level from the guide-vs-timer decision and replace the Molten Vault level hack with ID membership (`G3_9` guide, `MapVaalFoundry` timer).
- Derive map/hideout/non-map/unique-map sets from `world_areas`/POB/1.0 build per game; keep only small explicit overrides. Replace the stale hardcoded `POE2_MAP_NAMES`, `POE2_NON_MAP_AREAS` and `UNIQUE_MAP_NAMES` lists.
- Filter PoE2 `Act N` SCENE noise and dedupe no-hint repeats; keep fresh-hint repeats (both games).
- Add table-driven regression tests for every case in §4, plus an index-consistency test (every POB/`world_areas` map entry has a map class, every campaign name resolves, every hideout ID is guide, no map class starts with "Hideout" unless explicitly overridden).

## 6. Implementation note (0.99.0)

The audit's recommended zone-based model is implemented:

- `scripts/build-area-index.mjs` generates `data/area-index/poe1.json`
  (1,931 areas) and `data/area-index/poe2.json` (557 areas) from the local
  PoE1 3.27 world-area table and the PoE2 1.0 build-27312575 table plus POB
  `WorldAreas.json`. Classes: PoE1 591 map / 119 hideout / 13 town / 682
  campaign / 525 endgame / 1 ignore; PoE2 199 map / 111 hideout / 6 town /
  167 campaign / 63 endgame / 11 ignore. Overrides: `MapHideout*` and
  `Personal/Guild/PlayerAtlasHideout` are hideouts; `MapLeaguePortal` is
  endgame; `G_Endgame_Town` (The Ziggurat Refuge) is the Act 6 campaign hub.
- `src/main/game/campaign-tracker.js` pairs the fresh `Generating` ID with
  the entry line, filters PoE2 `Act N`/null noise, dedupes no-hint same-name
  SCENE repeats, uses the ID's act to resolve repeated campaign names, and
  sets `areaId`, `areaClass`, `zone.isHideout`, `zone.isTown`, `hasInfo` and
  `isMap`. PoE2 campaign guide data now has 106 zones (all 18 Act 5 zones
  guided plus The Ziggurat Refuge; `1.0-guide-nyxih-4`).
- **Helper visibility is info-based, not mode-based:** campaign zones with
  guide steps, hideouts and towns show the Helper; maps, unknown areas and
  campaign side/league areas with no stored guide info show no Helper panel.
  Campaign review reminders still take precedence.
- **Stopwatch map auto-start was removed in 0.102.0.** Even with area-ID
  classification, map entry is not reliably detectable for every map in both
  games (new/unknown IDs, side/boss areas, name collisions and map-to-map
  transitions), so timers are manual. Area classification is still used for
  guide/Helper display; `src/main/game/map-run.js` no longer exists.
- PoE2 map/hideout behavior for the 1.0.0b client still needs an in-game map
  check: the local log has no PoE2 map entries and the 1.0.0b client is not
  installed. POB v0.26.0 `WorldAreas` keys/names/flags match the prior export,
  so the area index is unchanged by the data refresh.
