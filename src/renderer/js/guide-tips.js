// Campaign leveling tips shown alongside the area guide. Kept data-only so the
// feed, tests and audits can read the same facts.
// Sources are listed in docs/POE1-OVERLAY-AUDIT.md (PoE1: poewiki, Mobalytics,
// Exile-Leveling; PoE2: poe2wiki, OutputLag 1.0 guides, Maxroll, Mobalytics).

export const POE1_LEVELING_TIPS = {
  badge: 'PoE 1',
  subtitle: '3.30-era reminders from the community guides — check your character sheet and quest log for the real state.',
  groups: [
    {
      label: 'Bandits & passive points',
      items: [
        '22 Book of Skill quests = 23 points. Kill all three bandits (Eramir) = 24; saving one bandit (Alira, Oak or Kraityn) = 23. Check /passives to audit.',
        '3.25+ bandit rewards: Alira +15% all res · Oak +40 life · Kraityn 8% movement speed · kill all = +1 skill point from Eramir.',
        'Change a bandit choice later for 20 Orbs of Regret + a matching bandit amulet.',
        'Through Sacred Ground (Act 2 Crypt Level 2) = +1 skill point + 2 respec points.'
      ]
    },
    {
      label: 'Trials & Labyrinth',
      items: [
        '12 campaign trials: Act 1 ×1, Act 2 ×2, Act 3 ×3 (Normal); Act 6 ×1, Act 7 ×2 (Cruel); Act 8 ×1, Act 9 ×1, Act 10 ×1 (Merciless).',
        'Trials are once per league; Labyrinth runs are per character. Run Normal after Act 3/4, Cruel after Act 7, and Merciless before Act 10 Kitava.',
        'Campaign labs give 6 of your 8 ascendancy points; the Eternal Labyrinth gives the last 2.',
        'Rough readiness: Normal ~28–35 and 800+ life; Cruel ~50–55 and 1.8–2.1k life; Merciless ~65–70 and 2.5–3k life with 75% elemental res.',
        'Izaro: sidestep slams, clear adds before they buff him, click Darkshrines, and remember you cannot re-enter after leaving.'
      ]
    },
    {
      label: 'Resistances & XP pacing',
      items: [
        'Act 5 Kitava applies −30% all elemental res; Act 10 Kitava applies another −30% (−60% total). Cap at 75% before maps.',
        'Kill blue packs on the path; skip off-path white mobs. Blood Aqueduct is the classic 58–62 catch-up spot; aim for about level 70 before Act 10 Kitava.',
        'Safe XP rule: area level ≈ 3 + character level / 16. Do not over-clear an area just to finish it.'
      ]
    },
    {
      label: 'Vendor recipes & gems',
      items: [
        'Movement speed boots: Normal Boots + Quicksilver Flask + Orb of Augmentation = 10% MS; magic boots + Quicksilver + Augment adds +5% (caps at 30%).',
        'Resistance ring: Iron Ring + red/blue/green gem = Ruby/Sapphire/Topaz Ring. 4-link at ilvl 25; 5-link at ilvl 35.',
        'Siosa in the Act 3 Library sells the Act 1–3 quest gems; Lilly Roth in Act 6 Lioneye\'s Watch sells all purchasable gems.',
        'Vendors refresh each level-up — check for better bases, flasks and links while leveling.'
      ]
    }
  ]
};

export const POE2_LEVELING_TIPS = {
  badge: 'PoE 2',
  subtitle: '1.0 campaign reminders — check your in-zone character sheet for the real values.',
  groups: [
    {
      label: 'Resistances & level gates',
      items: [
        'Resistance penalties by act: Act 1 0% · Act 2 −10% · Act 3 −20% · Act 4 −30% · Act 5 −40% throughout · Act 6 −50% · endgame −60%.',
        'At 50% resistance you take double the damage you take at 75%. Aim for positive all res in Act 2, 50%+ in Act 3, push 75% in Act 4, cap Lightning and Fire for Lumerius (both hit in phase 2; Fire also drives the Scorching Blast burn), and cap all three for The Beast.',
        'Gem level gates: 5@14, 7@22, 9@31, 11@41, 12@46, 13@52, 14@58, 15@64. Do not level a gem you cannot meet the attribute requirements for.',
        'Drop gates: Uncut Support Gem tiers L2–L5 start at area levels 16/33/45/55; Uncut Skill and Spirit Gems L15+ start at area level 62 (late Act 6 / endgame).',
        'Kill blue packs on the path and skip off-path white mobs — full-clearing slows leveling. 1.0 raised campaign XP, so underlevelling is rare; check vendors every level-up.'
      ]
    },
    {
      label: 'Weapons, flasks, charms & Spirit',
      items: [
        'Attack skills scale mainly from weapon damage; spells scale from gem level. Upgrade weapon bases around levels 5, 10–11, 16, 33 and 46, and again in Act 5.',
        'Flasks upgrade at 4/10/16/23/30/40/50/60; refill at checkpoints and never swap flasks mid-fight — the new flask starts empty.',
        'Charms auto-trigger (up to 6 slots in 1.0; the campaign grants only the Act 2 +1 slot) and refill at checkpoints. Ruby/Sapphire/Topaz charms give a short resistance buffer, not capped res. Free charms: Finn after Freythorn (Ruby/Sapphire/Topaz) and Ignagduk in Azak Bog (Thawing/Staunching/Antidote/Dousing/Grounding).',
        'Spirit: three skulls give +30/+30/+40 at Freythorn (Act 1; L4 Uncut Spirit Gem), Azak Bog (Act 3; L10) and Blighted Crypt (Act 5; L14), each with an Uncut Spirit Gem. Sceptres have 100 base Spirit.'
      ]
    },
    {
      label: 'Passive & weapon set points',
      items: [
        'Weapon Set points: the campaign gives 24 (12 rewards × 2 — listed under Act rewards). Each weapon set can allocate them differently, but they convert regular passive points rather than adding extra: you need unallocated regular points, and keystones/jewel sockets cannot be weapon-set specific.',
        'Master at Arms (Duelist): Manifold Master adds Weapon Set III and converts 6 more regular points; Olroth\'s Boon (rare 10-rune Verisium Remnant) grants 1 more. 1.0.0b Hotfix 2 fixed WS III passives not working or unallocating — restart the client after patching and reallocate if a set looks wrong.'
      ]
    },
    {
      label: 'Trials & ascendancy',
      items: [
        'Points 1–2: Trial of the Sekhemas floor 1 with Balbala\'s Barya (Act 2). Points 3–4: Act 3 four-round Trial of Chaos or a 2-floor Barya. Points 5–6: 3-floor Barya / 10-round Ultimatum. Points 7–8: endgame.',
        'Sekhemas: Honour = Life + Energy Shield (+Ward); reaching 0 ends the run. Slot relics, stack Honour Resistance (cap 75%), and skip Gauntlets/Hourglasses and purple Affliction rooms on your first run.',
        'Embrace the Night (Nightguard) does not reduce Honour loss — Honour is lost before Nightguard, and 1.0.0b fixed the old bug that let it block Honour loss. Do not build a Sekhemas run around it.',
        'Chaos: avoid Reduced Resistances, Deadly Monsters, Enraged Bosses, Reduced Recovery and Drought on an ascension run. Trust the token tooltip for how many points it grants.',
        'Trial of the Ancestors (Act 4) is an optional 2-point side quest for the Tattoo of Hinekora — not an Ascendancy trial. Acts 4–6 add no Ascendancy trial.'
      ]
    },
    {
      label: 'Crafting, vendors & loot',
      items: [
        'PoE2 has no PoE1-style vendor recipes. Vendors refresh on level-up; disenchant magic/rare gear for shards and salvage quality/socketed gear for Artificer\'s Shards (socketed runes are destroyed).',
        'Use transmutes, augments, essences, regals, exalts, runes and whetstones while leveling — do not hoard everything for endgame.',
        'Forgemaster\'s Bench (Act 3): trade 3 items of the same base/rarity for 1, including 3 Waystones for the next tier. Open strongboxes before bosses.',
        'Act 4: Plunder\'s Point (four map pieces → Dannig → Makoru) unlocks Runeforging / the Verisium Anvil (GGG is adding Runeforging outcomes for reworked and new uniques). The Hideaway (Act 5) has Salvage and Forgemaster\'s Benches plus the Hooded One for identify, gold respec and gem reshape.'
      ]
    },
    {
      label: 'Act rewards to grab',
      items: [
        'Act 1: Beira +10% cold · Candlemass +20 max Life · Crowbell +2 Weapon Set points · The Lost Lute (Ogham Farmlands) +2 Weapon Set points · Freythorn: +30 Spirit + L4 Uncut Spirit Gem, plus Finn\'s rewards: Vagrant\'s Brew (+10 max Life) and a Ruby/Sapphire/Topaz Charm.',
        'Act 2: Garukhan +10% lightning · Kabala (Keth) +2 Weapon Set points · Fallen Dekhara / Tradition\'s Toll (Deshar) +2 Weapon Set points · both clan relics: +1 Charm Slot and a charm bonus choice · Balbala\'s Barya unlocks Sekhemas.',
        'Act 3: Blackjaw +10% fire · Ignagduk +30 Spirit + L10 Uncut Spirit Gem + a charm choice · Silverfist +2 Weapon Set points · Sacrificial Heart +2 Weapon Set points (drops in Utzaal/Aggorat; sacrifice at the Aggorat altar) · Venom Crypts choice · Trial of Chaos for points 3–4.',
        'Act 4: free Matiki in Volcanic Warrens for Eye of Hinekora · Blind Beast Sulphite Potion +10% lightning · three Halls tattoos · +5% Mana at Navali\'s Rest · Shark Fin: Kaom\'s or Rakiata\'s Lesson; no Spirit or Charm Slot in Act 4.',
        'Act 4 points: 4 Weapon Set points — Mist-shrouded Tome (Kedge Bay/Journey\'s End) and Tattoo of Hinekora (Trial of the Ancestors).',
        'Act 5: +40 Spirit and a level 14 Uncut Spirit Gem (Gemcrust Skull) plus a level 14 Uncut Skill Gem from Blighted Crypt; +5% Life from Elwynian after the Cisterns Waterwheel.',
        'Act 5 points: 4 Weapon Set points — Thrax (The Grand Arena; turn Veronica in at The Hideaway) and Armando (Den of Pleasure, also 5 Rogue\'s Markers). Slums has no waypoint; the Den branches off Fallen Estates or The Undercroft; Lumerius is the campaign wall — cap Lightning and Fire first (GGG announced clearer Cannon-Fire telegraphs on 2026-12-16).',
        'Act 6: Oriana +2 Weapon Set points · The Beast in Nexus of Nightmare +2 Weapon Set points · first Waystone from Doryani in The Ziggurat Refuge. Re-check res for the −60% endgame penalty.',
        'Permanent choice stats (A2–A3): Ancient Vows = +1 Charm Slot plus +30% Charm Charges gained or +30% Charm Effect Duration (changeable at the Valley of the Titans statue or a respec); Venom Crypts (Servi, Ziggurat Encampment) = +25% Stun Threshold, +30% Elemental Ailment Threshold or +25% Mana Regeneration Rate (changeable at a respec).',
        'Permanent choice stats (A4): Kaom\'s Lesson = +30% Armour, Evasion and Energy Shield; Rakiata\'s Lesson = 15% of Armour also applies to Elemental Damage, Deflection equal to 12% of Evasion, 12% faster ES recharge; Goddess of Justice = +30% flask Life or Mana recovery.'
      ]
    }
  ]
};

// Compact per-act fallback shown when a leveling zone has no zone-specific
// steps (e.g. PoE2 side areas, or a zone missing from the guide data).
export const POE1_ACT_TIPS = {
  1: [
    'Trial 1 is in The Lower Prison; A Dirty Job (The Fetid Pool) gives +2 respec points.',
    'Dweller of the Deep and The Marooned Mariner each give +1 passive point. Grab a Quicksilver Flask from The Den in Act 2.'
  ],
  2: [
    'Trials 2–3: The Chamber of Sins Level 2 and The Crypt Level 1.',
    'Bandits: Alira +15% all res · Oak +40 life · Kraityn 8% movement speed · Eramir (kill all) +1 point.',
    'Through Sacred Ground (Crypt Level 2) gives +1 skill point and +2 respec points.'
  ],
  3: [
    'Trials 4–6: The Crematorium, The Catacombs and The Imperial Gardens. Run Normal Lab after them.',
    'Siosa in The Library sells Act 1–3 quest gems; finish the four Golden Pages first.',
    'Piety’s Pets and Victario’s Secrets each give +1 passive point.'
  ],
  4: [
    'Normal Lab should be comfortable now; keep elemental resistances capped.',
    'Pick up gem rewards and finish the Act 4 quests before Kitava in Act 5.'
  ],
  5: [
    'Kitava’s first kill applies −30% all elemental resistances. Fix resistances immediately after.',
    'Turn in the Act 5 skill-point and respec quests; The Reliquary’s Kitava’s Torments gives +1 point and +2 respec.'
  ],
  6: [
    'Cruel Trial 1 is in The Lower Prison; run Cruel Lab after Act 7’s trials.',
    'Lilly Roth in Lioneye’s Watch sells all purchasable gems.'
  ],
  7: [
    'Cruel Trials 2–3: The Crypt and The Chamber of Sins Level 2; then run Cruel Lab.',
    'Keep resistances capped and upgrade flasks/links before Act 8.'
  ],
  8: [
    'Merciless Trial 1 is in The Bath House.',
    'Resistances are still only −30% until Act 10; use the downtime to prepare.'
  ],
  9: [
    'Merciless Trial 2 is in The Tunnel.',
    'The Blood Aqueduct is the classic 58–62 leveling spot; aim for about level 70 before Act 10 Kitava.'
  ],
  10: [
    'Merciless Trial 3 is in The Ossuary; run Merciless Lab before Kitava.',
    'After Kitava resistances are −60% total. Aim for 23 passive points (24 if all bandits killed) and check /passives.'
  ]
};

export const POE2_ACT_TIPS = {
  1: [
    'Claim Renly’s gem and the Abandoned Stash; Devourer, Beira (+10% cold), Candlemass (+20 max Life), Crowbell (+2 Weapon Set points), Freythorn (+30 Spirit, L4 Uncut Spirit Gem, Finn\'s +10 max Life brew and a free charm) and The Lost Lute (+2 Weapon Set points).',
    'Get cold resistance/Sapphire Charm for Geonor; the Executioner’s red overhead slam is mostly fire.'
  ],
  2: [
    '−10% resistance. Check vendors for a level 16 weapon base and Grand flasks; Kabala (Keth) and Fallen Dekhara (Deshar) each give +2 Weapon Set points. Both Clan Relics complete Ancient Vows: +1 Charm Slot plus +30% Charm Charges gained or +30% Charm Effect Duration.',
    'Garukhan gives +10% lightning; Balbala’s Barya unlocks the Trial of the Sekhemas. Use a Ruby Charm for fire bosses. Embrace the Night (Nightguard) does not prevent Honour loss.'
  ],
  3: [
    '−20% resistance; aim for 50%+ all res. Silverfist +2 Weapon Set points, Blackjaw +10% fire, Ignagduk +30 Spirit + L10 Uncut Spirit Gem + a charm choice, Sacrificial Heart +2 Weapon Set points (drops in Utzaal/Aggorat; use the Sacrificial Dagger at the Aggorat altar).',
    'Run the four-round Trial of Chaos for ascendancy points 3–4. Mektul is a four-minute fire DPS check; upgrade around level 33. Venom Crypts: Servi\'s Venom Draught gives 25% Stun Threshold, 30% Elemental Ailment Threshold or 25% Mana Regeneration Rate.'
  ],
  4: [
    '−30% resistance. Outer islands start at 46 and scale +1 per other island cleared (max +5); free Matiki in Volcanic Warrens to unlock optional Eye of Hinekora.',
    'Weapon pieces: Singing Caverns, Shrike Island and Solitary Confinement. Grab the Blind Beast Sulphite Potion (+10% lightning), three Halls tattoos and +5% Mana at Navali\'s Rest. Shark Fin: Kaom\'s Lesson (+30% Armour, Evasion and ES) or Rakiata\'s Lesson (15% of Armour also applies to Elemental Damage, Deflection = 12% of Evasion, 12% faster ES recharge).',
    '4 Weapon Set points: Mist-shrouded Tome (Kedge Bay/Journey\'s End) and Tattoo of Hinekora (Trial of the Ancestors). Push all three resistances toward 75% before Act 5; upgrade your weapon around level 46.'
  ],
  5: [
    '−40% resistance throughout Act 5 — no late −50% step (Act 6 is −50%, endgame −60%).',
    'Turn in the Mysterious Vial to Elwynian (+5% Life) after the Cisterns Waterwheel; Thrax (The Grand Arena; turn Veronica in at The Hideaway) and Armando (Den of Pleasure) each give a Book of Specialisation (+2 Weapon Set points). Slums has no waypoint; the Den branches off Fallen Estates or The Undercroft.',
    'Blighted Crypt: Gemcrust Skull (+40 Spirit, level 14 Spirit Gem) and Elwynian\'s level 14 Skill Gem. Cap Lightning and Fire before Lumerius (Fire also drives the Scorching Blast burn); physical slams cannot be blocked. 1.0.0b retargeted the supporting fire; GGG announced clearer Cannon-Fire telegraphs on 2026-12-16.'
  ],
  6: [
    '−50% resistance. Clear the three dreams, defeat Oriana (+2 Weapon Set points) and The Beast in Nexus of Nightmare (+2 Weapon Set points).',
    'Domain of the Beast is only the transition (Loose Membrane) — no Beast, points or Waystone there. Stack Life/armour for the mostly physical Beast but cap all res for phase 2.',
    'First Waystone: talk to Doryani in The Ziggurat Refuge after the campaign. Re-check res for the −60% endgame penalty.'
  ]
};

export function actQuickTips(game, actId) {
  const number = Number(String(actId || '').replace(/^act/i, ''));
  const table = game === 'poe2' ? POE2_ACT_TIPS : POE1_ACT_TIPS;
  return Array.isArray(table[number]) ? table[number] : [];
}
