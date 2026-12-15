import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseItem } = require('../src/main/trade/item-parser.js');
const { getEngine } = require('../src/main/data/matrix/engine.js');
const { buildIndex, resolveMod } = require('../src/main/trade/stats.js');
const { groupFilters, matrixEntryAllowed } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

// Regression for the Crimson Amulet: a desecrated +106 to maximum Life is a
// normal Life roll for players. Price Check keeps its D3 source badge, but the
// trade search must use the normal explicit Life stat (not IMPLICIT Life, and
// not a source-only filter that misses ordinary Life rolls).
const amuletWithDesecratedLife = `Item Class: Amulets
Rarity: Rare
Tempest Braid
Crimson Amulet
--------
Item Level: 79
--------
{ Implicit Modifier — Life }
3.8(2-4) Life Regeneration per second
--------
{ Desecrated Prefix Modifier "Rotund" (Tier: 3) — Life }
+106(100-119) to maximum Life
{ Crafted Suffix Modifier "of Expulsion" (Tier: 3) — Chaos, Resistance }
+19(16-19)% to Chaos Resistance`;

function lifeStats() {
  return buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_3299347043', text: '# to maximum Life' },
        { id: 'explicit.stat_2923486259', text: '#% to Chaos Resistance' },
        { id: 'explicit.stat_3336890334', text: 'Adds # to # Lightning Damage' }
      ]
    },
    {
      id: 'desecrated',
      entries: [
        { id: 'desecrated.stat_3299347043', text: '# to maximum Life' },
        { id: 'desecrated.stat_2923486259', text: '#% to Chaos Resistance' }
      ]
    },
    {
      id: 'implicit',
      entries: [
        { id: 'implicit.stat_3299347043', text: '# to maximum Life' },
        { id: 'implicit.stat_3325883026', text: '# Life Regeneration per second' }
      ]
    },
    {
      id: 'rune',
      entries: [{ id: 'rune.stat_3336890334', text: 'Adds # to # Lightning Damage' }]
    }
  ]);
}

test('normal roll sources classify as explicit, and runes classify as rune', () => {
  const engine = getEngine('poe2');
  const context = {
    itemTags: ['amulet'],
    itemClass: 'Amulets',
    rarity: 'rare'
  };
  // Crafted, fractured and desecrated are all part of the normal explicit roll
  // family on the trade site (GGG: explicit includes crafted/desecrated/fractured).
  for (const type of ['explicit', 'crafted', 'fractured', 'desecrated', 'sanctified']) {
    const classified = engine.classify('+106 to maximum Life', { ...context, type });
    assert.equal(
      classified.tradeStat?.stat_id,
      'explicit.stat_3299347043',
      `${type} Life must use the normal explicit stat`
    );
    assert.equal(classified.tradeStat?.stat_type, 'explicit', `${type} trade stat type`);
    assert.notEqual(classified.domain, 'corrupted_implicit', `${type} must not classify as corrupted implicit`);
  }

  // Desecrated Accuracy used to collide with a rune/corrupted template.
  const accuracy = engine.classify('+237 to Accuracy Rating', { ...context, type: 'desecrated' });
  assert.equal(accuracy.tradeStat?.stat_id, 'explicit.stat_803737631');
  assert.equal(accuracy.tradeStat?.stat_type, 'explicit');

  // Runes/soul cores are NOT explicit on the trade site: they must use Rune.
  const rune = engine.classify('Adds 1 to 10 Lightning Damage', {
    itemTags: ['gloves'],
    itemClass: 'Gloves',
    rarity: 'rare',
    type: 'rune'
  });
  assert.equal(rune.domain, 'rune');
  assert.equal(rune.tradeStat?.stat_id, 'rune.stat_3336890334');
  // Matrix rows store the raw GGG type; the trade table groups these ids in
  // the "rune" family, which is what the resolver/client uses.
  assert.equal(rune.tradeStat?.stat_type, 'augment');

  // Real implicits stay implicit.
  const baseImplicit = engine.classify('3.8 Life Regeneration per second', { ...context, type: 'implicit' });
  assert.equal(baseImplicit.tradeStat?.stat_id, 'implicit.stat_3325883026');
  assert.equal(baseImplicit.tradeStat?.stat_type, 'implicit');

  const parsed = parseItem(amuletWithDesecratedLife, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  const recognized = engine.recognize(parsed.item);
  const desecrated = recognized.stats.find((stat) => stat.label === 'desecrated');
  assert.ok(desecrated, 'desecrated Life mod is recognized');
  assert.equal(desecrated.classification.tradeStat?.stat_id, 'explicit.stat_3299347043');
});

test('matrix trade stat entries cannot override the mod source family', () => {
  assert.equal(matrixEntryAllowed({ type: 'desecrated' }, { type: 'implicit' }), false);
  assert.equal(matrixEntryAllowed({ type: 'desecrated' }, { type: 'explicit' }), true);
  assert.equal(matrixEntryAllowed({ type: 'explicit' }, { type: 'implicit' }), false);
  assert.equal(matrixEntryAllowed({ type: 'explicit' }, { type: 'crafted' }), false);
  assert.equal(matrixEntryAllowed({ type: 'explicit' }, { type: 'explicit' }), true);
  assert.equal(matrixEntryAllowed({ type: 'crafted' }, { type: 'crafted' }), true);
  assert.equal(matrixEntryAllowed({ type: 'crafted' }, { type: 'explicit' }), true);
  assert.equal(matrixEntryAllowed({ type: 'crafted' }, { type: 'implicit' }), false);
  assert.equal(matrixEntryAllowed({ type: 'fractured' }, { type: 'fractured' }), true);
  assert.equal(matrixEntryAllowed({ type: 'fractured' }, { type: 'implicit' }), false);
  assert.equal(matrixEntryAllowed({ type: 'implicit' }, { type: 'implicit' }), true);
  assert.equal(matrixEntryAllowed({ type: 'implicit' }, { type: 'explicit' }), false);
  assert.equal(matrixEntryAllowed({ type: 'rune' }, { type: 'implicit' }), false);
  assert.equal(matrixEntryAllowed({ type: 'rune' }, { type: 'explicit' }), false);
  assert.equal(matrixEntryAllowed({ type: 'rune' }, { type: 'rune' }), true);
  assert.equal(matrixEntryAllowed({ type: 'enchant' }, { type: 'enchant' }), true);
});

test('normal Life rolls resolve to explicit before desecrated/implicit fallbacks', () => {
  const stats = lifeStats();
  const resolved = resolveMod(
    { text: '+106 to maximum Life', type: 'explicit', label: 'desecrated' },
    stats.byText,
    'explicit',
    { game: 'poe2' }
  );
  assert.equal(resolved?.id, 'explicit.stat_3299347043');
  assert.equal(resolved?.type, 'explicit');
});

test('desecrated Life builds a plain explicit search, with no implicit or OR workaround', () => {
  const parsed = parseItem(amuletWithDesecratedLife, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  const mod = parsed.item.mods.find((entry) => /maximum Life/i.test(entry.text));
  assert.equal(mod.type, 'desecrated');
  assert.equal(mod.label, 'desecrated');

  const stats = lifeStats();
  const normalStat = stats.byId.get('explicit.stat_3299347043');

  // Client normalises desecrated to the explicit family while keeping D3 as
  // the display label (see priceCheck's effective-mod mapping).
  const effective = { ...mod, type: 'explicit', label: 'desecrated', sourceType: 'desecrated' };
  const rows = groupFilters([{ mod: effective, stat: normalStat }], { byId: stats.byId }, { pseudo: false });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'explicit.stat_3299347043');
  assert.equal(rows[0].label, 'desecrated');
  assert.equal(rows[0].implicitOnly, false);
  assert.equal(rows[0].orIds, undefined);

  const body = buildQuery(parsed.item, [{ id: rows[0].id, min: 100 }], {
    category: 'accessory.amulet',
    game: 'poe2'
  });
  assert.equal(body.query.stats.some((group) => group.type === 'count'), false);
  const andGroup = body.query.stats.find((group) => group.type === 'and');
  assert.deepEqual(andGroup.filters.map((filter) => filter.id), ['explicit.stat_3299347043']);
  assert.equal(andGroup.filters.some((filter) => /implicit|desecrated/.test(filter.id)), false);
});

test('rune and soul-core rows search the Rune stat family, not explicit', () => {
  const stats = lifeStats();
  for (const [label, text, id] of [
    ['rune', 'Adds 1 to 10 Lightning Damage', 'rune.stat_3336890334'],
    ['soulcore', 'Adds 1 to 10 Lightning Damage', 'rune.stat_3336890334']
  ]) {
    const mod = { type: 'rune', label, text, values: [1, 10] };
    const stat = stats.byId.get(id);
    const rows = groupFilters([{ mod, stat }], { byId: stats.byId }, { pseudo: false });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, id);
    assert.equal(rows[0].label, 'rune');
    assert.equal(rows[0].rune, true);

    const body = buildQuery(
      { rarity: 'rare', baseType: 'Expert Vaal Gauntlets', itemClass: 'Gloves', game: 'poe2', mods: [] },
      [{ id: rows[0].id, min: 1, max: 10 }],
      { category: 'armour.gloves', game: 'poe2' }
    );
    const andGroup = body.query.stats.find((group) => group.type === 'and');
    assert.deepEqual(andGroup.filters.map((filter) => filter.id), [id]);
    assert.equal(andGroup.filters.some((filter) => filter.id.startsWith('explicit.')), false);
  }
});
