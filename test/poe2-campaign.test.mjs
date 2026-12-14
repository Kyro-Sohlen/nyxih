import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const campaign = JSON.parse(
  fs.readFileSync(new URL('../data/poe2-campaign.json', import.meta.url), 'utf8')
);

const act = (id) => campaign.acts.find((entry) => entry.id === id);
const zone = (actId, name) => act(actId).zones.find((entry) => entry.name === name);
const guideText = (entry) =>
  (entry.guide || [])
    .flatMap((step) => [step.title, step.direction, step.rewardText, step.bossTip])
    .filter(Boolean)
    .join(' ');

test('PoE2 campaign has all six 1.0 acts', () => {
  assert.equal(campaign.game, 'poe2');
  assert.equal(campaign.schemaVersion, 2);
  assert.equal(campaign.verified, true);
  assert.deepEqual(campaign.acts.map((act) => act.id), [
    'act1',
    'act2',
    'act3',
    'act4',
    'act5',
    'act6'
  ]);
  assert.equal(campaign.acts.length, 6);
});

test('every PoE2 act has its verified 1.0 town', () => {
  const expectedTowns = {
    act1: 'Clearfell Encampment',
    act2: 'The Ardura Caravan',
    act3: 'Ziggurat Encampment',
    act4: 'Kingsmarch',
    act5: 'The Hideaway',
    act6: 'All That Remains'
  };
  let zones = 0;
  for (const act of campaign.acts) {
    assert.equal(act.town, expectedTowns[act.id]);
    assert.ok(act.zones.some((zone) => zone.name === act.town), `${act.id} has its town`);
    for (const zone of act.zones) {
      zones += 1;
      assert.ok(Array.isArray(zone.objectives) && zone.objectives.length === 0);
      assert.ok(Array.isArray(zone.guide), `${zone.name} has a guide array`);
      if (zone.name !== act.town) {
        assert.ok(zone.guide.length > 0, `${zone.name} has at least one guide step`);
      }
    }
  }
  assert.equal(zones, 106);
});

test('1.0 area-name corrections are present', () => {
  const names = new Set(campaign.acts.flatMap((act) => act.zones.map((zone) => zone.name)));
  for (const name of [
    'The Well of Souls',
    "The Dreadnought's Wake",
    'Dreadnought',
    'The Trial of Chaos',
    'The Temple of Chaos',
    'Library of Kamasa',
    'The Excavation',
    'The Hideaway',
    'All That Remains',
    'The Ziggurat Refuge'
  ]) {
    assert.ok(names.has(name), `${name} is present`);
  }
});

test('PoE2 campaign metadata records the verified Act 4-6 research and 1.0.0b', () => {
  assert.equal(campaign.dataVersion, '1.0-guide-nyxih-4');
  assert.equal(campaign.updated, '2026-12-14');
  assert.match(campaign.notes, /POE2-ACT4-5-RESEARCH\.md/);
  assert.match(campaign.notes, /1\.0\.0b/);
  assert.match(campaign.provenance.acts4To6Research, /POE2-ACT4-5-RESEARCH\.md/);
  assert.match(campaign.provenance.patch1_0_0b, /1\.0\.0b/);
  assert.match(campaign.provenance.patch1_0_0b, /no area, waypoint or route changes/i);
});

test('Act 4 gating, rewards and optional islands follow the verified 1.0 route', () => {
  const kingsmarch = zone('act4', 'Kingsmarch');
  assert.match(guideText(kingsmarch), /−30% all res/);
  assert.match(guideText(kingsmarch), /outer islands start at 46 and scale \+1 per other island cleared \(max \+5\)/i);
  assert.match(guideText(kingsmarch), /Once Matiki is freed in Volcanic Warrens/);
  assert.doesNotMatch(guideText(kingsmarch), /Travel from Shrike Island to Eye of Hinekora/);
  assert.match(guideText(kingsmarch), /Runeforging \/ the Verisium Anvil/);

  const volcanic = zone('act4', 'Volcanic Warrens');
  assert.match(guideText(volcanic), /Matiki/);
  assert.match(guideText(volcanic), /Eye of Hinekora/);
  assert.ok(volcanic.guide.some((step) => /Matiki/.test(step.title) && step.optional === true), 'freeing Matiki is optional');
  const shrike = zone('act4', 'Shrike Island');
  assert.doesNotMatch(guideText(shrike), /Release Matiki|Speak to Matiki/);

  for (const name of ['Singing Caverns', 'Shrike Island', 'Solitary Confinement']) {
    assert.match(guideText(zone('act4', name)), /weapon piece/i, `${name} has a weapon piece`);
  }

  const isle = zone('act4', 'Isle of Kin');
  assert.match(guideText(isle), /Sulphite Potion \(\+10% Lightning Resistance\)/);
  assert.match(guideText(isle), /Blank Greater Rune/);
  assert.match(guideText(isle), /Level 12 Uncut Skill Gem/);

  const journey = zone('act4', "Journey's End");
  assert.match(guideText(journey), /Mist-shrouded Tome \(2 Weapon Set points\)/);
  assert.match(guideText(journey), /7,500 gold/);
  assert.match(guideText(journey), /Level 13 Uncut Skill Gem/);

  const eye = zone('act4', 'Eye of Hinekora');
  assert.match(guideText(eye), /Navali's Rest/);
  assert.match(guideText(eye), /\+5% maximum Mana/);
  assert.doesNotMatch(guideText(eye), /Silent Halls/);

  const halls = zone('act4', 'Halls of the Dead');
  assert.match(guideText(halls), /\+5 Dex or \+5% Lightning/);
  assert.match(guideText(halls), /\+5 Int or \+5% Cold/);
  assert.match(guideText(halls), /\+5 Str or \+5% Fire/);
  const trial = zone('act4', 'Trial of the Ancestors');
  assert.match(guideText(trial), /Tattoo of Hinekora: 2 Weapon Set points/);
  assert.match(guideText(trial), /not an Ascendancy trial/);

  const prison = zone('act4', 'Abandoned Prison');
  const goddess = prison.guide.find((step) => /Goddess of Justice/.test(step.title));
  assert.ok(goddess, 'Goddess of Justice step exists');
  assert.match(goddess.rewardText, /30% flask Life recovery or 30% flask Mana recovery/);
  const chapelKey = prison.guide.find((step) => /Chapel Key/.test(step.title));
  assert.ok(chapelKey, 'Chapel Key step exists');
  assert.equal(chapelKey.rewardText, undefined, 'Chapel Key does not carry the flask reward');

  const plunder = zone('act4', "Plunder's Point");
  assert.match(guideText(plunder), /Runeforging/);
  assert.match(guideText(plunder), /Verisium Anvil/);
  assert.match(guideText(plunder), /Deserted Post/);
  assert.match(guideText(zone('act4', 'Singing Caverns')), /Shoreline Hideout/);

  for (const name of [
    'Kedge Bay',
    "Journey's End",
    'Isle of Kin',
    'Volcanic Warrens',
    'Eye of Hinekora',
    'Halls of the Dead',
    'Trial of the Ancestors',
    "Plunder's Point",
    'Isle of Decay',
    'Brinerot Cove'
  ]) {
    assert.ok(zone('act4', name).guide.every((step) => step.optional === true), `${name} is an optional branch`);
  }
  for (const name of ['Isle of Decay', 'Brinerot Cove']) {
    assert.match(guideText(zone('act4', name)), /No quest or permanent reward identified/);
  }
});

test('Act 5 has a complete guide, correct branch order and verified rewards', () => {
  const a5 = act('act5');
  assert.deepEqual(a5.zones.map((zone) => zone.name), [
    'The Hideaway',
    'Oriath Harbour',
    'Slums of Theopolis',
    'The Cisterns',
    'Plaza of Patrons',
    'The Grand Arena',
    'Eternal Pantheon',
    'The Hallowed Tombs',
    'Blighted Crypt',
    'Gardens of Cecilia',
    'Fallen Estates',
    'Den of Pleasure',
    'Estate of the High Templar',
    'The Undercroft',
    'Cradle of the Nine',
    'The Procession Hall',
    'Noble Terraces',
    'Square of the Saviour'
  ]);
  assert.ok(a5.zones.every((zone) => zone.guide.length > 0), 'all Act 5 zones have guide steps');
  assert.equal(a5.zones[0].name, 'The Hideaway', 'town stays first by convention');
  const denIndex = a5.zones.findIndex((zone) => zone.name === 'Den of Pleasure');
  assert.ok(denIndex > a5.zones.findIndex((zone) => zone.name === 'Fallen Estates'));
  assert.ok(denIndex < a5.zones.findIndex((zone) => zone.name === 'Estate of the High Templar'));

  const hideaway = zone('act5', 'The Hideaway');
  assert.match(guideText(hideaway), /arrive from Oriath Harbour/);
  assert.match(guideText(hideaway), /Mysterious Vial/);
  assert.match(guideText(hideaway), /\+5% maximum Life/);
  assert.match(guideText(hideaway), /Elwynian/);

  const harbour = zone('act5', 'Oriath Harbour');
  assert.match(guideText(harbour), /−40% all res/);
  assert.match(guideText(harbour), /Odyg/);
  assert.ok(harbour.guide.every((step) => !step.rewardText), 'Harbour does not claim act-wide rewards');

  const plaza = zone('act5', 'Plaza of Patrons');
  assert.match(guideText(plaza), /Profane Colossus/);
  assert.match(guideText(plaza), /The Grand Arena/);

  const grandArena = zone('act5', 'The Grand Arena');
  assert.match(guideText(grandArena), /Thrax/);
  assert.match(guideText(grandArena), /Book of Specialisation \(2 Weapon Set points\)/);
  assert.match(guideText(grandArena), /Dear Veronica/);

  const slums = zone('act5', 'Slums of Theopolis');
  assert.match(guideText(slums), /No waypoint/);

  const cisterns = zone('act5', 'The Cisterns');
  assert.match(guideText(cisterns), /Waterwheel/);
  assert.match(guideText(cisterns), /Elwynian/);

  const tombs = zone('act5', 'The Hallowed Tombs');
  assert.match(guideText(tombs), /Blighted Crypt/);

  const den = zone('act5', 'Den of Pleasure');
  assert.match(guideText(den), /Armando/);
  assert.match(guideText(den), /Theater of Flesh/);
  assert.match(guideText(den), /Book of Specialisation \(2 Weapon Set points\) · 5 Rogue's Markers/);
  assert.match(guideText(den), /Fallen Estates or The Undercroft/);

  const crypt = zone('act5', 'Blighted Crypt');
  assert.match(guideText(crypt), /Gemcrust Skull/);
  assert.match(guideText(crypt), /\+40 Spirit/);
  assert.match(guideText(crypt), /Level 14 Uncut Spirit Gem/);
  assert.match(guideText(crypt), /Level 14 Uncut Skill Gem/);
  assert.match(guideText(crypt), /Heart of the Blight/);

  const estate = zone('act5', 'Estate of the High Templar');
  assert.match(guideText(estate), /Voll, Maxarius, Gallio, Speratus/);
  assert.match(guideText(estate), /Siro/);

  const undercroft = zone('act5', 'The Undercroft');
  assert.match(guideText(undercroft), /second Den of Pleasure entrance/);
  assert.match(guideText(undercroft), /Eternal Servants/);

  const cradle = zone('act5', 'Cradle of the Nine');
  assert.match(guideText(cradle), /1\.0\.0b/);
  assert.match(guideText(cradle), /Twilight Doctrine/);

  const square = zone('act5', 'Square of the Saviour');
  assert.match(guideText(square), /Lumerius/);
  assert.match(guideText(square), /Tiberius/);
  assert.match(guideText(square), /1\.0\.0b/);
  assert.match(square.guide.find((step) => /Lumerius/.test(step.title)).bossTip, /supporting-fire/);

  assert.match(guideText(zone('act5', 'Fallen Estates')), /1\.0\.0b/);

  for (const name of ['The Grand Arena', 'Blighted Crypt', 'Den of Pleasure']) {
    assert.ok(zone('act5', name).guide.every((step) => step.optional === true), `${name} is optional`);
  }
  for (const entry of a5.zones) {
    assert.doesNotMatch(guideText(entry), /late Act 5|−50%/, `${entry.name} has no late −50% claim`);
  }
});

test('Act 6 puts The Beast in the Nexus and the first Waystone in The Ziggurat Refuge', () => {
  const a6 = act('act6');
  assert.deepEqual(a6.zones.map((zone) => zone.name), [
    'All That Remains',
    'Corrupted Expanse',
    "Asala's Dream",
    "Doryani's Dream",
    "Tavakai's Dream",
    "Oriana's Dream",
    'Domain of the Beast',
    'Nexus of Nightmare',
    'The Ziggurat Refuge'
  ]);
  assert.ok(a6.zones.every((zone) => zone.guide.length > 0), 'all Act 6 zones have guide steps');

  const domain = zone('act6', 'Domain of the Beast');
  assert.match(guideText(domain), /Transition/);
  assert.match(guideText(domain), /Loose Membrane/);
  assert.doesNotMatch(guideText(domain), /Defeat The Beast/);
  assert.ok(domain.guide.every((step) => !step.rewardText), 'Domain gives no reward text');

  const nexus = zone('act6', 'Nexus of Nightmare');
  const beast = nexus.guide.find((step) => /Defeat The Beast/.test(step.title));
  assert.ok(beast, 'The Beast is in Nexus of Nightmare');
  assert.match(beast.rewardText, /Book of Specialisation \(2 Weapon Set points\)/);
  assert.match(beast.bossTip, /Three forms/);
  assert.match(guideText(nexus), /1\.0\.0b/);
  assert.match(guideText(nexus), /Ziggurat Refuge/);

  const ziggurat = zone('act6', 'The Ziggurat Refuge');
  assert.match(guideText(ziggurat), /Doryani/);
  assert.match(guideText(ziggurat), /first Waystone/i);
  assert.match(ziggurat.guide.find((step) => /Waystone/i.test(step.title)).rewardText, /First Waystone/);

  const oriana = zone('act6', "Oriana's Dream");
  assert.match(guideText(oriana), /Book of Specialisation \(2 Weapon Set points\)/);
  assert.match(oriana.guide.find((step) => /book/i.test(step.title)).title, /use her book/i);

  const expanse = zone('act6', 'Corrupted Expanse');
  assert.match(guideText(expanse), /−50% all res/);
  assert.match(guideText(expanse), /Ziggurat Refuge/);
  assert.match(guideText(expanse), /endgame applies −60%/);
  assert.ok(
    expanse.guide.every((step) => !/first Waystone|\+4 passive points/i.test(step.rewardText || '')),
    'Corrupted Expanse does not claim aggregate rewards'
  );
});
