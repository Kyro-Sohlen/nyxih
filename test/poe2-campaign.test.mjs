import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const campaign = JSON.parse(
  fs.readFileSync(new URL('../data/poe2-campaign.json', import.meta.url), 'utf8')
);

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
  const noGuide = new Set(['The Temple of Chaos', 'Library of Kamasa', 'The Excavation']);
  let zones = 0;
  for (const act of campaign.acts) {
    assert.equal(act.town, expectedTowns[act.id]);
    assert.ok(act.zones.some((zone) => zone.name === act.town), `${act.id} has its town`);
    for (const zone of act.zones) {
      zones += 1;
      assert.ok(Array.isArray(zone.objectives) && zone.objectives.length === 0);
      assert.ok(Array.isArray(zone.guide), `${zone.name} has a guide array`);
      if (zone.name !== act.town && /^act[1-4]$/.test(act.id) && !noGuide.has(zone.name)) {
        assert.ok(zone.guide.length > 0, `${zone.name} has at least one guide step`);
      }
    }
  }
  assert.equal(zones, 105);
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
    'All That Remains'
  ]) {
    assert.ok(names.has(name), `${name} is present`);
  }
});

test('Acts 5-6 guidance only covers verified 1.0 steps', () => {
  const verified = new Set([
    'Oriath Harbour',
    'The Cisterns',
    'Den of Pleasure',
    'Blighted Crypt',
    'Corrupted Expanse',
    "Asala's Dream",
    "Doryani's Dream",
    "Tavakai's Dream",
    "Oriana's Dream",
    'Domain of the Beast',
    'Nexus of Nightmare'
  ]);
  for (const act of campaign.acts.filter((entry) => /^act[56]$/.test(entry.id))) {
    for (const zone of act.zones) {
      assert.equal(zone.objectives.length, 0);
      if (verified.has(zone.name)) {
        assert.ok(zone.guide.length > 0, `${zone.name} has its verified 1.0 guidance`);
      } else {
        assert.equal(zone.guide.length, 0, `${zone.name} keeps verified area names only`);
      }
    }
  }
});
