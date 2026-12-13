import fs from 'node:fs';

const step = (title, extra = {}) => ({ title, ...extra });
const zone = (name, guide = []) => ({ name, objectives: [], guide });
const town = (name) => zone(name, []);

const acts = [
  {
    id: 'act1',
    name: 'Act 1',
    town: 'Clearfell Encampment',
    zones: [
      town('Clearfell Encampment'),
      zone('The Riverbank', [
        step('Kill The Bloated Miller'),
        step('Take the opening skill and support gems')
      ]),
      zone('Clearfell', [
        step('Activate the waypoint'),
        step('Kill Beira of the Rotten Pack — +10% Cold Resistance', { rewardText: '+10% Cold Resistance' }),
        step('Take the Head of the Winter Wolf back to camp')
      ]),
      zone('Mud Burrow', [step('Kill The Devourer'), step('Continue to The Grelwood')]),
      zone('The Grelwood', [step('Activate the waypoint'), step('Kill The Brambleghast')]),
      zone('The Red Vale', [step('Activate the waypoint'), step('Kill The Rust King')]),
      zone('The Grim Tangle', [
        step('Activate the waypoint'),
        step('Kill The Rotten Druid'),
        step('Continue to the Cemetery of the Eternals')
      ]),
      zone('Cemetery of the Eternals', [
        step('Activate the waypoint'),
        step('Kill Lachlann of Endless Lament'),
        step('Open the routes to the two tombs')
      ]),
      zone('Mausoleum of the Praetor', [
        step('Activate the waypoint'),
        step('Kill Draven, the Eternal Praetor'),
        step('Complete the Praetor / Consort chain')
      ]),
      zone('Tomb of the Consort', [step('Activate the waypoint'), step('Kill Asinia, the Praetor’s Consort')]),
      zone('Hunting Grounds', [
        step('Activate the waypoint'),
        step('Kill The Crowbell'),
        step('Use the Book of Specialisation — +2 Weapon Set points', {
          rewardText: '+2 Weapon Set passive points'
        })
      ]),
      zone('Freythorn', [
        step('Activate the waypoint'),
        step('Complete the Ominous Altars'),
        step('Kill The King in the Mists'),
        step('Use the Gembloom Skull — +30 Spirit', { rewardText: '+30 maximum Spirit' })
      ]),
      zone('Ogham Farmlands', [
        step('Activate the waypoint'),
        step('Find Una’s Lute'),
        step('Return the lute to Una — +2 Weapon Set points', {
          rewardText: '+2 Weapon Set passive points'
        })
      ]),
      zone('Lost Catacombs', [
        step('Optional side area — check the route from Ogham Farmlands'),
        step('Check for quest objects and chests; verify the 1.0 reward in game')
      ]),
      zone('Ogham Village', [
        step('Activate the waypoint'),
        step('Kill The Executioner'),
        step('Find Renly’s tools and unlock the Salvaging Bench', { rewardText: 'Salvaging Bench' })
      ]),
      zone('The Manor Ramparts', [step('Activate the waypoint'), step('Clear the route to Ogham Manor')]),
      zone('Root Hollow', [
        step('Optional sub-area — check the route while approaching the manor'),
        step('Verify the 1.0 quest connection in game')
      ]),
      zone('Ogham Manor', [
        step('Activate the waypoint'),
        step('Kill Candlemass, the Living Rite'),
        step('Use Candlemass’ Essence — +20 maximum Life', { rewardText: '+20 maximum Life' }),
        step('Kill Count Geonor to finish Act 1')
      ])
    ]
  },
  {
    id: 'act2',
    name: 'Act 2',
    town: 'The Ardura Caravan',
    zones: [
      town('The Ardura Caravan'),
      zone('Vastiri Outskirts', [
        step('Activate the waypoint'),
        step('Complete Earning Passage'),
        step('Kill Rathbreaker'),
        step('Return to the caravan')
      ]),
      zone('Mawdun Quarry', [step('Activate the waypoint'), step('Continue into Mawdun Mine')]),
      zone('Mawdun Mine', [step('Kill Rudja, the Dread Engineer')]),
      zone('Traitor’s Passage', [
        step('Activate the waypoint'),
        step('Kill Balbala, the Traitor'),
        step('Take Balbala’s Barya — keep it for the Trial of the Sekhemas')
      ]),
      zone('The Halani Gates', [
        step('Activate the waypoint'),
        step('Help Sekhema Asala open the gates'),
        step('Kill Jamanra, the Risen King')
      ]),
      zone('Keth', [
        step('Activate the waypoint'),
        step('Kill Kabala, Constrictor Queen'),
        step('Take the Kabala Clan Relic — +2 Weapon Set points', {
          rewardText: '+2 Weapon Set passive points'
        })
      ]),
      zone('The Lost City', [step('Activate the waypoint'), step('Find the route to Buried Shrines')]),
      zone('Buried Shrines', [
        step('Activate the waypoint'),
        step('Kill Azarian, the Forsaken Son'),
        step('Complete the Water Goddess sequence and take the Essence of Water')
      ]),
      zone('Mastodon Badlands', [
        step('Activate the waypoint'),
        step('Follow A Theft of Ivory toward the Bone Pits')
      ]),
      zone('The Bone Pits', [
        step('Activate the waypoint'),
        step('Kill Ekbab, Ancient Steed and Iktab, the Deathlord'),
        step('Take the Mastodon Tusks and Sun Clan Relic')
      ]),
      zone('Lightless Passage', [
        step('Optional Abyss side area'),
        step('Check the Vessel of Kulemak encounter; attempt only when ready')
      ]),
      zone('Well of Souls', [step('Optional Abyss side area — check the encounter and loot')]),
      zone('Valley of the Titans', [
        step('Activate the waypoint'),
        step('Complete A Crown of Stone'),
        step('Place the Kabala and Sun relics at the altar'),
        step('Choose +1 Charm Slot and a charm bonus', {
          rewardText: '+1 Charm Slot and one charm bonus'
        })
      ]),
      zone('The Titan Grotto', [
        step('Kill Zalmarath, the Colossus'),
        step('Take the Flame Ruby')
      ]),
      zone('Trial of the Sekhemas', [
        step('Place Balbala’s Barya at the Relic Altar'),
        step('Complete the trial rooms'),
        step('Kill Rattlecage, the Earthbreaker'),
        step('Use the Altar of Ascendancy and choose your Ascendancy', {
          rewardText: 'First Ascendancy and points'
        })
      ]),
      zone('Deshar', [
        step('Activate the waypoint'),
        step('Complete Tradition’s Toll and find the Final Letter'),
        step('Return it to Shambrin — +2 Weapon Set points', {
          rewardText: '+2 Weapon Set passive points'
        })
      ]),
      zone('Path of Mourning', [step('Activate the waypoint'), step('Follow the route to the Spires of Deshar')]),
      zone('The Spires of Deshar', [
        step('Activate the waypoint'),
        step('Kill Tor Gul, the Defiler'),
        step('Click the Sisters of Garukhan shrine — +10% Lightning Resistance', {
          rewardText: '+10% Lightning Resistance'
        })
      ]),
      zone('The Dreadnought', [
        step('Confirm all three Horn components are collected'),
        step('Rebuild the Horn of the Vastiri'),
        step('Sound the Horn and fight through the Dreadnought'),
        step('Kill Jamanra, the Abomination'),
        step('Take the Burning Heart — +10% Fire Resistance in pre-1.0 data; verify 1.0', {
          rewardText: '+10% Fire Resistance (verify in 1.0)'
        })
      ])
    ]
  },
  {
    id: 'act3',
    name: 'Act 3',
    town: 'Ziggurat Encampment',
    zones: [
      town('Ziggurat Encampment'),
      zone('Sandswept Marsh', [
        step('Kill Rootdredge'),
        step('Check the Orok Campfire basket for a Lesser Jeweller’s Orb')
      ]),
      zone('Jungle Ruins', [
        step('Activate the waypoint'),
        step('Kill Mighty Silverfist — +2 Weapon Set points', {
          rewardText: '+2 Weapon Set passive points'
        })
      ]),
      zone('Infested Barrens', [step('Activate the waypoint'), step('Find the route to the Chimeral Wetlands')]),
      zone('The Venom Crypts', [
        step('Find the Corpse-snake Venom'),
        step('Return it to Servi in the Ziggurat Encampment'),
        step('Choose Venom Draught: Stone, The Veil or Clarity', {
          rewardText: 'Permanent Venom Draught choice'
        })
      ]),
      zone('Chimeral Wetlands', [step('Activate the waypoint'), step('Kill Xyclucian, the Chimera')]),
      zone('Jiquani’s Machinarium', [
        step('Activate the waypoint'),
        step('Kill Blackjaw, the Remnant'),
        step('Use The Flame Core — +10% Fire Resistance', { rewardText: '+10% Fire Resistance' })
      ]),
      zone('Jiquani’s Sanctum', [
        step('Activate the waypoint'),
        step('Complete the Vaal machinery / soul-core objective'),
        step('Kill Zicoatl, Warden of the Core')
      ]),
      zone('The Temple of Chaos', [
        step('Enter the Trial of Chaos'),
        step('Complete the trial bosses: Uxmal, Chetza, Bahlak, Trialmaster'),
        step('Use the Ascendancy altar when ready', { rewardText: 'Ascendancy progression' })
      ]),
      zone('The Matlan Waterways', [
        step('Activate the waypoint'),
        step('Complete the pressure-pad mechanism'),
        step('Open the waterway route')
      ]),
      zone('The Azak Bog', [
        step('Activate the waypoint'),
        step('Kill Ignagduk, the Bog Witch'),
        step('Use the Gemrot Skull — +30 Spirit', { rewardText: '+30 maximum Spirit' })
      ]),
      zone('The Drowned City', [step('Activate the waypoint'), step('Complete the main route and find the exit')]),
      zone('The Molten Vault', [
        step('Activate the waypoint'),
        step('Kill Mektul, the Forgemaster'),
        step('Unlock the Reforging Bench', { rewardText: 'Reforging Bench' })
      ]),
      zone('Apex of Filth', [step('Activate the waypoint'), step('Kill The Queen of Filth')]),
      zone('Temple of Kopec', [step('Activate the waypoint'), step('Kill Ketzuli, High Priest of the Sun')]),
      zone('Utzaal', [step('Activate the waypoint'), step('Kill Viper Napuatzi')]),
      zone('Aggorat', [
        step('Activate the waypoint'),
        step('Get the Sacrificial Heart and keep the Sacrificial Dagger'),
        step('Sacrifice the heart at the ritual altar — +2 Weapon Set points', {
          rewardText: '+2 Weapon Set passive points'
        })
      ]),
      zone('The Black Chambers', [
        step('Activate the waypoint'),
        step('Kill Doryani, Royal Thaumaturge'),
        step('Finish the Act 3 story')
      ])
    ]
  },
  {
    id: 'act4',
    name: 'Act 4',
    town: 'Kingsmarch',
    zones: [
      town('Kingsmarch'),
      zone('Isle of Kin', [
        step('Sail from Kingsmarch'),
        step('Kill The Blind Beast'),
        step('Complete The Blind Beast and take the Sulphite Potion — +10% Lightning Resistance', {
          rewardText: '+10% Lightning Resistance'
        }),
        step('Check the Flayed Sailor for a Torn Map Piece'),
        step('Check the Beast Pen and Fossilised Formation for optional rewards')
      ]),
      zone('Volcanic Warrens', [
        step('Kill Krutog, Lord of Kin'),
        step('Check the Volcanic Nest and the two rare volcanic golems')
      ]),
      zone('Shrike Island', [
        step('Activate the waypoint'),
        step('Kill Scourge of the Skies'),
        step('Complete the island quest and collect the Third Edict piece')
      ]),
      zone('Whakapanu Island', [
        step('Activate the waypoint'),
        step('Kill Great White One in the Sharkpit'),
        step('Give the Shark Fin to Kaimana; choose Kaom’s or Rakiata’s Lesson', {
          rewardText: 'Permanent defensive choice'
        }),
        step('Check Crabshell Cavern and the Petrified Pirate')
      ]),
      zone('Singing Caverns', [
        step('Kill Diamora, Song of Death'),
        step('Free Matiki and unlock the Eye of Hinekora'),
        step('Check the Beckoning Clam and the Humming Pearl')
      ]),
      zone('Kedge Bay', [
        step('Activate the waypoint'),
        step('Check the Dead Man’s Chest and Abandoned Ship'),
        step('Continue to Journey’s End')
      ]),
      zone('Journey’s End', [
        step('Kill Captain Hartlin'),
        step('Take the Verisium Ingots and craft Verisium Spikes in Kingsmarch'),
        step('Free Freya Hartlin at the Karui Totems'),
        step('Kill Omniphobia, Fear Manifest — +2 Weapon Set points', {
          rewardText: '+2 Weapon Set passive points'
        })
      ]),
      zone('Abandoned Prison', [
        step('Activate the waypoint'),
        step('Find the Chapel and interact with the Goddess of Justice'),
        step('Choose +30% Life Flask or Mana Flask Recovery', {
          rewardText: 'Permanent flask recovery choice'
        }),
        step('Open the Fortified Door to Solitary Confinement')
      ]),
      zone('Solitary Confinement', [
        step('Activate the waypoint'),
        step('Kill The Prisoner'),
        step('Complete the prison quest chain')
      ]),
      zone('Eye of Hinekora', [
        step('Activate the waypoint'),
        step('Complete the Eye / Hinekora story objective')
      ]),
      zone('Halls of the Dead', [
        step('Complete the Trial of the Ancestors / tattoo steps'),
        step('Kill Yama the White if required by the quest'),
        step('Claim the tattoo choices and Navali’s Rest — +5% maximum Mana', {
          rewardText: 'Tattoo choices; +5% maximum Mana (verify in 1.0)'
        })
      ]),
      zone('Trial of the Ancestors', [
        step('Complete the trial objectives and claim the tattoo rewards'),
        step('Confirm the Weapon Set point reward in the quest UI')
      ]),
      zone('Arastas', [step('Activate the waypoint'), step('Kill Torvian, Hand of the Saviour')]),
      zone('Ngakanu', [step('Activate the waypoint'), step('Complete the main quest objective')]),
      zone('Heart of the Tribe', [
        step('Kill Tavakai, the Chieftain'),
        step('Complete the Fate of the Vaal / Temple Console objective'),
        step('Return to Kingsmarch and claim the Siege of Oriath reward if available', {
          rewardText: 'Book of Specialisation (verify 1.0 placement)'
        })
      ]),
      zone('Plunder’s Point', [step('Optional island — explore and check the quest objective')]),
      zone('Isle of Decay', [step('Optional island — explore and check the quest objective')]),
      zone('Brinerot Cove', [step('Optional island — explore and check the quest objective')])
    ]
  }
];

const data = {
  schemaVersion: 2,
  game: 'poe2',
  dataVersion: '1.0-guide-acts1-4',
  league: null,
  verified: false,
  updated: '2026-12-11',
  notes:
    'Acts 1-4 area guidance adapted from a pre-1.0 / 0.5.5-era community guide. ' +
    'This is informational guidance, not completion tracking. Verify 1.0 changes in the live game. ' +
    'Acts 5-6 are intentionally absent until reliable data is available.',
  provenance: {
    source: 'poe2_campaign_area_guide_acts_1-4.md',
    basis: 'pre-1.0 / 0.5.5-era area guide',
    verifiedIn1_0: false,
    acts5And6: 'pending reliable data'
  },
  acts
};

// A reward already carried on the title would otherwise appear twice when the
// UI joins title and rewardText with a middle dot.
for (const act of data.acts) {
  for (const area of act.zones) {
    for (const entry of area.guide) {
      if (entry.rewardText) entry.title = entry.title.replace(/\s+—\s+.*$/u, '');
    }
  }
}

fs.writeFileSync('data/poe2-campaign.json', `${JSON.stringify(data, null, 2)}\n`);
console.log(`wrote ${acts.length} acts, ${acts.reduce((n, act) => n + act.zones.length, 0)} zones`);
