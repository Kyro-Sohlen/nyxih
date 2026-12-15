import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseItem } = require('../src/main/trade/item-parser.js');
const { classifyModHeader } = require('../src/main/trade/mod-headers.js');
const { buildIndex, resolveMod } = require('../src/main/trade/stats.js');
const { groupFilters } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

// Regression for the user's Crimson Amulet: a normal accuracy prefix whose
// affix name is "Hunter's". It must be explicit/prefix, never Hunter influence
// or an implicit filter.
const crimsonAmulet = `Item Class: Amulets
Rarity: Rare
Tempest Braid
Crimson Amulet
--------
Requires: Level 60 (unmet)
--------
Item Level: 79
--------
{ Implicit Modifier — Life }
3.8(2-4) Life Regeneration per second
--------
{ Prefix Modifier "Hoarder's" (Tier: 1) }
17(16-19)% increased Rarity of Items found
{ Desecrated Prefix Modifier "Rotund" (Tier: 3) — Life }
+106(100-119) to maximum Life
{ Prefix Modifier "Hunter's" (Tier: 2) — Attack }
+237(237-346) to Accuracy Rating
{ Suffix Modifier "of Battle" (Tier: 1) — Attack }
+3 to Level of all Melee Skills
{ Suffix Modifier "of Calamity" (Tier: 3) — Critical }
29(25-29)% increased Critical Hit Chance
{ Crafted Suffix Modifier "of Expulsion" (Tier: 3) — Chaos, Resistance }
+19(16-19)% to Chaos Resistance`;

test('quoted influence-like affix names never change a normal prefix/suffix source', () => {
  const names = ["Hunter's", "Shaper's", "Elder's", "Crusader's", "Redeemer's", "Warlord's"];
  for (const name of names) {
    assert.deepEqual(
      classifyModHeader(`{ Prefix Modifier "${name}" (Tier: 2) — Attack }`),
      { type: 'explicit', label: 'prefix' },
      name
    );
    assert.deepEqual(
      classifyModHeader(`{ Suffix Modifier "of the ${name.replace("'s", '')}" (Tier: 2) — Life }`),
      { type: 'explicit', label: 'suffix' },
      name
    );
  }
  // Real influence implicits and explicit source tags keep their labels.
  assert.deepEqual(classifyModHeader('{ Hunter Implicit Modifier }'), {
    type: 'implicit',
    label: 'hunter'
  });
  assert.deepEqual(classifyModHeader('{ Shaper Implicit Modifier }'), {
    type: 'implicit',
    label: 'shaper'
  });
  assert.deepEqual(classifyModHeader('{ Desecrated Prefix Modifier "Rotund" (Tier: 3) — Life }'), {
    type: 'desecrated',
    label: 'desecrated'
  });
  assert.deepEqual(classifyModHeader('{ Crafted Suffix Modifier "of Expulsion" (Tier: 3) — Chaos }'), {
    type: 'crafted',
    label: 'crafted'
  });
  assert.deepEqual(classifyModHeader('{ Master Crafted Suffix Modifier "of Craft" (Rank: 2) }'), {
    type: 'crafted',
    label: 'crafted'
  });
  assert.deepEqual(classifyModHeader('{ Foulborn Prefix Modifier }'), {
    type: 'explicit',
    label: 'foulborn'
  });
});

test('Hunter\'s accuracy is parsed as an explicit prefix and searches the explicit stat', () => {
  const parsed = parseItem(crimsonAmulet, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  const accuracy = parsed.item.mods.find((mod) => /Accuracy Rating/i.test(mod.text));
  assert.ok(accuracy, 'accuracy mod should parse');
  assert.equal(accuracy.type, 'explicit');
  assert.equal(accuracy.label, 'prefix');
  assert.equal(accuracy.affixType, 'prefix');
  assert.equal(accuracy.affix, "Hunter's");
  assert.equal(accuracy.tier, 2);
  assert.deepEqual(accuracy.values, [237]);
  assert.deepEqual(accuracy.bounds, { min: 237, max: 346 });
  assert.equal(parsed.item.mods.some((mod) => mod.type === 'implicit' && /Accuracy/.test(mod.text)), false);

  // The other affix sources remain intact.
  const life = parsed.item.mods.find((mod) => /maximum Life/i.test(mod.text));
  assert.equal(life.type, 'desecrated');
  assert.equal(life.label, 'desecrated');
  const crafted = parsed.item.mods.find((mod) => /Chaos Resistance/i.test(mod.text));
  assert.equal(crafted.type, 'crafted');
  assert.equal(crafted.label, 'crafted');

  // Synthetic trade stats: the implicity and explicit copies share a text.
  const stats = buildIndex([
    {
      id: 'implicit',
      entries: [{ id: 'implicit.stat_accuracy_test', text: '# to Accuracy Rating' }]
    },
    {
      id: 'explicit',
      entries: [{ id: 'explicit.stat_accuracy_test', text: '# to Accuracy Rating' }]
    }
  ]);
  const resolved = resolveMod(accuracy, stats.byText);
  assert.ok(resolved);
  assert.equal(resolved.type, 'explicit');
  assert.equal(resolved.id, 'explicit.stat_accuracy_test');

  // Price-check row keeps the prefix badge (P2), not Hunter (H2).
  const groups = groupFilters([{ mod: accuracy, stat: resolved }], { byId: stats.byId }, { pseudo: false });
  assert.equal(groups.length, 1);
  assert.equal(groups[0].id, 'explicit.stat_accuracy_test');
  assert.equal(groups[0].label, 'prefix');
  assert.equal(groups[0].implicitOnly, false);

  // The generated trade query must contain the explicit stat, not implicit.
  const body = buildQuery(parsed.item, [{ id: resolved.id, min: 237 }], { game: 'poe2' });
  const statFilters = body.query.stats.flatMap((group) => group.filters || []);
  assert.ok(statFilters.some((filter) => filter.id === 'explicit.stat_accuracy_test'));
  assert.equal(statFilters.some((filter) => filter.id === 'implicit.stat_accuracy_test'), false);

  // Demonstrates the pre-fix mistake: an implicit-labelled mod resolves to the
  // implicit stat. The parser must never label this affix that way.
  const wrong = resolveMod({ ...accuracy, type: 'implicit', label: 'hunter' }, stats.byText);
  assert.equal(wrong.id, 'implicit.stat_accuracy_test');
});
