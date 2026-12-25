import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
const poe1Steps = read('poe1-act-steps.json');
const poe1Campaign = read('poe1-campaign.json');
const poe2 = read('poe2-campaign.json');

const poe1Guide = (act, zone) =>
  poe1Steps.filter((entry) => entry.act === act && entry.zone === zone).flatMap((entry) => entry.steps);
const poe2Guide = (zoneName) => {
  for (const act of poe2.acts) {
    const zone = act.zones.find((entry) => entry.name === zoneName);
    if (zone) return zone.guide;
  }
  throw new Error(`missing zone ${zoneName}`);
};
const poe2Step = (zone, title) => {
  const step = poe2Guide(zone).find((entry) => title.test(entry.title || ''));
  assert.ok(step, `${zone}: ${title}`);
  return step;
};

test('PoE1 3.30 research batch: quest corrections and hidden campaign extras', () => {
  assert.equal(poe1Campaign.dataVersion, '3.30-campaign.8');
  assert.match(poe1Guide(10, 'The Reliquary')[0].title, /The Teardrop/);
  assert.doesNotMatch(JSON.stringify(poe1Guide(10, 'The Reliquary')), /Elixir of Allure/);
  assert.ok(!poe1Guide(10, 'The Torched Courts').some((step) => /Safe Passage/.test(step.title)));
  assert.match(JSON.stringify(poe1Guide(10, 'The Cathedral Rooftop')), /Safe Passage/);
  assert.doesNotMatch(JSON.stringify(poe1Guide(7, 'The Crypt')), /Silver Locket/);
  assert.match(JSON.stringify(poe1Guide(7, 'The Broken Bridge')), /Silver Locket/);
  assert.equal(poe1Steps.filter((entry) => entry.act === 1 && entry.zone === 'The Fetid Pool').length, 1);
  assert.match(poe1Guide(1, 'The Fetid Pool')[0].direction, /Mud Flats/);
  assert.equal(poe1Steps.filter((entry) => entry.act === 2 && entry.zone === 'The Dread Thicket').length, 1);
  assert.match(poe1Guide(2, 'The Dread Thicket')[0].direction, /Northern Forest/);
  assert.match(poe1Guide(10, "Kitava's Arena")[0].rewardText, /including chaos/);
  assert.doesNotMatch(poe1Guide(10, "Kitava's Arena")[0].rewardText, /-30% chaos/);
  assert.match(poe1Guide(9, 'The Quarry')[0].title, /rescue Oyun/);
  assert.match(JSON.stringify(poe1Guide(1, 'The Upper Prison')), /Chemist's Strongbox/);
  assert.match(JSON.stringify(poe1Guide(5, 'The Reliquary')), /Vault Hoard/);
  assert.match(JSON.stringify(poe1Guide(8, 'The Grand Promenade')), /Twilight's End/);
  assert.match(JSON.stringify(poe1Guide(6, 'The Karui Fortress')), /random tattoos/);
  assert.match(JSON.stringify(poe1Guide(9, 'The Vastiri Desert')), /Offering statues/);
  assert.match(JSON.stringify(poe1Guide(9, 'The Refinery')), /Trigger Socketed Spell/);
  assert.match(JSON.stringify(poe1Guide(10, 'The Ossuary')), /Facetor's Lens/);
  assert.match(JSON.stringify(poe1Guide(10, 'The Ossuary')), /Elixir of Allure/);
});

test('PoE2 1.0.1 research batch: final book source and optional-encounter specifics', () => {
  assert.equal(poe2.dataVersion, '1.0-guide-nyxih-10');
  const beast = poe2Step('Nexus of Nightmare', /Defeat The Beast/);
  assert.equal(beast.rewardText, undefined);
  assert.match(beast.direction, /Doryani/);
  const doryani = poe2Step('The Ziggurat Refuge', /Doryani/);
  assert.match(doryani.rewardText, /Book of Specialisation \(2 Weapon Set points\)/);
  assert.match(doryani.title, /final Book of Specialisation/);
  assert.match(poe2Step('The Undercroft', /Deranged Man/).direction, /Rafe/);
  assert.match(poe2Step('The Cisterns', /Rafe/).direction, /level 13 Uncut Spirit Gem/);
  assert.match(poe2Step('Eternal Pantheon', /Ring of Statues/).direction, /3rd, 4th, 6th and 7th/);
  assert.match(poe2Step('The Grand Arena', /A Survivor/).direction, /marker can stay incomplete/);
  assert.match(poe2Step('Estate of the High Templar', /Exhibit of Wealth/).direction, /golden bust on the table/);
  assert.match(poe2Step('The Well of Souls', /Well of Souls/).direction, /desecrated modifier/);
  assert.match(poe2Step('Lightless Passage', /Lightless Passage/).direction, /Mastodon Badlands/);
});
