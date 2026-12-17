# Path of Exile 2 1.0.0c — maps, Runeforging, uniques and guide impact

**Researched:** 2026-12-17 (Europe/Budapest) · **Patch:** 1.0.0c (official post
12865, 2026-12-17 00:06 UTC; wiki labels the patch December 16, 2026) **plus
1.0.0c Hotfix and Hotfix 2** (both 2026-12-17) ·
**Installed client:** Steam build **27434897** (files updated 02:14 CET) ·
**PoE1:** 3.30.0f (2026-12-11) + 2026-12-12 hotfix (no campaign/leveling changes)

## Sources

- Official patch notes: [pathofexile2.com/community/post/12865](https://pathofexile2.com/community/post/12865);
  readable mirror [PoE2 Wiki Version 1.0.0c](https://www.poe2wiki.net/index.php?title=Version_1.0.0c&oldid=141109)
  and [Maxroll](https://maxroll.gg/poe2/news/1-0-0c-patch-notes-add-new-endgame-maps-and-fixes-bugs).
- Installed client export: `.tools/poe2-data-27434897` (item/mod/stat/gem
  modules) and `.tools/poe2-data-27434897-areas` (`world_areas`, `endgame_maps`),
  exported with ggpk-explorer 1.17.7 from build 27434897.
- Runeforging mechanics: [PoE2 Wiki Runeforging](https://www.poe2wiki.net/wiki/Runeforging);
  1.0.0c game `mods.json`/`base_items.json` diff; `runeforged`/`runemastered`
  base rows in `data/poe2/db/nyxih-poe2.sqlite`.
- Unique pages: [PoE2DB](https://poe2db.tw/us/) and PoE2 Wiki; see
  `docs/POE2-DATA-AUDIT-2026-12-17.md` for layout coverage.
- PoE1: [3.30.0f notes](https://www.pathofexile.com/forum/view-thread/4023682),
  [hotfix](https://www.pathofexile.com/forum/view-thread/4023814) — content
  checked in `docs/GUIDE-RESEARCH-2026-12-16.md`.

## 1. New endgame maps and hideouts (enabled in 1.0.0c)

1.0.0c enables ten endgame maps, **all with Endgame versions of Act 5 bosses**:

| Area ID | 1.0.0c name | Previous client name (1.0.0) | PoB WorldAreas name (stale) |
| --- | --- | --- | --- |
| `MapCabaret` | **Cabaret** | Seepage | Seepage (Map) |
| `MapCloister` | **Cloister** | Hidden Grotto | Hidden Grotto (Map) |
| `MapBirdColony` | **Colony** | Colony | Colony (Map) |
| `MapDomicile` | **Domicile** | Bastille | Bastille (Map) |
| `MapGhetto` | **Ghetto** | Blooming Field | Blooming Field (Map) |
| `MapMausoleum` | **Mausoleum** | Steaming Springs | Steaming Springs (Map) |
| `MapMezzanine` | **Mezzanine** | Decay | Decay (Map) |
| `MapPlaza` | **Plaza** | Decay | Decay (Map) |
| `MapSeptic` | **Septic** | Epitaph | Epitaph (Map) |
| `MapWharf` | **Wharf** | Port | Port (Map) |

New hideouts enabled on the Atlas: **Estate Hideout**, **Farmlands Hideout**,
**Prison Hideout** (`HideoutEstate`, `HideoutFarmlands`, `HideoutPrison` plus
the `MapHideout*_Claimable` map-hideout entries).

Other map areas renamed/updated in the same client table (18 area entries
changed): `MapKingdomsEdge` Kingdom's Edge → **Deserted**; `MapDivineHeights`
Divine Heights → **Lofty Summit**; `MapPrecipice` Precipice → **Forge**;
`MapTrail` Trail → **Creek**; `MapUrbanPark` Urban Park → **Riverhold**;
`MapMarooned` Marooned → **Sandspit**; `MapSuburb` Suburb → **Necropolis**;
`MapOverlook` Overlook → **Vaal City**; `MapAcademy` Academy → **Epitaph**.
The old map area IDs (e.g. `MapSeepage`, `MapBastille`) remain in the client
table and are still classified as maps; the 10 new IDs above are the live
1.0.0c maps. `world_areas` key count is unchanged (558); the area-index
classification counts are unchanged (557 classified: 199 map, 111 hideout,
167 campaign, 63 endgame, 6 town, 11 ignored).

**Nyxih integration:** `data/area-index/poe2.json` is rebuilt from the 1.0.0c
`world_areas` export; the 18 changed names and 10 new maps are reflected, and
`src/main/game/map-zone.js` adds the 10 new map names + Necropolis/Vaal City to
the map-name fallback. PoB `WorldAreas` is now only an `isMap`/`isHideout` flag
source because its display names lag the client (it still calls MapCabaret
"Seepage"). The guide/tips list the 10 maps and 3 hideouts; the area index
handles their recognition.

## 2. Runeforging — what is actually live

- Unlocked by **The Runeseeker** in Act 4: Plunder's Point → Farrow → Verisium
  Anvil (the guide's existing Act 4 step). Farrow can later be placed in the
  hideout; Grand Expeditions can unlock Runeforging for certain Kalguuran
  uniques.
- Costs Verisium (and sometimes Exceptional Verisium and/or specific boss
  crests). Armour gains a new base with **Runic Ward**; low-level unique
  armours, low-level martial weapons and certain Kalguuran uniques can be
  runeforged. Most items become **Runeforged** after one runeforge and
  **Runemastered** after a second (some uniques skip to Runemastered); Grasping
  Mail can go a third step (Runefather's). Corrupted, mirrored and sanctified
  items cannot be runeforged.
- Starlit Ores forge specific uniques (Serle's Grit, The Unleashed, Eyes of the
  Runefather, Eventide Petals, Duality) at the Anvil.
- **1.0.0c status:** the 1.0.0c notes have **no Runeforging section and do not
  list any Runeforging outcomes** (the only "reforging" line is the Conquerors
  Reforging-currency rename, i.e. the Forgemark currencies — not Verisium
  Runeforging). The Dec 16 "What We Are Working On" post promised "all the
  Runeforging outcomes for a bunch of the reworked and new Unique Items"; that
  batch is **not confirmed live** in 1.0.0c. Export diff 1.0.0b→1.0.0c:
  `base_items` 5,921 → 5,921 (names: Sanguar renames only; Runeforged bases
  **536 → 536**, Runemastered **260 → 260**, one Runemastered Studded Boots
  row adjusted); `uniques` 517/509 unchanged; `mods` +1
  (`UniqueColdDamageOnWeapon1`, "(100-140)% increased Cold Damage", owner not
  identifiable from the export); `stats` +3/−1 (adds
  `poison_on_ambushing_hit`, `recover_4_life_per_30_life_regeneration_per_minute_every_4_seconds`,
  `active_skill_unscalable_area_of_effect_radius`; removes
  `poison_on_critical_strike`); `skill_gems` 1,492 rows with 25 entries changed.
  PoE2DB currently shows a Runeforging outcome for **Shiversting**
  (Runeforged Bastard Sword) while **Winter's Bite**, **Taryn's Shiver** and
  **Sable Edge** show none — so the promised batch is still pending/partial.
  The guide therefore describes the live mechanics and says the 1.0.0c notes
  don't list new outcomes; existing Runeforged/Runemastered uniques remain.

## 3. Conquerors of Wraeclast changes (1.0.0c)

- Gold cost to recruit and upgrade Endgame Troops is **halved**.
- Every Endgame Conquerors Mission ends with a **Gold cache for the Map Owner**.
- Atlas Recruitment Outposts can offer **Veteran** (+50% Army Power) and
  **Elite** (+100%) troops.
- Supplies are revealed with other map content once the boss is defeated and
  checkpoints are found; supply chests give the full amount to all players up
  to the end of Act 5 (non-owners previously got half; other areas still do).
- Commanders can get **Verisium Alloys** from completing Maps with Expedition
  Tablets. Siege-Weapon missions are labelled; the Commanders UI alerts when
  out of Troops.
- **Blood Marked** modifier: Physical Attack Damage Leeched as Life on Opening
  Blow is now **30%** (was 1%); existing items can be updated with a Divine Orb.
- Sevira challenge/party fixes; Ayon key fix; Outlaw Convoy fix; Sanguar
  currency renames/art (see 0.108.6 data audit).

## 4. Other 1.0.0c changes worth knowing

- **Bosses:** Lumerius phase-2 triple-pulse slam tracking was reduced in
  1.0.0c; the Cannon Fire/Beam Barrage targeting changes (no longer persistently
  at your exact position) and several phase-2 damage cuts came from the recent
  hotfixes before it. Act 6 final boss phases 2–3 are now harder in 1.0.0c,
  with fixes for a phase-3 "invisible damage" desync and a main skill with no
  cooldown, and improved telegraphing.
- **Unique/item text:** Atsak's Sight now grants **“Ambushing Hits inflict
  Poison”** (was Critical Hits); Igniferis now recovers **4 Life for every 0.5
  Life Recovery per second from Regeneration every 4 seconds** (existing items
  changed) and Warmth quality is 0–10% increased speed of Recoup Effects;
  Makoto's Perfect Draw quality is 0–20% increased Cooldown Recovery Rate;
  Explosive Shots quality is 0–20% more Reload Speed; Pale Sovereign's Demand
  sign/negative values fixed (Rage on Hit, slow potency, bleed duration, etc.).
  Blazing Vortex/Tornado Shot/Tempest of the Snowy Peaks Tornados no longer
  copy Returning Projectiles. Desecrated “reduced Movement Speed Penalty” mods
  now apply the correct direction; Essences usable on Martial Weapons work on
  Traps.
- **Classes/passives:** Pathfinder's Path Seeker fixed (affected players must
  re-pick their starting point); Greatsword Notable wheel connection fixed
  (affected passive trees reset); various skill/support/ascendancy fixes.
- **Atlas/maps:** Desert Adept Atlas passive reworked; Flotsam terrain, Arid
  Plains boss checkpoint, Noble Terraces boss arena, Stronghold Expedition
  Detonator, Slick Delirium Mirror and several other map bugs fixed; Unstable
  Breaches can spawn with Breach Hives.
- **Items/UI:** Thunderstep can now drop; Grip of Kulemak volatility removed;
  Prospero's Coin description/name fixes; Omen/Abyss/Breach/Relic stash
  affinities fixed; The Hooded One can reshape gems outside towns.

### 1.0.0c Hotfix and Hotfix 2 (2026-12-17)

- **Hotfix:** fixed an instance crash introduced in 1.0.0c.
- **Hotfix 2:** Melting Maelstrom self-damage could be blocked; The Vermin Lord
  could be damaged earlier than intended; instance crashes; an endgame-map
  crash after league migration. No campaign area/waypoint/reward changes.

## 5. Guide/tips and database actions taken (0.108.8)

- **Guide vs. tips:** 1.0.0c changes belong in the area-guide boss steps,
  release notes and docs — **not** in the leveling-tips card. 0.108.8 briefly
  added an **Endgame, maps & Conquerors (1.0.0c)** group; 0.108.9 removed it
  and returned the card to general advice (6 groups). General corrections kept:
  weapon-base bands, flask swapping (unequipping clears charges), Forgemaster's
  Bench/Waystone rules, Trial point thresholds, Trial of the Ancestors status
  and the Runeforging caveat (check the anvil; not every unique has an outcome).
  The 10 maps, 3 hideouts, Conquerors changes, Sanguar renames, Blood Marked
  30% and item/character fixes remain documented here and in the release notes;
  Lumerius/Act 6 boss steps keep the 1.0.0c + hotfix context.
- PoE1 leveling tips: kept the verified 3.30-era bandit/trial/resistance/vendor
  facts and expanded the card from **4 to 7 general groups** (weapons/flasks/
  links, crafting/vendors/loot, act rewards). Corrections: safe-zone XP rule
  (`floor(3 + level/16)` levels of difference), Blood Aqueduct Act 9 area level
  61 / full XP to 68, socket caps 4/5/6 at ilvl 25/35/50, Kitava applies −30%
  to all resistances including chaos, Izaro mechanics + Darkshrines, 20 respec
  points. PoE 3.30.0f changed no campaign/bandit/trial/vendor facts; its
  leveling-relevant facts are stated without patch-note framing (Wisdom/Transmutation
  vendor basics, 1-Scouring all-white bench sockets, Item Tiers 2–5 from Act 6,
  Act 7 Wildwood / Act 9 Mirage).
- **10 of the 11** missing expected unique layouts added (Belmund's Bane,
  Belmund's Bandolier, Reins of the Lord, Cradle of Blood, Penance, Sable Edge,
  Makoto, Greentusk, The Watcher in the Dark, Vile Communion).
  **Pale Sovereign's Demand** remains runtime-only: real copies print random
  Lesser/Moderate/Greater Affinity grants (19/59/19 options; Divine rerollable),
  and the 1.0.0c fixes are to those affinity stats, not fixed item text — a
  static layout would either be a fake generic line or pin one random roll.
  Atsak's Sight (both variants + Runemastered base) and Igniferis were updated to
  the 1.0.0c item text; bonus repairs fixed the stale Thunderstep layout
  (Studded Boots + legacy Steeltoe Boots), Agnar (both bases + Fangs of Agnar),
  Solerai's Radiance and Grip of Kulemak. DB rebuilt: 67/67 expected uniques,
  66 with local layouts (499/528 unique names overall), 4,218 unique mod rows.
- General `modifiers` + trade mapping kept current by
  `data/poe2/mod-overrides-1.0c.json`: Atsak (`UniquePoisonOnCrit1`), Igniferis
  (`UniqueRecoverLifeBasedOnRegen1`) and the new Blood Marked 30% leech
  (`ConquerorsAmuletOpeningStrikeLeech1` → `explicit.stat_2352969338`). The
  unknown-owner `UniqueColdDamageOnWeapon1` is deliberately not attached to any
  item.
- PoE1 game/item database is still **3.27.0** while the live PoE1 version is
  **3.30.0f**; the guide/tips are checked against 3.30, but a PoE1 item/mod
  data refresh is a separate future pass (needs a 3.30 client export + PoB/
  community data), not part of this PoE2 1.0.0c update.
