import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const catalog = require('../src/main/services/catalog.js');
const { resolveIconCached } = require('../src/main/trade/icon-store.js');
const bulkBeasts = require('../src/main/services/bulk-beasts.js');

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
    'Kitava, the Insatiable',
    'The Black Barya (Saresh, of the Weeping Black)',
    'Zorath, Vile Assembled'
  ]) {
    assert.ok(poe1.includes(name), `PoE1 bosses must include ${name}`);
  }
  const poe1Pinnacle = catalog.bossGroupsFor('poe1').find((group) => group.group === 'Pinnacle & endgame bosses');
  assert.ok(poe1Pinnacle, 'PoE1 keeps the Pinnacle & endgame bosses group');
  assert.ok(poe1Pinnacle.options.includes('The Black Barya (Saresh, of the Weeping Black)'));
  assert.ok(poe1Pinnacle.options.includes('Zorath, Vile Assembled'));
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

test('PoE1 bulk beasts cover the 51 trade-static Beasts entries with picker-safe names', () => {
  const items = bulkBeasts.POE1_BEAST_BULK_ITEMS;
  assert.equal(items.length, 51);
  assert.equal(bulkBeasts.BEAST_ICON, './assets/beast.svg');
  assert.equal(bulkBeasts.BEAST_GROUP, 'Beasts');
  assert.equal(bulkBeasts.BEAST_KIND, 'beast');
  const ids = items.map((item) => item.id);
  const names = items.map((item) => item.name);
  assert.equal(new Set(ids).size, ids.length, 'beast ids must be unique');
  assert.equal(new Set(names).size, names.length, 'beast names must be unique');
  for (const item of items) {
    assert.ok(item.id && item.name, 'every beast needs an id and name');
    assert.ok(item.name.length <= 40, `beast name fits the picker unit input (40): ${item.name}`);
    assert.ok(item.name.length <= 80, `beast name fits details.target (80): ${item.name}`);
  }
  for (const name of [
    'Farric Tiger Alpha',
    'Saqawine Rhex',
    'Fenumus, First of the Night',
    'Craiceann, First of the Deep',
    'Farrul, First of the Plains',
    'Black Mórrigan',
    'Wild Bristle Matron',
    'Primal Crushclaw'
  ]) {
    assert.ok(names.includes(name), `key beast missing: ${name}`);
  }
});

test('mergeBeastBulkItems adds 51 beasts to PoE1 only and leaves existing items alone', () => {
  const base = [
    { id: 'chaos', name: 'Chaos Orb', icon: 'nyxih-icon://chaos' },
    { id: 'divine', name: 'Divine Orb', icon: 'nyxih-icon://divine' }
  ];
  const merged = bulkBeasts.mergeBeastBulkItems('poe1', base);
  assert.notEqual(merged, base, 'merge returns a new array');
  assert.equal(base.length, 2, 'input array is not mutated');
  assert.equal(merged.length, 53);
  assert.deepEqual(merged.find((item) => item.id === 'chaos'), base[0], 'existing items stay untouched');
  const beasts = merged.filter((item) => item.group === 'Beasts');
  assert.equal(beasts.length, 51);
  for (const beast of beasts) {
    assert.equal(beast.kind, 'beast');
    assert.equal(beast.icon, './assets/beast.svg');
    assert.ok(beast.id && beast.name, 'merged beast keeps id and name');
  }
  for (const beast of bulkBeasts.POE1_BEAST_BULK_ITEMS) {
    assert.ok(merged.some((item) => item.id === beast.id && item.name === beast.name), `merged list includes ${beast.id}`);
  }
  const names = merged.map((item) => item.name);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)), 'merged list sorts by name');
  assert.equal(new Set(names).size, names.length, 'merged list has no duplicate names');

  const customIcon = bulkBeasts.mergeBeastBulkItems('poe1', [], './assets/beast-alt.svg');
  assert.equal(customIcon.length, 51);
  assert.ok(customIcon.every((item) => item.icon === './assets/beast-alt.svg'));

  // An existing beast id must not be duplicated or overwritten.
  const existing = [{ id: 'farric-tiger-alpha', name: 'Farric Tiger Alpha', icon: 'nyxih-icon://custom', group: 'Beasts', kind: 'beast' }];
  const deduped = bulkBeasts.mergeBeastBulkItems('poe1', existing);
  assert.equal(deduped.length, 51);
  assert.equal(deduped.filter((item) => item.id === 'farric-tiger-alpha').length, 1);
  assert.equal(deduped.find((item) => item.id === 'farric-tiger-alpha'), existing[0], 'existing entry is kept as-is');
  assert.equal(deduped.find((item) => item.id === 'farric-tiger-alpha').icon, 'nyxih-icon://custom');

  // A same-name entry under another id also wins, so the picker stays unique.
  const sameName = bulkBeasts.mergeBeastBulkItems('poe1', [{ id: 'legacy-beast', name: 'farric tiger alpha', icon: 'x' }]);
  assert.equal(sameName.length, 51);
  assert.equal(sameName.filter((item) => item.name.toLowerCase() === 'farric tiger alpha').length, 1);

  for (const game of ['poe2', 'other', undefined]) {
    const untouched = bulkBeasts.mergeBeastBulkItems(game, base);
    assert.deepEqual(untouched, base, `${game} gets no beasts`);
    assert.equal(untouched.some((item) => item.kind === 'beast' || item.group === 'Beasts'), false);
  }
  assert.deepEqual(bulkBeasts.mergeBeastBulkItems('poe2', []), []);
});

const rawStaticPath = new URL('../.tools/poe1-static-raw.json', import.meta.url);
const cachedStaticPath = process.env.APPDATA ? path.join(process.env.APPDATA, 'Nyxih', 'cache', 'trade-static-poe1.json') : '';
const hasRawStatic = fs.existsSync(rawStaticPath);
const hasCachedStatic = Boolean(cachedStaticPath) && fs.existsSync(cachedStaticPath);

test(
  'PoE1 beast ids and names match the trade static Beasts group without duplicating cached names',
  { skip: hasRawStatic || hasCachedStatic ? false : 'requires the local PoE1 static cache or .tools raw snapshot' },
  () => {
    const items = bulkBeasts.POE1_BEAST_BULK_ITEMS;
    if (hasRawStatic) {
      const raw = JSON.parse(fs.readFileSync(rawStaticPath, 'utf8'));
      const group = (raw.result || []).find((entry) => entry.id === 'Beasts');
      assert.ok(group, 'raw PoE1 static data has a Beasts group');
      assert.deepEqual(
        group.entries.map((entry) => ({ id: entry.id, name: entry.text })),
        items.map((item) => ({ id: item.id, name: item.name })),
        'bulk-beasts ids/names must be copied verbatim from the raw Beasts group'
      );
    }
    if (hasCachedStatic) {
      const cached = JSON.parse(fs.readFileSync(cachedStaticPath, 'utf8'));
      const names = cached.names || {};
      const icons = cached.icons || {};
      const nameCounts = new Map();
      for (const name of Object.values(names)) {
        const key = String(name).toLowerCase();
        nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
      }
      const iconNames = new Set(
        Object.entries(names)
          .filter(([id]) => icons[id])
          .map(([, name]) => String(name).toLowerCase())
      );
      for (const beast of items) {
        assert.equal(names[beast.id], beast.name, `cached static text must match ${beast.id}`);
        assert.equal(icons[beast.id], undefined, `beast ${beast.id} has no cached icon (why the picker dropped it)`);
        assert.equal(nameCounts.get(beast.name.toLowerCase()), 1, `beast name must be unique in cached static data: ${beast.name}`);
        assert.equal(iconNames.has(beast.name.toLowerCase()), false, `beast name must not duplicate an icon bulk item: ${beast.name}`);
      }
    }
  }
);
