import fs from 'node:fs';

const file = 'data/poe2-campaign.json';
const current = JSON.parse(fs.readFileSync(file, 'utf8'));
const oldActs = new Map(current.acts.map((act) => [act.id, act]));
const oldZones = new Map();
const normName = (name) => String(name).replace(/[\u2018\u2019]/g, "'");
for (const act of current.acts) {
  for (const zone of act.zones) {
    oldZones.set(`${act.id}|${zone.name}`, zone);
    oldZones.set(`${act.id}|${normName(zone.name)}`, zone);
  }
}

const acts = [
  {
    id: 'act1',
    name: 'Act 1',
    town: 'Clearfell Encampment',
    zones: [
      'The Riverbank',
      'Clearfell',
      'Mud Burrow',
      'The Grelwood',
      'The Red Vale',
      'The Grim Tangle',
      'Cemetery of the Eternals',
      'Mausoleum of the Praetor',
      'Tomb of the Consort',
      'Root Hollow',
      'Hunting Grounds',
      'Freythorn',
      'Ogham Farmlands',
      'Lost Catacombs',
      'Ogham Village',
      'The Manor Ramparts',
      'Ogham Manor'
    ]
  },
  {
    id: 'act2',
    name: 'Act 2',
    town: 'The Ardura Caravan',
    zones: [
      'Vastiri Outskirts',
      'Mawdun Quarry',
      'Mawdun Mine',
      "Traitor's Passage",
      'The Halani Gates',
      'Keth',
      'The Lost City',
      'Buried Shrines',
      'Mastodon Badlands',
      'The Bone Pits',
      'Lightless Passage',
      'The Well of Souls',
      'Valley of the Titans',
      'The Titan Grotto',
      'Trial of the Sekhemas',
      'Deshar',
      'Path of Mourning',
      'The Spires of Deshar',
      "The Dreadnought's Wake",
      'Dreadnought'
    ]
  },
  {
    id: 'act3',
    name: 'Act 3',
    town: 'Ziggurat Encampment',
    zones: [
      'Sandswept Marsh',
      'Jungle Ruins',
      'Infested Barrens',
      'The Matlan Waterways',
      'The Venom Crypts',
      'Chimeral Wetlands',
      "Jiquani's Machinarium",
      "Jiquani's Sanctum",
      'The Trial of Chaos',
      'The Temple of Chaos',
      'The Azak Bog',
      'The Drowned City',
      'The Molten Vault',
      'Apex of Filth',
      'Temple of Kopec',
      'Utzaal',
      'Library of Kamasa',
      'Aggorat',
      'The Black Chambers'
    ]
  },
  {
    id: 'act4',
    name: 'Act 4',
    town: 'Kingsmarch',
    zones: [
      'Isle of Kin',
      'Volcanic Warrens',
      'Kedge Bay',
      "Journey's End",
      'Whakapanu Island',
      'Singing Caverns',
      'Eye of Hinekora',
      'Halls of the Dead',
      'Trial of the Ancestors',
      'Abandoned Prison',
      'Solitary Confinement',
      'Shrike Island',
      'Arastas',
      'Isle of Decay',
      'The Excavation',
      'Ngakanu',
      'Heart of the Tribe',
      "Plunder's Point",
      'Brinerot Cove'
    ]
  },
  {
    id: 'act5',
    name: 'Act 5',
    town: 'The Hideaway',
    zones: [
      'Oriath Harbour',
      'Slums of Theopolis',
      'The Cisterns',
      'Den of Pleasure',
      'Plaza of Patrons',
      'The Grand Arena',
      'Eternal Pantheon',
      'The Hallowed Tombs',
      'Blighted Crypt',
      'Gardens of Cecilia',
      'Fallen Estates',
      'Estate of the High Templar',
      'The Undercroft',
      'Cradle of the Nine',
      'The Procession Hall',
      'Noble Terraces',
      'Square of the Saviour'
    ]
  },
  {
    id: 'act6',
    name: 'Act 6',
    town: 'All That Remains',
    zones: [
      'Corrupted Expanse',
      "Asala's Dream",
      "Doryani's Dream",
      "Tavakai's Dream",
      "Oriana's Dream",
      'Domain of the Beast',
      'Nexus of Nightmare'
    ]
  }
];

const cloneGuide = (zone) => (zone && Array.isArray(zone.guide) ? zone.guide.map((step) => ({ ...step })) : []);
const makeZone = (name, guide = []) => ({ name, objectives: [], guide });

const oldDread = oldZones.get('act2|The Dreadnought');
const dreadSteps = cloneGuide(oldDread);
const wakeSteps = dreadSteps.filter((step) => /horn|component|rebuild|fight through/i.test(step.title));
const shipSteps = dreadSteps.filter((step) => !wakeSteps.includes(step));

const result = acts.map((act) => {
  const town = oldZones.get(`${act.id}|${act.town}`);
  const zones = [makeZone(act.town, cloneGuide(town))];
  for (const name of act.zones) {
    let source =
      oldZones.get(`${act.id}|${name}`) ||
      oldZones.get(`${act.id}|${normName(name)}`) ||
      null;
    if (!source && act.id === 'act2' && name === 'The Well of Souls') {
      source = oldZones.get('act2|Well of Souls');
    }
    if (!source && act.id === 'act2' && name === "The Dreadnought's Wake") {
      source = oldDread;
    }
    if (!source && act.id === 'act3' && name === 'The Trial of Chaos') {
      source = oldZones.get('act3|The Temple of Chaos');
    }
    if (act.id === 'act2' && name === "The Dreadnought's Wake") {
      zones.push(makeZone(name, wakeSteps));
      continue;
    }
    if (act.id === 'act2' && name === 'Dreadnought') {
      zones.push(makeZone(name, shipSteps));
      continue;
    }
    if (act.id === 'act3' && name === 'The Temple of Chaos') {
      zones.push(makeZone(name, []));
      continue;
    }
    zones.push(makeZone(name, cloneGuide(source)));
  }
  return { id: act.id, name: act.name, town: act.town, zones };
});

const data = {
  ...current,
  dataVersion: '1.0-area-names-27312575',
  verified: false,
  updated: '2026-12-11',
  notes:
    'Area names for Acts 1-6 are verified from the installed PoE2 1.0 client ' +
    '(Steam build 27312575). Acts 1-4 guidance is adapted from a pre-1.0 community guide ' +
    'and remains unverified against live 1.0. Acts 5-6 have area names only: no objectives, ' +
    'rewards or route guidance are invented. This is informational guidance, not completion tracking.',
  provenance: {
    ...(current.provenance || {}),
    source: 'poe2_campaign_area_guide_acts_1-4.md + GGG 1.0 world_areas.json',
    areaNames: 'GGG PoE2 1.0 client build 27312575 (Steam)',
    verifiedIn1_0: false,
    acts5And6: 'area names verified; objectives/rewards pending'
  },
  acts: result
};

fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
console.log(
  JSON.stringify(
    {
      acts: data.acts.length,
      zones: data.acts.reduce((n, act) => n + act.zones.length, 0),
      acts5And6: data.acts.filter((act) => act.id === 'act5' || act.id === 'act6').map((act) => ({
        id: act.id,
        town: act.town,
        zones: act.zones.length
      }))
    },
    null,
    2
  )
);
