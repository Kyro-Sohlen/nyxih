'use strict';

/**
 * Curated Services posting catalog: carry targets, trial point runs and
 * currency definitions. Boss/trial values are human labels stored in
 * `details.target`; currencies carry trade-static lookup names so the icon
 * resolver follows GGG's naming instead of duplicating it.
 */

const BOSS_GROUPS = {
  poe2: [
    {
      group: 'Pinnacle & endgame bosses',
      options: [
        'Arbiter of Divinity',
        'Arbiter of Ash',
        'Xesht, We That Are One',
        'Tangmazu, the Raven Trickster',
        'The Bodach',
        'The Vessel of Kulemak',
        'Atziri, Queen of the Vaal',
        'The Trialmaster',
        'Zarokh, the Temporal',
        'The King in the Mists',
        'Olroth, Origin of the Fall'
      ]
    },
    {
      group: 'Campaign bosses',
      options: [
        'Count Geonor',
        'The Devourer',
        'The Brambleghast',
        'The Rust King',
        'Beira of the Rotten Pack',
        'The Rotten Druid',
        'Lachlann of Endless Lament',
        'The Crowbell',
        'Candlemass, the Living Rite',
        'Draven, the Eternal Praetor',
        'The Executioner',
        'Jamanra, the Abomination',
        'Jamanra, the Risen King',
        'Rathbreaker',
        'Balbala the Traitor',
        'Zalmarath, the Colossus',
        'Tor Gul, the Defiler',
        'Kabala, Constrictor Queen',
        'Doryani, Royal Thaumaturge',
        "Doryani's Triumph",
        'The Mighty Silverfist',
        'Xyclucian, the Chimera',
        'Ignagduk, the Bog Witch',
        'Black Jaw, the Remnant',
        'Zicoatl, Warden of the Core',
        'Ketzuli, High Priest of the Sun',
        'The Queen of Filth',
        'Viper Napuatzi',
        'Tavakai, the Chieftain',
        'The Great White One',
        'Diamora, Song of Death',
        'Yama, the White',
        'Lady Elswyth and Thane Wulfric',
        'Azmadi, the Faridun Prince',
        'Zelina and Zolin',
        'Oswin, the Dread Warden',
        'Elzarah, the Cobra Lord',
        'Vornas, the Fell Flame',
        'Lythara, the Wayward Spear',
        'Rakkar, the Frozen Talon',
        'Stormgore, the Guardian'
      ]
    }
  ],
  poe1: [
    {
      group: 'Pinnacle & endgame bosses',
      options: [
        'The Maven',
        'Uber Maven',
        'Sirus, Awakener of Worlds',
        'Uber Sirus',
        'The Searing Exarch',
        'The Eater of Worlds',
        'The Shaper',
        'The Elder',
        'Uber Elder',
        'Uber Uber Elder',
        'Uber Shaper',
        'Atziri, Queen of the Vaal',
        'Uber Atziri',
        'Mastermind (Catarina)',
        'The Vaal Omnitect',
        'Uber Lab (Eternal Labyrinth)',
        'The Black Barya (Saresh, of the Weeping Black)',
        'Zorath, Vile Assembled'
      ]
    },
    {
      group: 'Campaign bosses',
      options: [
        'Merveil, the Siren',
        'Vaal Oversoul',
        'Dominus, Ascendant',
        'Malachai, The Nightmare',
        'Kitava, the Insatiable',
        'The Brine King',
        'Arakaali, Spinner of Shadows',
        'Lunaris, Eternal Moon',
        'Solaris, Eternal Sun',
        'The Depraved Trinity'
      ]
    }
  ]
};

const TRIAL_GROUPS = {
  poe2: [
    {
      group: 'Trial of the Sekhemas',
      options: [
        'Trial of the Sekhemas — 1st & 2nd points (floor 1)',
        'Trial of the Sekhemas — 3rd & 4th points (floor 2)',
        'Trial of the Sekhemas — 5th & 6th points (floor 3)',
        'Trial of the Sekhemas — 7th & 8th points (floor 4)',
        'Trial of the Sekhemas — all 8 points (full run)'
      ]
    },
    {
      group: 'Trial of Chaos',
      options: [
        'Trial of Chaos — 1st & 2nd points (7+ trials)',
        'Trial of Chaos — 3rd & 4th points (full 10 trials)',
        'Trial of Chaos — 5th & 6th points (10+ trials)',
        'Trial of Chaos — 7th & 8th points (Trialmaster)',
        'Trial of Chaos — all 8 points (Trialmaster run)'
      ]
    }
  ],
  poe1: [
    {
      group: 'The Labyrinth',
      options: [
        'The Labyrinth — 1st & 2nd points (Normal)',
        'The Labyrinth — 3rd & 4th points (Cruel)',
        'The Labyrinth — 5th & 6th points (Merciless)',
        'The Labyrinth — 7th & 8th points (Eternal)',
        'The Labyrinth — all 8 points (full run)',
        'Uber Lab — 7th & 8th points (Eternal)'
      ]
    }
  ]
};

/**
 * `label` is what the UI shows and what goes into whisper summaries.
 * `lookup` lists trade-static item names (first match wins) used only to
 * resolve the currency icon for each game.
 */
const CURRENCY_DEFS = [
  { code: 'free', label: 'Free', lookup: [] },
  { code: 'chaos', label: 'Chaos', lookup: ['Chaos Orb'] },
  { code: 'divine', label: 'Divine', lookup: ['Divine Orb'] },
  { code: 'exalted', label: 'Exalted', lookup: ['Exalted Orb'] },
  { code: 'mirror', label: 'Mirror', lookup: ['Mirror of Kalandra'] },
  { code: 'alch', label: 'Alchemy', lookup: ['Orb of Alchemy'] },
  { code: 'vaal', label: 'Vaal', lookup: ['Vaal Orb'] },
  { code: 'regal', label: 'Regal', lookup: ['Regal Orb'] },
  { code: 'annul', label: 'Annulment', lookup: ['Orb of Annulment'] },
  { code: 'alt', label: 'Alteration', lookup: ['Orb of Alteration'] },
  { code: 'fusing', label: 'Fusing', lookup: ['Orb of Fusing'] },
  { code: 'jeweller', label: "Jeweller's", lookup: ["Jeweller's Orb", "Lesser Jeweller's Orb"] },
  { code: 'chance', label: 'Chance', lookup: ['Orb of Chance'] },
  { code: 'scour', label: 'Scouring', lookup: ['Orb of Scouring'] },
  { code: 'blessed', label: 'Blessed', lookup: ['Blessed Orb'] },
  { code: 'chrome', label: 'Chromatic', lookup: ['Chromatic Orb'] },
  { code: 'gcp', label: "Gemcutter's", lookup: ["Gemcutter's Prism"] },
  { code: 'transmute', label: 'Transmutation', lookup: ['Orb of Transmutation'] },
  { code: 'augment', label: 'Augmentation', lookup: ['Orb of Augmentation'] },
  { code: 'wisdom', label: 'Wisdom', lookup: ['Scroll of Wisdom'] },
  { code: 'portal', label: 'Portal', lookup: ['Portal Scroll'] },
  { code: 'whetstone', label: 'Whetstone', lookup: ["Blacksmith's Whetstone"] },
  { code: 'armourer', label: 'Armourer', lookup: ["Armourer's Scrap"] },
  { code: 'cartographer', label: 'Cartographer', lookup: ["Cartographer's Chisel"] }
];

const GAMES = ['poe2', 'poe1'];

function gameOrPoe2(game) {
  return GAMES.includes(game) ? game : 'poe2';
}

function bossGroupsFor(game) {
  return BOSS_GROUPS[gameOrPoe2(game)] || [];
}

function trialGroupsFor(game) {
  return TRIAL_GROUPS[gameOrPoe2(game)] || [];
}

/** Resolve one currency's static item id from a game's flat name map. */
function currencyId(def, staticIds) {
  for (const name of def.lookup || []) {
    const id = staticIds?.[String(name).toLowerCase()];
    if (id) return id;
  }
  return null;
}

/** Flat value list across boss groups, used by validation/tests. */
function bossLabels(game) {
  return bossGroupsFor(game).flatMap((group) => group.options);
}

function trialLabels(game) {
  return trialGroupsFor(game).flatMap((group) => group.options);
}

module.exports = {
  BOSS_GROUPS,
  TRIAL_GROUPS,
  CURRENCY_DEFS,
  GAMES,
  gameOrPoe2,
  bossGroupsFor,
  trialGroupsFor,
  bossLabels,
  trialLabels,
  currencyId
};
