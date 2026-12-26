import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseItem } = require('../src/main/trade/item-parser.js');
const { getEngine } = require('../src/main/data/matrix/engine.js');
const { buildIndex, resolveMod } = require('../src/main/trade/stats.js');
const {
  groupFilters,
  matrixEntryAllowed,
  normalSearchMod
} = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

// Regression for the Crimson Amulet: a desecrated +106 to maximum Life is a
// normal Life roll for players. The display keeps its source badge; EE2's
// PoE2 pseudo preset remaps it to the explicit stat family (the source stays
// in sourceType/label), then price grouping aggregates it as pseudo total Life.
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
    },
    {
      id: 'pseudo',
      entries: [{ id: 'pseudo.pseudo_total_life', text: '# to maximum Life' }]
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

test('PoE2 pseudo-preset searches remap crafted, fractured and desecrated mods to the explicit family', () => {
  const source = {
    type: 'crafted',
    label: 'crafted',
    text: '46% increased Critical Hit Chance'
  };
  const remapped = normalSearchMod(source, { game: 'poe2' });
  assert.equal(remapped.type, 'explicit');
  assert.equal(remapped.sourceType, 'crafted');
  assert.equal(remapped.label, 'crafted');
  assert.equal(normalSearchMod(source, { game: 'poe2', baseMode: true }).type, 'crafted');
  assert.equal(normalSearchMod(source, { game: 'poe2', exactBase: true }).type, 'explicit');
  assert.equal(normalSearchMod(source, { game: 'poe1' }).type, 'explicit');
  for (const type of ['crafted', 'fractured', 'desecrated']) {
    const mapped = normalSearchMod({ type, label: type, text: source.text }, { game: 'poe2' });
    assert.equal(mapped.type, 'explicit', type);
    assert.equal(mapped.sourceType, type, type);
    assert.equal(mapped.label, type, type);
  }

  const stats = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_587431675', text: '#% increased Critical Hit Chance' },
        { id: 'explicit.stat_2375316951', text: '#% increased Critical Hit Chance' }
      ]
    },
    {
      id: 'crafted',
      entries: [
        { id: 'crafted.stat_2375316951', text: '#% increased Critical Hit Chance' }
      ]
    },
    {
      id: 'desecrated',
      entries: [
        {
          id: 'desecrated.stat_299996',
          text: '#% increased Attack Speed while your Companion is in your Presence'
        }
      ]
    }
  ]).byText;

  const crit = resolveMod(
    normalSearchMod({ text: source.text, type: 'crafted', values: [46] }, { game: 'poe2' }),
    stats,
    'explicit',
    { game: 'poe2' }
  );
  assert.equal(crit?.type, 'explicit');
  assert.ok(['explicit.stat_587431675', 'explicit.stat_2375316951'].includes(crit?.id));

  const companion = resolveMod(
    normalSearchMod({
      text: '12% increased Attack Speed while your Companion is in your Presence',
      type: 'desecrated',
      values: [12]
    }, { game: 'poe2' }),
    stats,
    'explicit',
    { game: 'poe2' }
  );
  // No explicit twin exists for this stat, so the explicit preference falls
  // back to its desecrated family.
  assert.equal(companion?.id, 'desecrated.stat_299996');
});

test('desecrated Life remaps to explicit in the PoE2 pseudo preset; price grouping uses pseudo total Life', () => {
  const parsed = parseItem(amuletWithDesecratedLife, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  const mod = parsed.item.mods.find((entry) => /maximum Life/i.test(entry.text));
  assert.equal(mod.type, 'desecrated');
  assert.equal(mod.label, 'desecrated');

  const stats = lifeStats();
  // EE2's initUiModFilters converts desecrated/crafted/fractured calculations
  // to the explicit family when the explicit twin exists. The original source
  // stays on the mod for the display badge.
  const effective = normalSearchMod(mod, { game: 'poe2' });
  assert.equal(effective.type, 'explicit');
  assert.equal(effective.sourceType, 'desecrated');
  assert.equal(effective.label, 'desecrated');
  const resolved = resolveMod(effective, stats.byText, effective.type, { game: 'poe2' });
  assert.equal(resolved?.id, 'explicit.stat_3299347043');
  assert.equal(resolved?.type, 'explicit');
  const rows = groupFilters(
    [{ mod: effective, stat: resolved }],
    { byId: stats.byId },
    { pseudo: false, game: 'poe2' }
  );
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
  assert.equal(andGroup.filters.some((filter) => /implicit/.test(filter.id)), false);

  // The price preset still aggregates the single source-specific Life roll
  // into pseudo total Life so it compares with ordinary explicit Life.
  const pseudoRows = groupFilters(
    [{ mod: effective, stat: resolved }],
    { byId: stats.byId },
    { game: 'poe2' }
  );
  assert.equal(pseudoRows.length, 1);
  assert.equal(pseudoRows[0].id, 'pseudo.pseudo_total_life');
  assert.equal(pseudoRows[0].pseudo, true);
  assert.equal(pseudoRows[0].roll, 106);
  const pseudoBody = buildQuery(parsed.item, [{ id: pseudoRows[0].id, min: 100 }], {
    category: 'accessory.amulet',
    game: 'poe2'
  });
  assert.deepEqual(
    pseudoBody.query.stats.find((group) => group.type === 'and').filters.map((filter) => filter.id),
    ['pseudo.pseudo_total_life']
  );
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

test('Trap Rearm time plural item text resolves to the singular implicit trade stat', () => {
  const index = buildIndex([
    {
      id: 'implicit',
      entries: [
        {
          id: 'implicit.stat_3394747091',
          text: 'Trap Rearm time is # second'
        }
      ]
    }
  ]).byText;
  const hit = resolveMod(
    { text: 'Trap Rearm time is 4 seconds', type: 'implicit', values: [4] },
    index,
    'implicit',
    { game: 'poe2' }
  );
  assert.equal(hit?.id, 'implicit.stat_3394747091');
  assert.equal(hit?.text, 'Trap Rearm time is # second');
  assert.equal(hit?.type, 'implicit');
});
