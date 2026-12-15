import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const catalog = require('../src/main/services/catalog.js');
const { resolveIconCached } = require('../src/main/trade/icon-store.js');

test('boss dropdown data covers both games with proper in-game names and readable labels', () => {
  const poe2 = catalog.bossLabels('poe2');
  const poe1 = catalog.bossLabels('poe1');
  for (const name of [
    'Arbiter of Divinity',
    'Arbiter of Ash',
    'Xesht, We That Are One',
    'Tangmazu, the Raven Trickster',
    'The Bodach',
    'The Vessel of Kulemak',
    'Atziri, Queen of the Vaal',
    'The Trialmaster',
    'Zarokh, the Temporal'
  ]) {
    assert.ok(poe2.includes(name), `PoE2 bosses must include ${name}`);
  }
  for (const name of [
    'The Maven',
    'Sirus, Awakener of Worlds',
    'The Searing Exarch',
    'The Eater of Worlds',
    'Uber Elder',
    'Uber Shaper',
    'Merveil, the Siren',
    'Kitava, the Insatiable'
  ]) {
    assert.ok(poe1.includes(name), `PoE1 bosses must include ${name}`);
  }
  for (const game of ['poe2', 'poe1']) {
    const labels = catalog.bossLabels(game);
    assert.ok(labels.length >= 20, `${game} boss list should be substantial`);
    assert.equal(new Set(labels).size, labels.length, `${game} boss labels must be unique`);
    for (const label of labels) {
      assert.ok(label.length <= 80, `boss label fits details.target (80): ${label}`);
    }
    assert.ok(catalog.bossGroupsFor(game).every((group) => group.group && group.options.length > 0));
  }
});

test('trial dropdown data explains trial type, floor and point set including all points', () => {
  const poe2 = catalog.trialLabels('poe2');
  const poe1 = catalog.trialLabels('poe1');
  assert.ok(poe2.some((label) => label.includes('Trial of the Sekhemas') && label.includes('1st & 2nd points')));
  assert.ok(poe2.some((label) => label.includes('Trial of the Sekhemas') && label.includes('3rd & 4th points')));
  assert.ok(poe2.some((label) => label.includes('Trial of the Sekhemas') && label.includes('all 8 points')));
  assert.ok(poe2.some((label) => label.includes('Trial of Chaos') && label.includes('Trialmaster')));
  assert.ok(poe2.some((label) => label.includes('all 8 points')));
  assert.ok(poe1.some((label) => label.includes('The Labyrinth') && label.includes('all 8 points')));
  assert.ok(poe1.some((label) => label.includes('Uber Lab')));
  for (const game of ['poe2', 'poe1']) {
    const labels = catalog.trialLabels(game);
    assert.equal(new Set(labels).size, labels.length);
    for (const label of labels) assert.ok(label.length <= 80, `trial label fits details.target: ${label}`);
  }
});

test('currency definitions cover price currencies with icon lookup names and no duplicates', () => {
  const codes = catalog.CURRENCY_DEFS.map((entry) => entry.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const code of ['free', 'chaos', 'divine', 'exalted', 'mirror', 'alch', 'vaal', 'regal', 'annul', 'alt', 'fusing', 'jeweller', 'chance', 'scour', 'blessed', 'chrome', 'gcp', 'transmute', 'augment', 'wisdom', 'portal', 'whetstone', 'armourer', 'cartographer']) {
    assert.ok(codes.includes(code), `currency code missing: ${code}`);
  }
  const def = (code) => catalog.CURRENCY_DEFS.find((entry) => entry.code === code);
  assert.deepEqual(def('divine').lookup, ['Divine Orb']);
  assert.deepEqual(def('exalted').lookup, ['Exalted Orb']);
  assert.deepEqual(def('mirror').lookup, ['Mirror of Kalandra']);
  assert.deepEqual(def('jeweller').lookup, ["Jeweller's Orb", "Lesser Jeweller's Orb"]);
  for (const entry of catalog.CURRENCY_DEFS) {
    if (entry.code === 'free') assert.equal(entry.lookup.length, 0);
    else assert.ok(entry.lookup.length > 0, `${entry.code} needs an icon lookup name`);
  }
  assert.equal(
    catalog.currencyId(def('divine'), { 'divine orb': 'divine' }),
    'divine'
  );
  assert.equal(
    catalog.currencyId(def('jeweller'), { "lesser jeweller's orb": 'lesser-jewellers-orb' }),
    'lesser-jewellers-orb'
  );
  assert.equal(catalog.currencyId(def('exalted'), {}), null);
});

test('bulk catalog icon resolution uses CDN fallback without queueing downloads', () => {
  const remote = resolveIconCached('divine', '/gen/image/Divine.png', {
    cacheDir: 'C:/nyxih-no-such-icon-dir',
    game: 'poe2'
  });
  assert.equal(remote, 'https://web.poecdn.com/gen/image/Divine.png');
  assert.equal(resolveIconCached('divine', null, { cacheDir: 'C:/nyxih-no-such-icon-dir' }), null);
});
