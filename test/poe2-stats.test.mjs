import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { detectItemGame } from '../src/main/trade/item-game.js';

const require = createRequire(import.meta.url);
const { buildIndex, resolveMod } = require('../src/main/trade/stats.js');
const { getEngine, POE2_DB } = require('../src/main/data/matrix/engine.js');

function fixture(name) {
  return fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
}

test('item game detection catches PoE1 items priced under the PoE2 profile and vice versa', () => {
  const wand = fixture('poe2-volatile-wand.txt');
  const poe1Aegis = fixture('poe1-aegis-aurora.txt');
  const poe2Aegis = fixture('poe2-aegis-aurora.txt');

  assert.equal(detectItemGame(wand, 'poe1').game, 'poe2');
  assert.equal(detectItemGame(wand, 'poe2'), null);
  assert.equal(detectItemGame(poe1Aegis, 'poe2').game, 'poe1');
  assert.equal(detectItemGame(poe1Aegis, 'poe1'), null);
  assert.equal(detectItemGame(poe2Aegis, 'poe1').game, 'poe2');
  assert.equal(detectItemGame(poe2Aegis, 'poe2'), null);
});

test('PoE2 trade hashes choose the right duplicate "#% more Spell Damage" stat', () => {
  const engine = getEngine('poe2');
  const wand = engine.classify('(27-31)% more Spell Damage', {
    type: 'explicit',
    itemTags: ['wand', 'default']
  });
  const staff = engine.classify('(44-50)% more Spell Damage', {
    type: 'explicit',
    itemTags: ['staff', 'default']
  });
  const focus = engine.classify('(16-17)% more Spell Damage', {
    type: 'explicit',
    itemTags: ['focus', 'default']
  });
  assert.equal(wand.tradeStat?.stat_id, 'explicit.stat_586295982');
  assert.equal(staff.tradeStat?.stat_id, 'explicit.stat_2886964002');
  assert.equal(focus.tradeStat?.stat_id, 'explicit.stat_3217704906');
});

test('trade stat resolution is context-aware and understands legacy wording', () => {
  const db = new DatabaseSync(POE2_DB, { readOnly: true });
  const groups = new Map();
  for (const row of db.prepare('SELECT stat_id, stat_text, stat_type FROM trade_stat_texts').all()) {
    if (!groups.has(row.stat_type)) groups.set(row.stat_type, []);
    groups.get(row.stat_type).push({ id: row.stat_id, text: row.stat_text });
  }
  db.close();
  const index = buildIndex([...groups.entries()].map(([id, entries]) => ({ id, entries }))).byText;

  assert.equal(
    resolveMod({ text: '(27-31)% more Spell Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      itemClass: 'Wands',
      baseType: 'Volatile Wand'
    })?.id,
    'explicit.stat_586295982'
  );
  assert.equal(
    resolveMod({ text: '(44-50)% more Spell Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      baseType: 'Judgement Staff'
    })?.id,
    'explicit.stat_2886964002'
  );
  assert.equal(
    resolveMod({ text: '(16-17)% more Spell Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      itemClass: 'Foci'
    })?.id,
    'explicit.stat_3217704906'
  );
  assert.equal(
    resolveMod(
      { text: '17% increased Elemental Damage with Attack Skills', type: 'explicit' },
      index,
      'explicit',
      { game: 'poe2' }
    )?.id,
    'explicit.stat_387439868'
  );
  // Unique exceptions: Dusk Vigil is a staff that uses the wand "more Spell
  // Damage" hash; the two "more Spell Fire Damage" uniques split by item.
  assert.equal(
    resolveMod({ text: '(52-59)% more Spell Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      itemClass: 'Staves',
      itemName: 'Dusk Vigil'
    })?.id,
    'explicit.stat_586295982'
  );
  assert.equal(
    resolveMod({ text: '(49-59)% more Spell Fire Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      itemName: 'Ashcaller'
    })?.id,
    'explicit.stat_1727490735'
  );
  assert.equal(
    resolveMod({ text: '(51-62)% more Spell Fire Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      itemName: 'The Searing Touch'
    })?.id,
    'explicit.stat_2819922232'
  );
});

test('the rebuilt PoE2 1.0 database keeps trade hashes, unique coverage and no .min duplicates', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../data/poe2/db/build-manifest.json', import.meta.url)));
  assert.equal(manifest.dataEra, '1.0');
  assert.equal(manifest.gameDataVersion, '1.0.0');
  assert.ok(manifest.counts.mods >= 10000);
  assert.equal(manifest.expectedUniques.found, manifest.expectedUniques.expected);
  assert.ok(manifest.expectedUniques.withMods >= 56);

  const db = new DatabaseSync(POE2_DB, { readOnly: true });
  const minOrigins = db
    .prepare("SELECT COUNT(*) AS n FROM modifiers WHERE origin LIKE '%.min'")
    .get().n;
  assert.equal(minOrigins, 0, 'no .min.json mod files are ingested');
  const wandText = '(27-31)% more Spell Damage';
  const wandIds = db
    .prepare(
      `SELECT mts.stat_id
       FROM modifier_texts mt
       JOIN modifier_trade_stats mts ON mts.modifier_id = mt.modifier_id
       WHERE mt.text = ? AND mts.stat_type = 'explicit'`
    )
    .all(wandText)
    .map((row) => row.stat_id);
  assert.ok(wandIds.length >= 1);
  assert.ok(wandIds.every((id) => id === 'explicit.stat_586295982'), wandIds.join(','));

  const aegis = db
    .prepare(
      `SELECT COUNT(*) AS n
       FROM unique_mods m JOIN unique_items u ON u.id = m.unique_id
       WHERE u.name = 'Aegis Aurora'`
    )
    .get().n;
  assert.ok(aegis >= 4, 'Aegis Aurora has its 1.0 PoE2 unique mods');
  db.close();
});
