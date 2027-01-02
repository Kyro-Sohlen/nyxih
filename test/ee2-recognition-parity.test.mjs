import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseItem } = require('../src/main/trade/item-parser.js');
const { buildIndex, resolveMod, wordedValueStat, loadStats } = require('../src/main/trade/stats.js');
const {
  priceCheck,
  groupFilters,
  normalSearchMod,
  matrixEntryAllowed,
  defaultVeiledItemLevelMins
} = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');
const { categoryFor, isEndgameClass } = require('../src/main/trade/categories.js');
const { buildClusterPlan } = require('../src/main/trade/cluster.js');
const { pseudoFor } = require('../src/main/trade/pseudo.js');

const POE2_CACHE = path.join(process.cwd(), '.smoke', 'cache');
const POE1_CACHE = path.join(process.cwd(), 'test', '.cache');

const previewPoe2 = (itemText) =>
  priceCheck({
    itemText,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: POE2_CACHE
  });

const previewPoe1 = (itemText) =>
  priceCheck({
    itemText,
    league: 'Standard',
    game: 'poe1',
    previewOnly: true,
    cacheDir: POE1_CACHE
  });

test('the unusable-item warning is never parsed as the unique name', () => {
  const raw = `Item Class: Helmets
Rarity: Unique
You cannot use this item. Its stats will be ignored
--------
Constricting Command
Viper Cap
--------
Evasion Rating: 179
--------
Requires: Level 38, 54 (unmet) Dex
--------
Item Level: 80
--------
{ Corruption Enhancement }
+23(20-30) to Spirit
--------
+18% to Fire Resistance (rune)
--------
{ Unique Modifier — Life }
+93(80-120) to maximum Life
--------
Corrupted`;
  const parsed = parseItem(raw, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.name, 'Constricting Command');
  assert.equal(parsed.item.baseType, 'Viper Cap');
  assert.equal(parsed.item.itemLevel, 80);

  const withoutWarning = parseItem(
    `Item Class: Helmets
Rarity: Unique
Constricting Command
Viper Cap
--------
Evasion Rating: 179
--------
Item Level: 80`,
    { game: 'poe2' }
  );
  assert.equal(withoutWarning.item.name, 'Constricting Command');
  assert.equal(withoutWarning.item.baseType, 'Viper Cap');
});

test('direct signed wording and polarity-based negation never double-negate', () => {
  const direct = wordedValueStat('Require 3 fewer enemies to be Surrounded');
  assert.equal(direct.value, -3);
  assert.equal(direct.negatesPrintedRoll, true);
  const polarity = wordedValueStat('3% reduced Attack Damage against Rare or Unique');
  assert.equal(polarity.value, -3);
  assert.equal(
    polarity.negatesPrintedRoll,
    undefined,
    'reduced→increased aliases rely on group.negated, not the direct signed-roll replacement'
  );
});

test('opposite direct wording families all carry their printed roll sign', () => {
  for (const text of [
    'Lose 3% of Life when you Block',
    'Removes 3 of your Life and Mana per Enemy Hit',
    'Removes 3 of your Mana per Enemy Hit',
    'Can have 3 fewer Traps placed at a time',
    'Retaliation Skills become Usable for 3% shorter',
    'Alert Level reduces by 3% per second',
    'While a Unique Enemy is in your Presence, Your Hits treat Fire Resistance as 3% higher than actual value'
  ]) {
    const worded = wordedValueStat(text);
    assert.equal(worded?.value, -3, text);
    assert.equal(worded?.negatesPrintedRoll, true, text);
  }
});

test('literal numbers in official stat templates are not collapsed into placeholders', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        {
          id: 'explicit.stat_test_per_10',
          text: '#% increased Attack Speed per 10 Dexterity'
        },
        {
          id: 'explicit.stat_test_per_20',
          text: '#% increased Attack Speed per 20 Dexterity'
        }
      ]
    }
  ]).byText;
  const resolve = (text) =>
    resolveMod({ text, type: 'explicit' }, index, 'explicit', { game: 'poe2' })?.id;
  assert.equal(resolve('5% increased Attack Speed per 20 Dexterity'), 'explicit.stat_test_per_20');
  assert.equal(resolve('5% increased Attack Speed per 10 Dexterity'), 'explicit.stat_test_per_10');
});

test('APT Instant Recovery merges the percent-recovery stat at value 100', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_1526933524', text: 'Instant Recovery' },
        { id: 'explicit.stat_2503377690', text: '#% of Recovery applied Instantly' }
      ]
    }
  ]).byText;
  const mod = { text: 'Instant Recovery', type: 'explicit' };
  const stat = resolveMod(mod, index, 'explicit', { game: 'poe1' });
  assert.equal(stat.id, 'explicit.stat_2503377690');
  assert.deepEqual(mod.values, [100]);
  assert.ok(stat.alternatives.includes('explicit.stat_1526933524'));
  const query = buildQuery({}, [{ id: stat.id, min: 100, orIds: stat.alternatives }], {
    game: 'poe1'
  }).query;
  const merged = query.stats.find((group) => group.type === 'count');
  assert.deepEqual(merged.filters.find((entry) => entry.id === stat.id).value, { min: 100 });
  assert.equal(
    merged.filters.find((entry) => entry.id === 'explicit.stat_1526933524').value,
    undefined,
    'the flag alternative is unvalued, like APT {empty_if_100}'
  );
  const poisonIndex = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_2894297982', text: 'Your Chaos Damage has #% chance to Poison Enemies' },
        { id: 'explicit.stat_3549040753', text: 'Your Chaos Damage Poisons Enemies' }
      ]
    }
  ]).byText;
  const poison = resolveMod(
    { text: 'Your Chaos Damage Poisons Enemies', type: 'explicit' },
    poisonIndex,
    'explicit',
    { game: 'poe1' }
  );
  assert.equal(poison.id, 'explicit.stat_2894297982');
  assert.ok(poison.alternatives.includes('explicit.stat_3549040753'));
  for (const [plain, percent, primaryId, altId] of [
    [
      'Gain a Flask Charge when you deal a Critical Strike',
      '#% chance to gain a Flask Charge when you deal a Critical Strike',
      'explicit.stat_3738001379',
      'explicit.stat_1546046884'
    ],
    [
      'Gain a Frenzy Charge on Critical Strike',
      '#% chance to gain a Frenzy Charge on Critical Strike',
      'explicit.stat_3032585258',
      'explicit.stat_398702949'
    ],
    [
      'Curse Enemies with Vulnerability on Hit',
      '#% chance to Curse Enemies with Vulnerability on Hit',
      'explicit.stat_2213584313',
      'explicit.stat_3967845372'
    ]
  ]) {
    const mergeIndex = buildIndex([
      { id: 'explicit', entries: [{ id: primaryId, text: percent }, { id: altId, text: plain }] }
    ]).byText;
    const merged = resolveMod({ text: plain, type: 'explicit' }, mergeIndex, 'explicit', {
      game: 'poe1'
    });
    assert.equal(merged.id, primaryId, plain);
    assert.ok(merged.alternatives.includes(altId), plain);
  }
  for (const [plain, percent, primaryId, altId] of [
    [
      'Curse Enemies with Elemental Weakness on Hit',
      '#% chance to Curse Enemies with Elemental Weakness on Hit',
      'enchant.stat_636057969',
      'explicit.stat_2028847114'
    ],
    [
      'Curse Enemies with Enfeeble on Hit',
      '#% chance to Curse Enemies with Enfeeble on Hit',
      'enchant.stat_1516661546',
      'implicit.stat_1625819882'
    ],
    [
      'Hits ignore Enemy Physical Damage Reduction',
      'Hits have #% chance to ignore Enemy Physical Damage Reduction',
      'explicit.stat_2839577586',
      'enchant.stat_942531362'
    ]
  ]) {
    const mergeIndex = buildIndex([
      { id: primaryId.split('.')[0], entries: [{ id: primaryId, text: percent }] },
      { id: altId.split('.')[0], entries: [{ id: altId, text: plain }] }
    ]).byText;
    const merged = resolveMod({ text: plain, type: altId.split('.')[0] }, mergeIndex, altId.split('.')[0], {
      game: 'poe1'
    });
    assert.equal(merged.id, primaryId, plain);
    assert.ok(merged.alternatives.includes(altId), plain);
  }
  for (const [text, primaryId, flagId] of [
    ['Curse Enemies with Flammability on Hit', 'explicit.stat_654274615', 'explicit.stat_338121249'],
    ['Curse Enemies with Temporal Chains on Hit', 'explicit.stat_4139135963', 'explicit.stat_3433724931'],
    ['Chaos Damage taken does not bypass Energy Shield', 'explicit.stat_1865744989', 'explicit.stat_1119465199']
  ]) {
    const mergeIndex = buildIndex([
      { id: 'explicit', entries: [{ id: flagId, text }, { id: primaryId, text }] }
    ]).byText;
    const merged = resolveMod({ text, type: 'explicit' }, mergeIndex, 'explicit', {
      game: 'poe1'
    });
    assert.equal(merged.id, primaryId, `${text}: APT returns the percent primary`);
    assert.ok(merged.alternatives.includes(flagId), `${text}: flag is the empty-if-100 alt`);
  }
});

test('APT flag-merges turn an exact roll into the value stat plus an empty flag alternative', () => {
  for (const [exact, primary, value, expectedId, altId, type] of [
    [
      '+40% to Maximum Effect of Shock',
      '+#% to Maximum Effect of Shock',
      40,
      'enchant.stat_4264358613',
      'explicit.stat_4007740198',
      'explicit'
    ],
    [
      'Cast Level 20 Fire Burst on Hit',
      'Cast Level # Fire Burst on Hit',
      20,
      'enchant.stat_1606553462',
      'explicit.stat_1621470436',
      'explicit'
    ],
    [
      'Enemies Frozen by you take 20% increased Damage',
      'Enemies Frozen by you take #% increased Damage',
      20,
      'explicit.stat_1588094148',
      'explicit.stat_849085925',
      'explicit'
    ],
    [
      'Shocks you inflict spread to other Enemies within 1.5 metres',
      'Shocks you inflict spread to other Enemies within # metre',
      1.5,
      'implicit.stat_424549222',
      'implicit.stat_1640259660',
      'implicit'
    ],
    [
      'Grants Immunity to Ignite for 4 seconds if used while Ignited\nRemoves all Burning when used',
      'Grants Immunity to Ignite for # seconds if used while Ignited\nRemoves all Burning when used',
      4,
      'explicit.stat_2361218755',
      'explicit.stat_2695527599',
      'explicit'
    ]
  ]) {
    const primaryType = expectedId.split('.')[0];
    const altType = altId.split('.')[0];
    const groups = [];
    for (const [id, text] of [[expectedId, primary], [altId, exact]]) {
      const group = { id: id.split('.')[0], entries: [] };
      const found = groups.find((entry) => entry.id === group.id);
      (found || (groups.push(group), group)).entries.push({ id, text });
    }
    const mergeIndex = buildIndex(groups).byText;
    const merged = resolveMod({ text: exact, type, values: [value] }, mergeIndex, type, {
      game: 'poe1'
    });
    assert.equal(merged.id, expectedId, exact);
    assert.ok(merged.alternatives.includes(altId), exact);
  }
});

test('printed plural charm wording resolves the official (Global) template', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [{ id: 'explicit.stat_test_charm_slots', text: '# Charm Slot (Global)' }]
    }
  ]).byText;
  assert.equal(
    resolveMod({ text: '5 Charm Slots', type: 'explicit' }, index, 'explicit', { game: 'poe2' })?.id,
    'explicit.stat_test_charm_slots'
  );
});

test('opposite increased/reduced wording is negated in the generated trade query', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        {
          id: 'explicit.stat_test_mana_cost',
          text: '#% reduced Mana Cost of Skills'
        }
      ]
    }
  ]);
  const mod = {
    text: '15% increased Mana Cost of Skills',
    type: 'explicit',
    values: [15],
    display: '15% increased Mana Cost of Skills'
  };
  const stat = resolveMod(mod, index.byText, 'explicit', { game: 'poe2' });
  assert.equal(stat?.id, 'explicit.stat_test_mana_cost');
  assert.equal(stat?.text, '#% reduced Mana Cost of Skills');
  const groups = groupFilters([{ mod, stat }], { byText: index.byText, byId: index.byId }, {
    pseudo: false,
    game: 'poe2'
  });
  assert.equal(groups.length, 1);
  assert.equal(groups[0].negated, true, 'increased printed versus reduced official wording flips the numeric sign');
  const body = buildQuery(
    { rarity: 'rare', itemClass: 'Rings', baseType: 'Iron Ring', name: 'Dread Loop' },
    [{ id: groups[0].id, min: groups[0].roll, negated: groups[0].negated }],
    { game: 'poe2', category: 'accessory.ring' }
  );
  assert.deepEqual(body.query.stats[0].filters[0].value, { max: -15 });
});

test('same-text duplicate synthetic stats follow EE2 matcher order instead of OR-merging', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_test_spirit_a', text: '#% increased Spirit' },
        { id: 'explicit.stat_test_spirit_b', text: '#% increased Spirit' }
      ]
    }
  ]);
  const mod = {
    text: '5% increased Spirit',
    type: 'explicit',
    values: [5],
    display: '5% increased Spirit'
  };
  const stat = resolveMod(mod, index.byText, 'explicit', { game: 'poe2' });
  assert.equal(stat.id, 'explicit.stat_test_spirit_a');
  assert.equal(stat.alternatives, undefined, 'unknown duplicate ids have no EE2 metadata alternatives');
  const groups = groupFilters([{ mod, stat }], { byId: index.byId }, { pseudo: false, game: 'poe2' });
  assert.equal(groups[0].orIds, undefined);
  const body = buildQuery(
    { rarity: 'rare', itemClass: 'Rings', baseType: 'Iron Ring', name: 'Dread Loop' },
    [{ id: groups[0].id, min: groups[0].roll, orIds: groups[0].orIds }],
    { game: 'poe2', category: 'accessory.ring' }
  );
  assert.equal(body.query.stats.length, 1);
  assert.equal(body.query.stats[0].type, 'and');
  assert.deepEqual(
    body.query.stats[0].filters.map((entry) => entry.id),
    ['explicit.stat_test_spirit_a']
  );
  assert.deepEqual(body.query.stats[0].filters[0].value, { min: 5 });
});

test('same-text duplicate trade ids listed together in EE2 metadata are OR-merged', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_3336230913', text: '# to maximum Runic Ward' },
        { id: 'explicit.stat_774059442', text: '# to maximum Runic Ward' }
      ]
    }
  ]);
  const mod = {
    text: '50 to maximum Runic Ward',
    type: 'explicit',
    values: [50],
    display: '50 to maximum Runic Ward'
  };
  const stat = resolveMod(mod, index.byText, 'explicit', { game: 'poe2' });
  assert.equal(stat.id, 'explicit.stat_3336230913');
  assert.deepEqual(stat.alternatives, [
    'explicit.stat_3336230913',
    'explicit.stat_774059442'
  ]);
  const groups = groupFilters([{ mod, stat }], { byId: index.byId }, { pseudo: false, game: 'poe2' });
  assert.deepEqual(groups[0].orIds, stat.alternatives);
  const body = buildQuery(
    { rarity: 'rare', itemClass: 'Rings', baseType: 'Iron Ring', name: 'Dread Loop' },
    [{ id: groups[0].id, min: groups[0].roll, orIds: groups[0].orIds }],
    { game: 'poe2', category: 'accessory.ring' }
  );
  const group = body.query.stats.find((entry) => entry.type === 'count');
  assert.deepEqual(
    group.filters.map((entry) => entry.id),
    ['explicit.stat_3336230913', 'explicit.stat_774059442']
  );
  assert.deepEqual(group.value, { min: 1 });
});

test('same-text optionized allocations pick the EE2 option ID instead of OR-merging duplicates', () => {
  for (const [text, optionId, otherId] of [
    ['Allocates Strike True', '19183', '45177'],
    ['Allocates Devastation', '1155', '48006']
  ]) {
    const index = buildIndex([
      {
        id: 'explicit',
        entries: [
          { id: `explicit.stat_2954116742|${otherId}`, text },
          { id: `explicit.stat_2954116742|${optionId}`, text }
        ]
      }
    ]).byText;
    const stat = resolveMod({ text, type: 'explicit' }, index, 'explicit', { game: 'poe2' });
    assert.equal(stat.id, `explicit.stat_2954116742|${optionId}`, text);
    assert.equal(stat.alternatives, undefined, `${text}: selected option is not OR-merged`);
  }
});

test('same-text skill-level options pick the first EE2 matcher option without OR-merging', () => {
  for (const [text, optionId, otherId] of [
    ['+# to Level of all Skeletal Sniper Skills', '160', '161'],
    ['+# to Level of all Herald of Blood Skills', '186', '199'],
    ['+# to Level of all Tamed Companion Skills', '193', '201']
  ]) {
    const index = buildIndex([
      {
        id: 'explicit',
        entries: [
          { id: `explicit.stat_448592698|${otherId}`, text },
          { id: `explicit.stat_448592698|${optionId}`, text }
        ]
      }
    ]).byText;
    const stat = resolveMod({ text, type: 'explicit', values: [5] }, index, 'explicit', {
      game: 'poe2'
    });
    assert.equal(stat.id, `explicit.stat_448592698|${optionId}`, text);
    assert.equal(stat.alternatives, undefined, `${text}: selected option is not OR-merged`);
  }
});

test('same-text PoE1 curse-effect enchant picks APT option 55 instead of OR-merging 25/55', () => {
  const text = 'Added Small Passive Skills grant: 2% increased Effect of your Curses';
  const index = buildIndex([
    {
      id: 'enchant',
      entries: [
        { id: 'enchant.stat_3948993189|25', text },
        { id: 'enchant.stat_3948993189|55', text }
      ]
    }
  ]).byText;
  const stat = resolveMod({ text, type: 'enchant' }, index, 'enchant', { game: 'poe1' });
  assert.equal(stat.id, 'enchant.stat_3948993189|55');
  assert.equal(stat.alternatives, undefined);
});

test('APT plain Onslaught-on-Kill wording resolves the 100% chance stat pair', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_3023957681', text: '#% chance to gain Onslaught for 4 seconds on Kill' },
        { id: 'explicit.stat_665823128', text: '#% chance to gain Onslaught for 4 seconds on Kill' }
      ]
    }
  ]).byText;
  const mod = { text: 'Gain Onslaught for 4 seconds on Kill', type: 'explicit' };
  const stat = resolveMod(mod, index, 'explicit', { game: 'poe1' });
  assert.equal(stat.id, 'explicit.stat_3023957681');
  assert.ok(stat.alternatives.includes('explicit.stat_665823128'));
  assert.deepEqual(mod.values, [100]);
  const index10 = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_2453026567', text: '#% chance to gain Onslaught for 10 seconds on Kill' }
      ]
    }
  ]).byText;
  const mod10 = { text: 'Gain Onslaught for 10 seconds on Kill', type: 'explicit' };
  const stat10 = resolveMod(mod10, index10, 'explicit', { game: 'poe1' });
  assert.equal(stat10.id, 'explicit.stat_2453026567');
  assert.deepEqual(mod10.values, [100]);
});

test('APT fixed-value Projectiles Pierce wording keeps the requested source family', () => {
  for (const type of ['implicit', 'fractured', 'crafted', 'enchant']) {
    const index = buildIndex([
      { id: type, entries: [{ id: `${type}.stat_2067062068`, text: 'Projectiles Pierce # additional Targets' }] }
    ]).byText;
    const stat = resolveMod(
      { text: 'Projectiles Pierce an additional Target', type },
      index,
      type,
      { game: 'poe1' }
    );
    assert.equal(stat.id, `${type}.stat_2067062068`, type);
  }
});

test('worded fixed values resolve to their official 100% chance stats', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_test_poison', text: '#% chance to Poison on Hit' },
        { id: 'explicit.stat_test_avoid_cold', text: '#% chance to Avoid Cold Damage from Hits' },
        { id: 'explicit.stat_test_fork', text: 'Projectiles have #% chance to Fork' },
        { id: 'explicit.stat_test_trigger', text: '#% chance for Trigger skills to refund half of Energy Spent' }
      ]
    },
    {
      id: 'implicit',
      entries: [{ id: 'implicit.stat_test_maim', text: '#% chance to Maim on Hit' }]
    }
  ]).byText;
  const poison = { text: 'Always Poison on Hit', type: 'explicit', values: [] };
  const poisonStat = resolveMod(poison, index, 'explicit', { game: 'poe2' });
  assert.equal(poisonStat?.id, 'explicit.stat_test_poison');
  assert.deepEqual(poison.values, [100]);

  const avoid = { text: 'Avoid Cold Damage from Hits', type: 'explicit', values: [] };
  const avoidStat = resolveMod(avoid, index, 'explicit', { game: 'poe2' });
  assert.equal(avoidStat?.id, 'explicit.stat_test_avoid_cold');
  assert.deepEqual(avoid.values, [100]);

  const maim = { text: 'Maim on Hit', type: 'implicit', values: [] };
  assert.equal(resolveMod(maim, index, 'implicit', { game: 'poe2' })?.id, 'implicit.stat_test_maim');
  assert.deepEqual(maim.values, [100]);

  const fork = { text: 'Projectiles Fork', type: 'explicit', values: [] };
  assert.equal(resolveMod(fork, index, 'explicit', { game: 'poe2' })?.id, 'explicit.stat_test_fork');
  assert.deepEqual(fork.values, [100]);

  const trigger = { text: 'Trigger skills refund half of Energy spent', type: 'explicit', values: [] };
  assert.equal(resolveMod(trigger, index, 'explicit', { game: 'poe2' })?.id, 'explicit.stat_test_trigger');
  assert.deepEqual(trigger.values, [100]);
});

test('EE2 context selectors choose the exact Spirit, Dazes and Shrine stat twin', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_3984865854', text: '#% increased Spirit' },
        { id: 'explicit.stat_1416406066', text: '#% increased Spirit' },
        { id: 'explicit.stat_2933846633', text: 'Dazes on Hit' },
        { id: 'explicit.stat_3146310524', text: 'Dazes on Hit' },
        {
          id: 'explicit.stat_2879778895',
          text: 'Every 10 seconds, gain a random non-damaging Shrine buff for 20 seconds'
        },
        {
          id: 'explicit.stat_2625554454',
          text: 'Every 10 seconds, gain a random non-damaging Shrine buff for 20 seconds'
        }
      ]
    },
    {
      id: 'rune',
      entries: [
        { id: 'rune.stat_2704225257', text: '# to Spirit' },
        { id: 'rune.stat_3981240776', text: '# to Spirit' }
      ]
    }
  ]).byText;
  const resolve = (text, type, options) =>
    resolveMod({ text, type }, index, type, { game: 'poe2', ...options })?.id;
  assert.equal(
    resolve('5% increased Spirit', 'explicit', { itemClass: 'Sceptres' }),
    'explicit.stat_3984865854'
  );
  assert.equal(
    resolve('5% increased Spirit', 'explicit', { itemClass: 'Rings' }),
    'explicit.stat_1416406066'
  );
  assert.equal(
    resolve('Dazes on Hit', 'explicit', { itemClass: 'Two Hand Maces' }),
    'explicit.stat_2933846633'
  );
  assert.equal(
    resolve('Dazes on Hit', 'explicit', { itemClass: 'Rings' }),
    'explicit.stat_3146310524'
  );
  assert.equal(
    resolve('Every 10 seconds, gain a random non-damaging Shrine buff for 20 seconds', 'explicit', {
      itemClass: 'Two Hand Maces'
    }),
    'explicit.stat_2879778895'
  );
  assert.equal(
    resolve('Every 10 seconds, gain a random non-damaging Shrine buff for 20 seconds', 'explicit', {
      itemClass: 'Rings'
    }),
    'explicit.stat_2625554454'
  );
  assert.equal(
    resolve('+5 to Spirit', 'rune', { itemClass: 'Body Armours' }),
    'rune.stat_2704225257'
  );
});

test('defaultAllSelected is a false-by-default setting wired to price checks', () => {
  const settings = fs.readFileSync(new URL('../src/main/settings.js', import.meta.url), 'utf8');
  const ipc = fs.readFileSync(new URL('../src/main/ipc.js', import.meta.url), 'utf8');
  const view = fs.readFileSync(new URL('../src/renderer/js/views/settings.js', import.meta.url), 'utf8');
  assert.match(settings, /defaultAllSelected:\s*false/);
  assert.match(ipc, /settings\.trade\?\.defaultAllSelected === true/);
  assert.match(view, /id="default-all-selected"/);
  assert.match(view, /trade:\s*\{\s*defaultAllSelected:\s*defaultAllSelected\.checked\s*\}/);
});

test('unrevealed Abyss prefix/suffix placeholders become visible editable count rows and drive the trade query', async () => {
  const raw = [
    'Item Class: Jewels',
    'Rarity: Unique',
    'Heart of the Well',
    'Diamond',
    '--------',
    'Limited to: 1',
    '--------',
    'Item Level: 73',
    '--------',
    '{ Prefix Modifier "Veiled" }',
    'Desecrated Prefix',
    '{ Prefix Modifier "Veiled" }',
    'Desecrated Prefix',
    '{ Suffix Modifier "Veiled" }',
    'Desecrated Suffix',
    '{ Suffix Modifier "Veiled" }',
    'Desecrated Suffix',
    '{ Suffix Modifier "Veiled" }',
    'Desecrated Suffix'
  ].join('\n');
  const parsed = parseItem(raw, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.isVeiled, true);
  assert.deepEqual(parsed.item.veiledMods, ['prefix', 'prefix', 'suffix', 'suffix', 'suffix']);
  assert.equal(parsed.item.mods.length, 5);
  assert.ok(parsed.item.mods.every((mod) => mod.type === 'veiled'));

  const preview = await previewPoe2(raw);
  assert.equal(preview.ok, true);
  const prefix = preview.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_unrevealed_prefix_mods');
  const suffix = preview.filters.find((filter) => filter.id === 'pseudo.pseudo_number_of_unrevealed_suffix_mods');
  assert.equal(prefix?.display, '2 Unrevealed Prefix Modifiers');
  assert.equal(suffix?.display, '3 Unrevealed Suffix Modifiers');
  assert.equal(prefix?.enabled, true);
  assert.equal(suffix?.enabled, true);
  assert.equal(prefix?.min, 2);
  assert.equal(suffix?.min, 3);
  assert.equal(preview.filters.some((filter) => filter.id.includes('desecrated.stat_')), false);
  assert.equal(preview.filters.some((filter) => filter.id === 'pseudo.pseudo_number_of_unrevealed_mods'), false, 'no redundant total row when prefix and suffix counts are known');
  assert.deepEqual(preview.unmatched, [], 'placeholder text is not reported as an unmatched modifier');
  const body = buildQuery(preview.item, preview.filters, {
    game: 'poe2',
    category: preview.category,
    exactBase: preview.exactBase
  });
  assert.deepEqual(body.query.filters?.misc_filters?.filters?.veiled, { option: 'true' }, 'PoE2 keeps the official Unrevealed property beside the exact visible counts');
  const counts = Object.fromEntries(body.query.stats
    .flatMap((group) => group.filters || [])
    .map((filter) => [filter.id, filter.value]));
  assert.deepEqual(counts['pseudo.pseudo_number_of_unrevealed_prefix_mods'], { min: 2, max: 2 });
  assert.deepEqual(counts['pseudo.pseudo_number_of_unrevealed_suffix_mods'], { min: 3, max: 3 });
  assert.equal(counts['pseudo.pseudo_number_of_unrevealed_mods'], undefined, 'the old hidden total is not duplicated');
  assert.deepEqual(
    defaultVeiledItemLevelMins({ ...preview.item, rarity: 'rare', itemLevel: 78 }, {}, {}),
    { 'misc.ilvl': 78 },
    'non-unique veiled PoE2 items default to their item-level market'
  );
  assert.deepEqual(
    defaultVeiledItemLevelMins(preview.item, {}, {}),
    {},
    'unique veiled items keep the veiled flag rather than the item-level default'
  );
  const rareBody = buildQuery(
    { ...preview.item, rarity: 'rare' },
    [{ id: 'misc.ilvl', min: 78 }],
    { game: 'poe2', category: preview.category }
  ).query;
  assert.deepEqual(rareBody.filters.misc_filters.filters.veiled, { option: 'true' }, 'Unrevealed applies to every rarity, not only uniques');
  assert.deepEqual(rareBody.filters.type_filters.filters.ilvl, { min: 78 });
});

test('a headerless (enchant) high-value anointment before the first advanced header is kept and resolved', async () => {
  const raw = [
    'Item Class: Amulets',
    'Rarity: Rare',
    'Dread Locket',
    'Gold Amulet',
    '--------',
    'Item Level: 80',
    '--------',
    'Allocates Spaghettification (enchant)',
    '--------',
    '{ Implicit Modifier }',
    '18(12-20)% increased Rarity of Items found'
  ].join('\n');
  const parsed = parseItem(raw, { game: 'poe2' });
  assert.deepEqual(parsed.item.mods.map((mod) => mod.type), ['enchant', 'implicit']);
  assert.equal(parsed.item.mods[0].text, 'Allocates Spaghettification');
  const preview = await previewPoe2(raw);
  assert.equal(preview.ok, true);
  const anointment = preview.filters.find((filter) => filter.id === 'enchant.stat_2954116742|34473');
  assert.ok(anointment);
  assert.equal(anointment.enabled, true, 'EE2 keeps high-value anointments visible and ticked');
  assert.ok(preview.filters.some((filter) => filter.id === 'implicit.stat_3917489142'));
  assert.deepEqual(preview.unmatched, []);
});

test('(added rune) is normalized to the Rune trade family', () => {
  const parsed = parseItem(
    [
      'Item Class: Gloves',
      'Rarity: Rare',
      'Test Gloves',
      'Silk Gloves',
      '--------',
      'Item Level: 80',
      '--------',
      'Adds 1 to 10 Lightning Damage (added rune)'
    ].join('\n'),
    { game: 'poe2' }
  );
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.mods[0].type, 'rune');
  assert.equal(parsed.item.mods[0].text, 'Adds 1 to 10 Lightning Damage');
});

test('plain explicit mods on Relic bases resolve in the Sanctum trade family', async () => {
  const raw = [
    'Item Class: Relics',
    'Rarity: Rare',
    'Test Relic',
    'Urn Relic',
    '--------',
    'Item Level: 80',
    '--------',
    '{ Prefix Modifier "Rotund" (Tier: 1) — Life }',
    '20% increased maximum Life'
  ].join('\n');
  const parsed = parseItem(raw, { game: 'poe2' });
  assert.equal(parsed.item.mods[0].type, 'sanctified');
  const preview = await previewPoe2(raw);
  assert.ok(preview.filters.some((filter) => filter.id === 'sanctum.stat_1200789871'));
  assert.equal(preview.filters.some((filter) => filter.id === 'explicit.stat_983749596'), false);
  assert.equal(normalSearchMod({ type: 'sanctified' }, { game: 'poe2', exactBase: false }).type, 'sanctified');
  assert.equal(matrixEntryAllowed({ type: 'sanctified' }, { type: 'explicit' }), false);
  assert.equal(matrixEntryAllowed({ type: 'sanctified' }, { type: 'sanctum' }), true);
});

test('PoE1 Relic explicit mods choose the exclusive Sanctum twin when both families exist', async () => {
  const raw = [
    'Item Class: Relics',
    'Rarity: Rare',
    'Test Relic',
    'Urn Relic',
    '--------',
    'Item Level: 80',
    '--------',
    '{ Prefix Modifier "Rotund" (Tier: 1) — Damage }',
    'Monsters take 10% increased Damage'
  ].join('\n');
  const preview = await previewPoe1(raw);
  assert.equal(preview.ok, true);
  assert.ok(preview.filters.some((filter) => filter.id === 'sanctum.stat_2549512259'));
  assert.equal(preview.filters.some((filter) => filter.id === 'explicit.stat_3007862517'), false);
});

test('PoE2 shield subtypes, PoE1 Memories and Cluster Jewels use their dedicated categories', () => {
  assert.equal(categoryFor('Tower Shields', null, 'poe2'), 'armour.towershield');
  assert.equal(categoryFor('Crest Shields', null, 'poe2'), 'armour.crestshield');
  assert.equal(categoryFor('Targes', null, 'poe2'), 'armour.targe');
  assert.equal(categoryFor('Memories', null, 'poe1'), 'memoryline');
  assert.equal(categoryFor('Sanctified Relics', null, 'poe1'), 'sanctum.relic');
  assert.equal(isEndgameClass('Memories', 'poe1'), true);
  assert.equal(isEndgameClass('Sanctified Relics', 'poe1'), true);
  assert.equal(isEndgameClass('Memories', 'poe2'), false);

  const item = {
    itemClass: 'Jewels',
    rarity: 'rare',
    baseType: 'Large Cluster Jewel',
    itemLevel: 84,
    raw: 'Adds 8 Passive Skills',
    mods: []
  };
  const plan = buildClusterPlan(item, { index: new Map() }, {});
  assert.equal(plan.query.filters.type_filters.filters.category.option, 'jewel.cluster');
});

test('PoE2 crossbows exclude the Trarthan Cannon implicit with EE2\'s NOT group', () => {
  const body = buildQuery(
    {
      rarity: 'rare',
      itemClass: 'Crossbows',
      baseType: 'Dyad Crossbow',
      tradeBase: 'Dyad Crossbow',
      name: 'Dread Stringer'
    },
    [],
    { game: 'poe2', category: 'weapon.crossbow' }
  );
  const notGroup = body.query.stats.find((group) => group.type === 'not');
  assert.deepEqual(notGroup, {
    type: 'not',
    disabled: false,
    filters: [
      { id: 'implicit.stat_3663551379', disabled: false, hide: false }
    ]
  });

  const cannon = buildQuery(
    {
      rarity: 'rare',
      itemClass: 'Crossbows',
      baseType: 'Trarthan Cannon',
      tradeBase: 'Trarthan Cannon',
      name: 'Dread Cannon'
    },
    [],
    { game: 'poe2', category: 'weapon.crossbow' }
  );
  assert.equal(cannon.query.stats.some((group) => group.type === 'not'), false);
});

test('cluster passive count brackets follow the current optimal-count rules', () => {
  const cluster = (size, count) =>
    buildClusterPlan(
      {
        itemClass: 'Jewels',
        rarity: 'rare',
        baseType: `${size} Cluster Jewel`,
        itemLevel: 84,
        raw: `Adds ${count} Passive Skills`,
        mods: []
      },
      { index: new Map() },
      {}
    );
  const bounds = (size, count) => {
    const filter = cluster(size, count).filters.find(
      (entry) => entry.id === 'enchant.stat_3086156145'
    );
    return [filter?.min, filter?.max ?? null];
  };
  assert.deepEqual(bounds('Large', 8), [8, 8]);
  assert.deepEqual(bounds('Large', 10), [10, null]);
  assert.deepEqual(bounds('Large', 12), [12, null]);
  assert.deepEqual(bounds('Medium', 4), [4, 5]);
  assert.deepEqual(bounds('Medium', 5), [5, 5]);
  assert.deepEqual(bounds('Medium', 6), [6, null]);
  assert.deepEqual(bounds('Small', 2), [2, 2]);
  assert.deepEqual(bounds('Small', 3), [3, null]);
});

test('pseudo aggregation recognizes attribute, ES%, movement and chaos-combo rules', () => {
  assert.equal(pseudoFor('# to Strength')?.id, 'pseudo.pseudo_total_strength');
  assert.equal(pseudoFor('# to all Attributes')?.id, 'pseudo.pseudo_total_all_attributes');
  assert.equal(pseudoFor('#% increased maximum Energy Shield')?.id, 'pseudo.pseudo_increased_energy_shield');
  assert.equal(pseudoFor('#% increased Movement Speed')?.id, 'pseudo.pseudo_increased_movement_speed');
  assert.equal(pseudoFor('#% to Fire and Chaos Resistances')?.id, 'pseudo.pseudo_total_chaos_resistance');
});

test('PoE2 item-level Sanctified flag is parsed but not sent as a misc filter', () => {
  const parsed = parseItem(
    [
      'Item Class: Rings',
      'Rarity: Rare',
      'Test Band',
      'Iron Ring',
      '--------',
      'Item Level: 80',
      '--------',
      'Sanctified',
      '--------',
      '10% increased Rarity of Items found'
    ].join('\n'),
    { game: 'poe2' }
  );
  assert.equal(parsed.item.sanctified, true);
  const body = buildQuery(parsed.item, [], { game: 'poe2', category: 'accessory.ring' });
  assert.equal(
    body.query.filters?.misc_filters?.filters?.sanctified,
    undefined,
    'EE2 parity: the PoE2 trade query has no sanctified flag'
  );
  const poe1 = buildQuery(
    { rarity: 'rare', itemClass: 'Rings', baseType: 'Iron Ring', name: 'Test Band', sanctified: true, mods: [] },
    [],
    { game: 'poe1', category: 'accessory.ring' }
  );
  assert.deepEqual(
    poe1.query.filters?.misc_filters?.filters?.sanctified,
    { option: 'true' },
    'the PoE1 sanctified filter still maps the parsed flag'
  );
});

test('Mirrored item state is sent as a true misc filter', () => {
  const body = buildQuery(
    {
      rarity: 'unique',
      itemClass: 'Rings',
      baseType: 'Ring',
      name: "Kalandra's Touch",
      mirrored: true,
      mods: []
    },
    [],
    { game: 'poe1', category: 'accessory.ring' }
  );
  assert.deepEqual(body.query.filters?.misc_filters?.filters?.mirrored, { option: 'true' });
});

test('advanced trailing option text in parentheses selects the exact optionized stat', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        {
          id: 'explicit.stat_test_tribute|24',
          text: 'Glorifying the defilement of # souls in tribute to Amanamu\nPassives in radius are Conquered by the Abyssals'
        },
        {
          id: 'explicit.stat_test_tribute|28',
          text: 'Glorifying the defilement of # souls in tribute to Ulaman\nPassives in radius are Conquered by the Abyssals'
        }
      ]
    }
  ]).byText;
  const stat = resolveMod(
    {
      text: 'Glorifying the defilement of 6179 souls in tribute to Amanamu(Amanamu-Ulaman)\nPassives in radius are Conquered by the Abyssals',
      type: 'explicit'
    },
    index,
    'explicit',
    { game: 'poe2' }
  );
  assert.equal(stat?.id, 'explicit.stat_test_tribute|24');
});

test('weapon/armour/flask context selectors pick EE2-exact duplicate stats; tablet/map essence wording shares the official twin', () => {
  const entries = [
    { id: 'explicit.stat_210067635', text: '#% increased Attack Speed' },
    { id: 'explicit.stat_681332047', text: '#% increased Attack Speed' },
    { id: 'explicit.stat_4052037485', text: '# to maximum Energy Shield' },
    { id: 'explicit.stat_3489782002', text: '# to maximum Energy Shield' },
    { id: 'explicit.stat_1256719186', text: '#% increased Duration (Flask)' },
    { id: 'explicit.stat_2541588185', text: '#% increased Duration (Charm)' },
    { id: 'explicit.stat_395808938', text: 'Map contains an additional Essence' },
    { id: 'explicit.stat_2162684861', text: 'Map contains an additional Essence' },
    { id: 'explicit.stat_2582079000', text: 'Has # Charm Slot' },
    { id: 'explicit.stat_1416292992', text: 'Has # Charm Slot' }
  ];
  const index = buildIndex([{ id: 'explicit', entries }]).byText;
  const resolve = (text, options) =>
    resolveMod({ text, type: 'explicit' }, index, 'explicit', { game: 'poe2', ...options })?.id;
  assert.equal(resolve('17% increased Attack Speed', { itemClass: 'Wands' }), 'explicit.stat_210067635');
  assert.equal(resolve('17% increased Attack Speed', { itemClass: 'Rings' }), 'explicit.stat_681332047');
  assert.equal(resolve('+50 to maximum Energy Shield', { itemClass: 'Body Armours' }), 'explicit.stat_4052037485');
  assert.equal(resolve('+50 to maximum Energy Shield', { itemClass: 'Rings' }), 'explicit.stat_3489782002');
  assert.equal(resolve('20% increased Duration', { itemClass: 'Life Flasks' }), 'explicit.stat_1256719186');
  assert.equal(resolve('20% increased Duration', { itemClass: 'Charms' }), 'explicit.stat_2541588185');
  assert.equal(resolve('20% increased Duration', { itemClass: 'Rings' }), undefined);
  // EE2's "select" test checks the item category against "Overseer Tablet",
  // which never matches the parser's TowerAugment category. Maps and tablets
  // therefore both fall through to the same candidate (395808938 comes first
  // in the official table order).
  assert.equal(
    resolve('Map contains an additional Essence', { itemClass: 'Tablets', baseType: 'Overseer Tablet' }),
    'explicit.stat_395808938'
  );
  assert.equal(
    resolve('Map contains an additional Essence', { itemClass: 'Maps', baseType: 'Strand Map' }),
    'explicit.stat_395808938'
  );
  assert.equal(resolve('Has 3 Charm Slots', { itemClass: 'Belts' }), 'explicit.stat_2582079000');
  assert.equal(resolve('Has 3 Charm Slots', { itemClass: 'Rings' }), 'explicit.stat_1416292992');
});

test('APT weapon/armour/tincture select contexts choose the exact duplicate instead of OR-merging', () => {
  const pairs = [
    ['#% chance to Impale Enemies on Hit with Attacks', '725880290', '3739863694', '10% chance to Impale Enemies on Hit with Attacks'],
    ['#% chance to Intimidate Enemies for 4 seconds on Hit', '2089652545', '78985352', '10% chance to Intimidate Enemies for 4 seconds on Hit'],
    ['#% chance to Poison on Hit', '3885634897', '795138349', '10% chance to Poison on Hit'],
    ['#% of Physical Attack Damage Leeched as Life', '55876295', '3593843976', '1% of Physical Attack Damage Leeched as Life'],
    ['#% of Physical Attack Damage Leeched as Mana', '669069897', '3237948413', '1% of Physical Attack Damage Leeched as Mana'],
    ['Adds # to # Chaos Damage', '2223678961', '3531280422', 'Adds 1 to 2 Chaos Damage'],
    ['Adds # to # Cold Damage', '1037193709', '2387423236', 'Adds 1 to 2 Cold Damage'],
    ['Adds # to # Fire Damage', '709508406', '321077055', 'Adds 1 to 2 Fire Damage'],
    ['Adds # to # Lightning Damage', '3336890334', '1334060246', 'Adds 1 to 2 Lightning Damage'],
    ['Adds # to # Physical Damage', '1940865751', '960081730', 'Adds 1 to 2 Physical Damage']
  ];
  const entries = [];
  for (const [text, weaponId, otherId] of pairs) {
    entries.push({ id: `explicit.stat_${weaponId}`, text }, { id: `explicit.stat_${otherId}`, text });
  }
  for (const [text, armourId, otherId] of [
    ['#% increased Armour', '1062208444', '2866361420'],
    ['#% increased Evasion Rating', '124859000', '2106365538']
  ]) {
    entries.push({ id: `explicit.stat_${armourId}`, text }, { id: `explicit.stat_${otherId}`, text });
  }
  entries.push(
    { id: 'explicit.stat_239144', text: '#% increased Cooldown Recovery Rate' },
    { id: 'explicit.stat_1004011302', text: '#% increased Cooldown Recovery Rate' },
    { id: 'explicit.stat_3529940209', text: '#% increased effect' },
    { id: 'explicit.stat_2448920197', text: '#% increased effect' }
  );
  const index = buildIndex([{ id: 'explicit', entries }]).byText;
  const resolve = (text, itemClass) =>
    resolveMod({ text, type: 'explicit' }, index, 'explicit', {
      game: 'poe1',
      itemClass
    })?.id;
  for (const [text, weaponId, otherId, sample] of pairs) {
    assert.equal(resolve(sample, 'Wands'), `explicit.stat_${weaponId}`, `${text}: weapon`);
    assert.equal(resolve(sample, 'Rings'), `explicit.stat_${otherId}`, `${text}: non-weapon`);
  }
  assert.equal(resolve('20% increased Armour', 'Body Armours'), 'explicit.stat_1062208444');
  assert.equal(resolve('20% increased Armour', 'Rings'), 'explicit.stat_2866361420');
  assert.equal(resolve('20% increased Evasion Rating', 'Helmets'), 'explicit.stat_124859000');
  assert.equal(resolve('20% increased Evasion Rating', 'Rings'), 'explicit.stat_2106365538');
  assert.equal(resolve('20% increased Cooldown Recovery Rate', 'Tinctures'), 'explicit.stat_239144');
  assert.equal(resolve('20% increased Cooldown Recovery Rate', 'Rings'), 'explicit.stat_1004011302');
  assert.equal(resolve('20% increased effect', 'Tinctures'), 'explicit.stat_3529940209');
  assert.equal(resolve('20% increased effect', 'Rings'), 'explicit.stat_2448920197');
});

test('APT select contexts can choose another trade family for Heist and Sanctum items', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_2435922859', text: '#% increased time before Lockdown' },
        { id: 'explicit.stat_4004160031', text: '#% increased time before Lockdown' },
        { id: 'explicit.stat_873692616', text: 'Guards take #% increased Damage' }
      ]
    },
    { id: 'enchant', entries: [{ id: 'enchant.stat_429193272', text: '#% increased time before Lockdown' }] },
    { id: 'sanctum', entries: [{ id: 'sanctum.stat_408585189', text: 'Guards take #% increased Damage' }] }
  ]).byText;
  const resolve = (text, itemClass) =>
    resolveMod({ text, type: 'explicit' }, index, 'explicit', { game: 'poe1', itemClass })?.id;
  assert.equal(resolve('20% increased time before Lockdown', 'Heist Gear'), 'explicit.stat_2435922859');
  assert.equal(resolve('20% increased time before Lockdown', 'Rings'), 'enchant.stat_429193272');
  assert.equal(resolve('Guards take 20% increased Damage', 'Sanctum Relics'), 'sanctum.stat_408585189');
  assert.equal(resolve('Guards take 20% increased Damage', 'Rings'), 'explicit.stat_873692616');
});

test('APT Tincture-only Melee Strike splash selects the reduced-Area wording stat', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_3675300253', text: 'Melee Strike Skills deal Splash Damage to surrounding targets' },
        {
          id: 'explicit.stat_1039536123',
          text: 'Melee Strike Skills deal Splash Damage to surrounding targets, with #% reduced Area of Effect'
        }
      ]
    }
  ]).byText;
  const resolve = (itemClass) =>
    resolveMod(
      { text: 'Melee Strike Skills deal Splash Damage to surrounding targets', type: 'explicit' },
      index,
      'explicit',
      { game: 'poe1', itemClass }
    )?.id;
  assert.equal(resolve('Tinctures'), 'explicit.stat_1039536123');
  assert.equal(resolve('Rings'), 'explicit.stat_3675300253');
});

test('APT broad wording aliases override similar official texts and keep the requested family', () => {
  const index = buildIndex([]).byText;
  assert.equal(
    resolveMod({ text: 'Arrows Pierce # additional Targets', type: 'explicit' }, index, 'explicit', { game: 'poe1' })?.id,
    'explicit.stat_3423006863'
  );
  assert.equal(
    resolveMod({ text: 'Arrows Pierce # additional Targets', type: 'implicit' }, index, 'implicit', { game: 'poe1' })?.id,
    'implicit.stat_3423006863'
  );
  assert.equal(
    resolveMod({ text: 'Gain an Endurance Charge every # seconds while Stationary', type: 'explicit' }, index, 'explicit', { game: 'poe1' })?.id,
    'explicit.stat_3331206505'
  );
});

test('PoE2 tablet, Tower Augmentation and class-qualified duration selectors use official texts', () => {
  const entries = [
    { id: 'explicit.stat_1256719186', text: '#% increased Duration (Flask)' },
    { id: 'explicit.stat_2541588185', text: '#% increased Duration (Charm)' },
    { id: 'explicit.stat_3040603554', text: 'Map contains an additional Strongbox' },
    { id: 'explicit.stat_3240183538', text: 'Map contains # additional Strongboxes' },
    { id: 'explicit.stat_775597083', text: 'Map contains an additional Azmeri Spirit' },
    { id: 'explicit.stat_358129101', text: 'Map contains # additional Azmeri Spirit' },
    { id: 'explicit.stat_1276056105', text: '#% increased Gold found in this Area (Gold Piles)' },
    { id: 'explicit.stat_1133965702', text: '#% increased Gold found in this Area' },
    { id: 'explicit.stat_2306002879', text: '#% increased Rarity of Items found in Map' },
    { id: 'explicit.stat_3917489142', text: '#% increased Rarity of Items found' },
    { id: 'explicit.stat_57434274', text: '#% increased Experience gain' },
    { id: 'explicit.stat_3666934677', text: '#% increased Experience gain' }
  ];
  const index = buildIndex([{ id: 'explicit', entries }]).byText;
  const resolve = (text, options = {}) =>
    resolveMod({ text, type: 'explicit' }, index, 'explicit', { game: 'poe2', ...options })?.id;
  assert.equal(resolve('20% increased Duration', { itemClass: 'Utility Flasks' }), 'explicit.stat_1256719186');
  assert.equal(resolve('20% increased Duration', { itemClass: 'Charms' }), 'explicit.stat_2541588185');
  assert.equal(
    resolve('Map contains an additional Strongbox', { itemClass: 'Waystones', baseType: 'Strand' }),
    'explicit.stat_3240183538'
  );
  assert.equal(
    resolve('Map contains an additional Strongbox', {
      itemClass: 'Tablets',
      baseType: 'Overseer Tablet'
    }),
    'explicit.stat_3040603554'
  );
  assert.equal(
    resolve('Map contains an additional Azmeri Spirit', { itemClass: 'Waystones' }),
    'explicit.stat_358129101'
  );
  assert.equal(
    resolve('Map contains an additional Azmeri Spirit', {
      itemClass: 'Tablets',
      baseType: 'Overseer Tablet'
    }),
    'explicit.stat_775597083'
  );
  const tower = { itemClass: 'TowerAugmentation' };
  const tablet = { itemClass: 'Tablet' };
  for (const [label, context] of [['tower', tower], ['tablet', tablet]]) {
    assert.equal(
      resolve('10% increased Gold found in this Area', context),
      'explicit.stat_1276056105',
      label
    );
    assert.equal(resolve('10% increased Rarity of Items found', context), 'explicit.stat_2306002879', label);
    assert.equal(resolve('10% increased Experience gain', context), 'explicit.stat_57434274', label);
  }
  assert.equal(resolve('10% increased Gold found in this Area', { itemClass: 'Waystones' }), 'explicit.stat_1133965702');
  assert.equal(resolve('10% increased Rarity of Items found', { itemClass: 'Waystones' }), 'explicit.stat_3917489142');
  assert.equal(resolve('10% increased Experience gain', { itemClass: 'Waystones' }), 'explicit.stat_3666934677');
});

test('Recover Mana on Kill selects Shield vs Jewel-suffixed official stat by context', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_1030153674', text: 'Recover #% of maximum Mana on Kill' },
        { id: 'explicit.stat_1604736568', text: 'Recover #% of maximum Mana on Kill (Jewel)' }
      ]
    }
  ]).byText;
  const resolve = (itemClass) =>
    resolveMod(
      { text: 'Recover 5% of maximum Mana on Kill', type: 'explicit' },
      index,
      'explicit',
      { game: 'poe2', itemClass }
    )?.id;
  assert.equal(resolve('Shields'), 'explicit.stat_1030153674');
  assert.equal(resolve('Jewels'), 'explicit.stat_1604736568');
});

test('Rarity of Items found non-stacking context selects Body Armour/Gloves twin', () => {
  const text =
    '#% increased Rarity of Items found\nYour other Modifiers to Rarity of Items found do not apply';
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_2261942307', text },
        { id: 'explicit.stat_1602191394', text }
      ]
    }
  ]).byText;
  const printed =
    '30% increased Rarity of Items found\nYour other Modifiers to Rarity of Items found do not apply';
  const resolve = (itemClass) =>
    resolveMod({ text: printed, type: 'explicit' }, index, 'explicit', { game: 'poe2', itemClass })?.id;
  assert.equal(resolve('Body Armours'), 'explicit.stat_2261942307');
  assert.equal(resolve('Gloves'), 'explicit.stat_2261942307');
  assert.equal(resolve('Rings'), 'explicit.stat_1602191394');
});

test('Grants Skill context selects the EE2-exact skill stat twin', () => {
  const index = buildIndex([
    {
      id: 'skill',
      entries: [
        { id: 'skill.unique_breach_lightning_bolt', text: 'Grants Skill: Level # Lightning Bolt' },
        { id: 'skill.lightning_bolt', text: 'Grants Skill: Level # Lightning Bolt' },
        { id: 'skill.blink', text: 'Grants Skill: Level # Blink' },
        { id: 'skill.blink_reservation', text: 'Grants Skill: Level # Blink' },
        { id: 'skill.corpse_cloud_triggered', text: 'Grants Skill: Level # Decompose' },
        { id: 'skill.corpse_cloud', text: 'Grants Skill: Level # Decompose' }
      ]
    }
  ]).byText;
  const resolve = (text, itemClass) =>
    resolveMod({ text, type: 'implicit' }, index, 'implicit', { game: 'poe2', itemClass })?.id;
  assert.equal(
    resolve('Grants Skill: Level 20 Lightning Bolt', 'Amulets'),
    'skill.unique_breach_lightning_bolt'
  );
  assert.equal(resolve('Grants Skill: Level 20 Lightning Bolt', 'Rings'), 'skill.lightning_bolt');
  assert.equal(resolve('Grants Skill: Level 15 Blink', 'Body Armours'), 'skill.blink');
  assert.equal(resolve('Grants Skill: Level 15 Blink', 'Boots'), 'skill.blink_reservation');
  assert.equal(resolve('Grants Skill: Level 15 Decompose', 'Boots'), 'skill.corpse_cloud_triggered');
  assert.equal(resolve('Grants Skill: Level 15 Decompose', 'Gloves'), 'skill.corpse_cloud');
});

test('normal PoE2 Charm implicit filters are enabled by default', async () => {
  const raw = [
    'Item Class: Charms',
    'Rarity: Normal',
    'Thawing Charm',
    '--------',
    'Item Level: 80',
    '--------',
    '{ Implicit Modifier }',
    'Used when you become Frozen'
  ].join('\n');
  const preview = await previewPoe2(raw);
  assert.equal(preview.ok, true);
  const implicit = preview.filters.find((filter) => filter.id === 'implicit.stat_1691862754');
  assert.equal(implicit?.enabled, true);
});

test("Idol of Uldurn's Amulet increased Spirit uses the non-Sceptre official twin", async () => {
  const raw = fs.readFileSync(
    path.join(process.cwd(), 'test', 'fixtures', 'items', 'idol-of-uldurn.txt'),
    'utf8'
  );
  const preview = await previewPoe2(raw);
  assert.equal(preview.ok, true);
  const spirit = preview.filters.find((filter) => /increased Spirit/i.test(filter.display || ''));
  assert.equal(spirit?.id, 'explicit.stat_1416406066');
  assert.notEqual(spirit?.id, 'explicit.stat_3984865854');
  assert.deepEqual(preview.unmatched, []);
});

test("The Biting Gale ticks its fixed negative Deflection line, and Vaal-altered -8 and Charge 1 stay ticked as exact high rolls", async () => {
  const raw = fs.readFileSync(
    path.join(process.cwd(), 'test', 'fixtures', 'items', 'the-biting-gale.txt'),
    'utf8'
  );
  const preview = await previewPoe2(raw);
  assert.equal(preview.ok, true);
  const prevented = preview.filters.find((filter) => filter.id === 'explicit.stat_3552135623');
  assert.ok(prevented, 'the fixed-value unique modifier stays visible and searchable');
  assert.equal(prevented.enabled, true, 'a fixed modifier is ticked by default on a unique');
  assert.equal(prevented.roll, -10);
  assert.equal(prevented.min, -10);
  assert.deepEqual(preview.unmatched, []);
  const mod = preview.item.mods.find(
    (entry) => entry.text === '-10% to amount of Damage Prevented by Deflection'
  );
  assert.ok(mod, 'the printed negative line is still parsed');
  assert.deepEqual(mod.values, [-10], 'the printed negative roll keeps its sign');
  const stats = await loadStats({ cacheDir: POE2_CACHE, game: 'poe2' });
  const stat = resolveMod(
    { ...mod, values: [...mod.values] },
    stats.index,
    'explicit',
    { game: 'poe2', itemClass: preview.item.itemClass, baseType: preview.item.baseType }
  );
  assert.equal(stat?.id, 'explicit.stat_3552135623');
  assert.equal(stat?.text, 'Prevent #% of Damage from Deflected Hits');

  const corruptedRaw = raw
    .replace('-10% to amount', '-8% to amount')
    .replace('\n--------\nThe caravan', '\n--------\nCorrupted\n--------\nThe caravan');
  const corrupted = await previewPoe2(corruptedRaw);
  assert.equal(corrupted.ok, true);
  assert.equal(corrupted.item.corrupted, true);
  const altered = corrupted.filters.find((filter) => filter.id === 'explicit.stat_3552135623');
  assert.ok(altered, 'the Vaal-altered numeric value is not hidden as a constant roll');
  assert.equal(altered.roll, -8);
  assert.equal(altered.min, -8, 'the Vaal-altered unique roll is near the best bound and uses its exact printed value');
  assert.equal(altered.max, null);
  assert.deepEqual(altered.bounds, { roll: -8, min: -12.2, max: -7.8 });
  assert.equal(altered.corrupted, true);
  assert.equal(altered.enabled, true, 'the unique high roll auto-ticks even beside other rows');
  const charge = corrupted.filters.find(
    (filter) => filter.id === 'explicit.stat_502237650'
  );
  assert.ok(charge, 'Vaal can scale even a base value of 1 into a decimal range');
  assert.equal(charge.roll, 1);
  assert.equal(charge.min, 1, 'charge 1 is a high roll inside its Vaal range 0.78–1.22');
  assert.equal(charge.max, null);
  assert.deepEqual(charge.bounds, { roll: 1, min: 0.78, max: 1.22 });
  assert.equal(charge.enabled, true);
});

test('conditional Deflection wording maps to the rune Prevent stat with inverted sign', () => {
  const index = buildIndex([
    {
      id: 'rune',
      entries: [
        {
          id: 'rune.stat_967155385',
          text: "Prevent #% of Damage from Deflected Hits if you've\nDeflected no Hits Recently"
        }
      ]
    }
  ]).byText;
  const mod = {
    text: "-5% to amount of Damage Prevented by Deflection if you haven't Deflected a Hit Recently",
    type: 'rune',
    values: [-5]
  };
  const stat = resolveMod(mod, index, 'rune', { game: 'poe2' });
  assert.equal(stat?.id, 'rune.stat_967155385');
  assert.deepEqual(mod.values, [5]);
});

test('clean parsed items send reference-style false state filters by default, with fractured only in EE2 exact mode', () => {
  const item = parseItem(
    [
      'Item Class: Rings',
      'Rarity: Rare',
      'Dread Loop',
      'Iron Ring',
      '--------',
      'Item Level: 80'
    ].join('\n'),
    { game: 'poe2' }
  ).item;
  const body = buildQuery(item, [], { game: 'poe2', category: 'accessory.ring' });
  const misc = body.query.filters.misc_filters.filters;
  assert.deepEqual(misc.corrupted, { option: 'false' });
  assert.equal(misc.fractured_item, undefined, 'PoE2 pseudo preset does not send fractured_item=false');
  assert.deepEqual(misc.mirrored, { option: 'false' });
  assert.deepEqual(misc.sanctified, { option: 'false' });
  const exact = buildQuery(item, [], { game: 'poe2', category: 'accessory.ring', ee2Exact: true });
  assert.deepEqual(
    exact.query.filters.misc_filters.filters.fractured_item,
    { option: 'false' },
    'the EE2 exact preset adds the fractured false state'
  );
});

test('PoE2 Strength and Intelligence contribute to total Life and Mana pseudo', () => {
  const stats = {
    byId: new Map([
      ['pseudo.pseudo_total_life', { text: '+# total maximum Life' }],
      ['pseudo.pseudo_total_mana', { text: '+# total maximum Mana' }]
    ])
  };
  const groups = groupFilters(
    [
      {
        mod: { text: '+50 to maximum Life', values: [50], type: 'explicit', label: 'prefix' },
        stat: { id: 'explicit.life', text: '+# to maximum Life', type: 'explicit' }
      },
      {
        mod: { text: '+20 to Strength', values: [20], type: 'explicit', label: 'suffix' },
        stat: { id: 'explicit.str', text: '+# to Strength', type: 'explicit' }
      },
      {
        mod: { text: '+30 to maximum Mana', values: [30], type: 'explicit', label: 'prefix' },
        stat: { id: 'explicit.mana', text: '+# to maximum Mana', type: 'explicit' }
      },
      {
        mod: { text: '+10 to Intelligence', values: [10], type: 'explicit', label: 'suffix' },
        stat: { id: 'explicit.int', text: '+# to Intelligence', type: 'explicit' }
      }
    ],
    stats,
    { pseudo: true, game: 'poe2' }
  );
  const byId = Object.fromEntries(groups.map((group) => [group.id, group]));
  assert.equal(byId['pseudo.pseudo_total_life']?.roll, 90, '50 life + 20 strength * 2');
  assert.equal(byId['pseudo.pseudo_total_mana']?.roll, 50, '30 mana + 10 intelligence * 2');
  assert.equal(byId['explicit.str']?.roll, 20, 'the primary attribute row remains');
  assert.equal(byId['explicit.int']?.roll, 10);
});

test('canonical-equal duplicate templates OR-merge case/plus variants', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_test_plus_block', text: '+#% Chance to Block Attack Damage' },
        { id: 'explicit.stat_test_block', text: '#% Chance to Block Attack Damage' }
      ]
    }
  ]).byText;
  const stat = resolveMod(
    { text: '+10% Chance to Block Attack Damage', type: 'explicit' },
    index,
    'explicit',
    { game: 'poe1' }
  );
  assert.ok(stat.alternatives?.includes('explicit.stat_test_plus_block'));
  assert.ok(stat.alternatives?.includes('explicit.stat_test_block'));
});

test('socketed support wording keeps its requested source family', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        {
          id: 'explicit.effect_test_support',
          text: 'Socketed Gems are Supported by Level # Pierce'
        }
      ]
    },
    {
      id: 'implicit',
      entries: [
        {
          id: 'implicit.effect_test_support',
          text: 'Socketed Gems are Supported by Level # Pierce'
        }
      ]
    },
    {
      id: 'scourge',
      entries: [
        {
          id: 'scourge.effect_test_support',
          text: 'Socketed Gems are Supported by Level # Pierce'
        }
      ]
    }
  ]).byText;
  const resolve = (type) =>
    resolveMod(
      { text: 'Socketed Gems are Supported by Level 10 Pierce', type, values: [10] },
      index,
      type,
      { game: 'poe1' }
    )?.id;
  assert.equal(resolve('implicit'), 'implicit.effect_test_support');
  assert.equal(resolve('scourge'), 'scourge.effect_test_support');
  assert.equal(resolve('explicit'), 'explicit.effect_test_support');
});

test('PoE1 pseudo totals cover all-resistance and attribute conversions', () => {
  const pseudoText = {
    'pseudo.pseudo_total_elemental_resistance': '+#% total Elemental Resistance',
    'pseudo.pseudo_total_chaos_resistance': '+#% total Chaos Resistance',
    'pseudo.pseudo_total_life': '+# total maximum Life',
    'pseudo.pseudo_total_mana': '+# total maximum Mana',
    'pseudo.pseudo_total_strength': '+# total Strength',
    'pseudo.pseudo_total_dexterity': '+# total Dexterity',
    'pseudo.pseudo_total_intelligence': '+# total Intelligence',
    'pseudo.pseudo_total_all_attributes': '+# total to all Attributes'
  };
  const stats = {
    byId: new Map(Object.entries(pseudoText).map(([id, text]) => [id, { text }]))
  };
  let seq = 0;
  const mod = (text, value) => ({
    mod: { text: text.replace('#', value), values: [value], type: 'explicit', label: 'explicit' },
    stat: { id: `explicit.test_${seq++}`, text, type: 'explicit' }
  });
  const rolls = (resolutions) =>
    Object.fromEntries(
      groupFilters(resolutions, stats, { pseudo: true, game: 'poe1' }).map((group) => [
        group.id,
        group.roll
      ])
    );

  const allRes = rolls([
    mod('+#% to All Resistances', 20),
    mod('+#% to Cold Resistance', 30)
  ]);
  assert.equal(allRes['pseudo.pseudo_total_elemental_resistance'], 90);
  assert.equal(allRes['pseudo.pseudo_total_chaos_resistance'], 20);

  const fireChaos = rolls([
    mod('+#% to Fire and Chaos Resistances', 20),
    mod('+#% to Cold Resistance', 30)
  ]);
  assert.equal(fireChaos['pseudo.pseudo_total_elemental_resistance'], 50);
  assert.equal(fireChaos['pseudo.pseudo_total_chaos_resistance'], 20);

  const life = rolls([
    mod('+# to maximum Life', 80),
    mod('+# to Strength', 20),
    mod('+# to maximum Mana', 30),
    mod('+# to Intelligence', 10)
  ]);
  assert.equal(life['pseudo.pseudo_total_life'], 90, '80 life + 20 strength * 0.5');
  assert.equal(life['pseudo.pseudo_total_mana'], 35, '30 mana + 10 intelligence * 0.5');

  const attributes = rolls([
    mod('+# to all Attributes', 20),
    mod('+# to Strength', 30)
  ]);
  assert.equal(attributes['pseudo.pseudo_total_strength'], 50, '30 strength + 20 all attributes');
  assert.equal(
    Object.keys(attributes).some((id) => id.startsWith('explicit.test_')),
    false,
    'the All Attributes source is consumed by the pseudo total'
  );
});

test('per-element resistance pseudos are offered as separate secondary pseudo totals', () => {
  const stats = {
    byId: new Map([
      ['pseudo.pseudo_total_elemental_resistance', { text: '+#% total Elemental Resistance' }],
      ['pseudo.pseudo_total_fire_resistance', { text: '+#% total to Fire Resistance' }],
      ['pseudo.pseudo_total_cold_resistance', { text: '+#% total to Cold Resistance' }],
      ['pseudo.pseudo_total_lightning_resistance', { text: '+#% total to Lightning Resistance' }]
    ])
  };
  const coldStat = { id: 'explicit.stat_cold_res', text: '+#% to Cold Resistance', type: 'explicit' };
  const cold = groupFilters(
    [{ mod: { text: '+22% to Cold Resistance', values: [22], type: 'explicit' }, stat: coldStat }],
    stats,
    { game: 'poe2' }
  );
  assert.equal(cold.find((group) => group.id === 'pseudo.pseudo_total_elemental_resistance')?.roll, 22);
  assert.equal(cold.find((group) => group.id === 'pseudo.pseudo_total_cold_resistance')?.roll, 22);
  assert.equal(cold.some((group) => group.id === 'pseudo.pseudo_total_fire_resistance'), false);
  const allStat = {
    id: 'explicit.stat_all_ele_res',
    text: '+#% to all Elemental Resistances',
    type: 'explicit'
  };
  const all = groupFilters(
    [
      {
        mod: { text: '+15% to all Elemental Resistances', values: [15], type: 'explicit' },
        stat: allStat
      }
    ],
    stats,
    { game: 'poe2' }
  );
  assert.equal(all.find((group) => group.id === 'pseudo.pseudo_total_elemental_resistance')?.roll, 45);
  for (const element of ['fire', 'cold', 'lightning']) {
    assert.equal(all.find((group) => group.id === `pseudo.pseudo_total_${element}_resistance`)?.roll, 15);
  }
});

test('all-element resistance minimum uses all-res rolls plus the lowest individual element total', () => {
  const stats = {
    byId: new Map([
      ['pseudo.pseudo_total_all_elemental_resistances', { text: '+#% total to all Elemental Resistances' }],
      ['pseudo.pseudo_total_elemental_resistance', { text: '+#% total Elemental Resistance' }],
      ['pseudo.pseudo_total_fire_resistance', { text: '+#% total to Fire Resistance' }],
      ['pseudo.pseudo_total_cold_resistance', { text: '+#% total to Cold Resistance' }],
      ['pseudo.pseudo_total_lightning_resistance', { text: '+#% total to Lightning Resistance' }]
    ])
  };
  const mod = (text, value) => ({
    mod: { text: text.replace('#', value), values: [value], type: 'explicit' },
    stat: { id: `explicit.stat_${text}`, text, type: 'explicit' }
  });
  const groups = groupFilters(
    [
      mod('+#% to all Elemental Resistances', 15),
      mod('+#% to Fire Resistance', 10),
      mod('+#% to Cold Resistance', 20),
      mod('+#% to Lightning Resistance', 30)
    ],
    stats,
    { game: 'poe2' }
  );
  assert.equal(
    groups.find((group) => group.id === 'pseudo.pseudo_total_all_elemental_resistances')?.roll,
    25
  );
  const allOnly = groupFilters([mod('+#% to all Elemental Resistances', 15)], stats, {
    game: 'poe2'
  });
  assert.equal(
    allOnly.find((group) => group.id === 'pseudo.pseudo_total_all_elemental_resistances')?.roll,
    15
  );
});

test('local stat twins feed their pseudo totals after stripping the Local suffix', () => {
  const stats = {
    byId: new Map([
      ['pseudo.pseudo_total_energy_shield', { text: '+# total maximum Energy Shield' }]
    ])
  };
  const stat = {
    id: 'explicit.stat_es_local',
    text: '+# to maximum Energy Shield (Local)',
    type: 'explicit'
  };
  const [group] = groupFilters(
    [
      {
        mod: { text: '+32 to maximum Energy Shield (Local)', values: [32], type: 'explicit' },
        stat
      }
    ],
    stats,
    { game: 'poe2' }
  );
  assert.equal(group.id, 'pseudo.pseudo_total_energy_shield');
  assert.equal(group.pseudo, true);
  assert.equal(group.roll, 32);
});

test('EE2 negated alternate wordings resolve with negative rolls', () => {
  const cases = [
    ['enchant', 'enchant.stat_762600725', '# Life gained when you Block', 'Lose 10 Life when you Block'],
    ['enchant', 'enchant.stat_2122183138', '# Mana gained when you Block', 'Lose 10 Mana when you Block'],
    ['explicit', 'explicit.stat_2023107756', 'Recover #% of maximum Life on Kill', 'Lose 10% of maximum Life on Kill'],
    ['explicit', 'explicit.stat_2653955271', 'Damage Penetrates #% Fire Resistance', 'Your Hits treat Fire Resistance as 10% higher than actual value'],
    ['explicit', 'explicit.stat_821021828', 'Grants # Life per Enemy Hit', 'Removes 10 of your Life per Enemy Hit'],
    ['explicit', 'explicit.stat_2267564181', 'Require # additional enemies to be Surrounded', 'Require 10 fewer enemies to be Surrounded'],
    ['explicit', 'explicit.stat_1373370443', 'Skills have a #% longer Perfect Timing window', 'Skills have a 10% shorter Perfect Timing window'],
    ['explicit', 'explicit.stat_2017682521', '#% increased Pack Size in Map', '10% reduced Pack Size'],
    ['explicit', 'explicit.stat_2390685262', '#% increased Quantity of Items found in Map', '10% reduced Quantity of Items found'],
    ['explicit', 'explicit.stat_689816330', 'Area has #% increased chance to contain Shrines', '10% reduced chance of Shrines']
  ];
  const groups = new Map();
  for (const [type, id, official] of cases) {
    if (!groups.has(type)) groups.set(type, { id: type, entries: [] });
    groups.get(type).entries.push({ id, text: official });
  }
  const index = buildIndex([...groups.values()]).byText;
  for (const [type, id, , printed] of cases) {
    const mod = { text: printed, type };
    const stat = resolveMod(mod, index, type, { game: 'poe2', exactOnly: true });
    assert.equal(stat?.id, id, printed);
    assert.deepEqual(mod.values, [-10], `${printed} keeps the negated roll`);
  }
});

test('numberless negated luck wordings and the Abyssal suffix wording resolve', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_2957287092', text: 'Chance to Block Damage is Lucky' },
        { id: 'explicit.stat_4224965099', text: 'Lightning Damage of Enemies Hitting you is Lucky' },
        { id: 'explicit.stat_3246948616', text: 'Lightning Damage of Enemies Hitting you is Lucky during effect' },
        { id: 'explicit.stat_2424163939', text: 'Physical Damage of Enemies Hitting you is Lucky' },
        {
          id: 'explicit.stat_664606484',
          text: 'Abyssal Monsters have #% increased Effectiveness for each closed Pit, up to 100%'
        }
      ]
    },
    {
      id: 'rune',
      entries: [
        {
          id: 'rune.stat_935518591',
          text: 'Critical Hit chance is Lucky against Parried enemies'
        }
      ]
    }
  ]).byText;
  const cases = [
    ['explicit', 'explicit.stat_2957287092', 'Chance to Block Attack Damage is Unlucky'],
    ['explicit', 'explicit.stat_4224965099', 'Lightning Damage of Enemies Hitting you is Unlucky'],
    ['explicit', 'explicit.stat_3246948616', 'Lightning Damage of Enemies Hitting you is Unlucky during effect'],
    ['explicit', 'explicit.stat_2424163939', 'Physical Damage of Enemies Hitting you is Unlucky'],
    ['rune', 'rune.stat_935518591', 'Critical Hit chance is Unlucky against Parried enemies']
  ];
  for (const [type, id, printed] of cases) {
    const mod = { text: printed, type };
    const stat = resolveMod(mod, index, type, { game: 'poe2', exactOnly: true });
    assert.equal(stat?.id, id, printed);
    assert.equal((mod.values || []).length, 0, `${printed} is a numberless presence`);
  }
  const abyss = { text: 'Abyssal Monsters have 10% increased Effectiveness for each closed Pit', type: 'explicit' };
  const stat = resolveMod(abyss, index, 'explicit', { game: 'poe2', exactOnly: true });
  assert.equal(stat?.id, 'explicit.stat_664606484');
  assert.deepEqual(abyss.values, [10]);
});

test('positive map/tablet wording aliases resolve to the official stat with the printed roll', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        {
          id: 'explicit.stat_2388936716',
          text: 'Area has #% chance to contain a Strongbox'
        },
        {
          id: 'explicit.stat_2017682521',
          text: '#% increased Pack Size in Map'
        }
      ]
    }
  ]).byText;
  const strongbox = { text: 'Your Maps have 25% chance to contain a Strongbox', type: 'explicit' };
  const hit = resolveMod(strongbox, index, 'explicit', { game: 'poe2', exactOnly: true });
  assert.equal(hit?.id, 'explicit.stat_2388936716');
  assert.deepEqual(strongbox.values, [25]);
  const packSize = { text: '12% increased Pack Size', type: 'explicit' };
  assert.equal(
    resolveMod(packSize, index, 'explicit', { game: 'poe2', exactOnly: true })?.id,
    'explicit.stat_2017682521'
  );
  assert.deepEqual(packSize.values, [12]);
});

test('fixed-value and additional-count wording aliases resolve with their numeric semantics', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage' },
        { id: 'explicit.stat_30642521', text: 'You can apply # additional Curses' },
        { id: 'explicit.stat_3423006863', text: 'Arrows Pierce an additional Target' }
      ]
    }
  ]).byText;
  const noPhysical = { text: 'No Physical Damage', type: 'explicit' };
  assert.equal(
    resolveMod(noPhysical, index, 'explicit', { game: 'poe2', exactOnly: true })?.id,
    'explicit.stat_1509134228'
  );
  assert.deepEqual(noPhysical.values, [-100]);
  const curse = { text: 'You can apply an additional Curse', type: 'explicit' };
  assert.equal(
    resolveMod(curse, index, 'explicit', { game: 'poe2', exactOnly: true })?.id,
    'explicit.stat_30642521'
  );
  assert.deepEqual(curse.values, [1]);
  const arrows = { text: 'Arrows Pierce 2 additional Targets', type: 'explicit' };
  assert.equal(
    resolveMod(arrows, index, 'explicit', { game: 'poe2', exactOnly: true })?.id,
    'explicit.stat_3423006863'
  );
  assert.deepEqual(arrows.values, [2]);
});

test('three multi-placeholder unique wordings resolve to their official stat templates', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        {
          id: 'explicit.stat_1955786041',
          text: "Has # to # Physical damage, # to # per Boss's Face Broken"
        },
        {
          id: 'explicit.stat_331648983',
          text: 'When you Reload, triggers Gemini Surge to alternately\ngain # Cold Surge or # Fire Surge'
        },
        {
          id: 'explicit.stat_3069759106',
          text: 'Gain Guard equal to Current Runic Ward for # seconds when Effect ends'
        }
      ]
    }
  ]).byText;
  const resolve = (text) => {
    const mod = { text, type: 'explicit' };
    const hit = resolveMod(mod, index, 'explicit', { game: 'poe2', exactOnly: true });
    return { hit, mod };
  };
  const facebreaker = resolve("Has 7 to 15 Fire damage, 2 to 4 per Boss's Face Broken");
  assert.equal(facebreaker.hit?.id, 'explicit.stat_1955786041');
  const reload = resolve(
    'When you Reload, triggers Gemini Surge to alternately\ngain 2 Cold Surges or 3 Fire Surges'
  );
  assert.equal(reload.hit?.id, 'explicit.stat_331648983');
  const guard = resolve(
    'Gain Guard equal to 25% of Current Runic Ward for 5 seconds when Effect ends'
  );
  assert.equal(guard.hit?.id, 'explicit.stat_3069759106');
  assert.deepEqual(guard.mod.values, [5], 'only the seconds placeholder survives the official template');
});

test('jewel-color and wind-chance wording variants map to their single official stat', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        {
          id: 'explicit.stat_853326030',
          text: 'You can only Socket # Ruby Jewel in this item'
        },
        {
          id: 'explicit.stat_1555892157',
          text: 'Wind Skills which can be boosted by Elemental Ground Surfaces have #% chance\nto count as being boosted by Ignited Ground'
        }
      ]
    }
  ]).byText;
  const jewel = {
    text: 'You can only Socket 2 Emerald and 1 Sapphire Jewels in this item',
    type: 'explicit'
  };
  assert.equal(
    resolveMod(jewel, index, 'explicit', { game: 'poe2', exactOnly: true })?.id,
    'explicit.stat_853326030'
  );
  const wind = {
    text: 'Wind Skills which can be boosted by Elemental Ground Surfaces have:\n10% chance to count as being boosted by Ignited Ground,\n10% chance to count as being boosted by Shocked Ground',
    type: 'explicit'
  };
  assert.equal(
    resolveMod(wind, index, 'explicit', { game: 'poe2', exactOnly: true })?.id,
    'explicit.stat_1555892157'
  );
});

test('advanced Grants Skill lines stay as skill modifiers and become filters', async () => {
  const raw = [
    'Item Class: Wands',
    'Rarity: Rare',
    'Doom Bite',
    'Withered Wand',
    '--------',
    'Item Level: 82',
    '--------',
    'Grants Skill: Level 20 Chaos Bolt',
    '--------',
    '{ Prefix Modifier "Malignant" (Tier: 4) — Damage, Chaos }',
    '71(65-74)% increased Chaos Damage',
    '{ Suffix Modifier "of the Hearth" (Tier: 1) — Mana }',
    '22(18-22)% increased Mana Regeneration Rate'
  ].join('\n');
  const parsed = parseItem(raw, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.ok(parsed.item.mods.some((mod) => mod.type === 'skill' && /Chaos Bolt/.test(mod.text)));
  const result = await priceCheck({
    itemText: raw,
    league: 'Standard',
    game: 'poe2',
    previewOnly: true,
    cacheDir: POE2_CACHE
  });
  assert.equal(result.ok, true);
  const skill = result.filters.find((filter) => filter.id === 'skill.chaosbolt');
  assert.ok(skill, 'the granted-skill line is filterable');
  assert.equal(skill.enabled, true);
  assert.equal(skill.min, 19, 'a non-T1 rare skill-level value uses floor(20 × 0.95) = 19');
  const lowSkillResult = await priceCheck({
    itemText: raw.replace('Level 20 Chaos Bolt', 'Level 12 Chaos Bolt'),
    league: 'Standard',
    game: 'poe2',
    previewOnly: true,
    cacheDir: POE2_CACHE
  });
  const lowSkill = lowSkillResult.filters.find((filter) => filter.id === 'skill.chaosbolt');
  assert.equal(lowSkill, undefined, 'EE2 hides granted skills below level 19 (filters.hide_not_max_level)');
  assert.deepEqual(lowSkillResult.unmatched, []);
});

test('current PoE2 property labels parse and the Spirit total becomes the default property filter', async () => {
  const spiritRaw = [
    'Item Class: Sceptres',
    'Rarity: Rare',
    'Skull Song',
    'Shrine Sceptre',
    '--------',
    'Spirit: 152 (augmented)',
    '--------',
    'Item Level: 79',
    '--------',
    'Grants Skill: Level 17 Purity of Lightning',
    '--------',
    '{ Prefix Modifier "Duke\'s" (Tier: 3) }',
    '52(51-55)% increased Spirit'
  ].join('\n');
  const parsed = parseItem(spiritRaw, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.defences?.spirit, 152);
  const result = await priceCheck({
    itemText: spiritRaw,
    league: 'Standard',
    game: 'poe2',
    previewOnly: true,
    cacheDir: POE2_CACHE
  });
  assert.equal(result.ok, true);
  const spirit = result.filters.find((filter) => filter.id === 'armour.spirit');
  assert.ok(spirit, 'printed Spirit is exposed as a property filter');
  assert.equal(spirit.enabled, true);
  assert.equal(spirit.min, 144, 'a rare Spirit property defaults to floor(152 × 0.95) = 144');
  const spiritRoll = result.filters.find((filter) => filter.id === 'explicit.stat_3984865854');
  assert.ok(spiritRoll, 'the actual percentage increased Spirit roll stays visible beside the printed total');
  assert.equal(spiritRoll.display, '52(51-55)% increased Spirit');
  assert.equal(spiritRoll.tier, 3);
  assert.equal(spiritRoll.enabled, true, 'existing default-value selection still applies to the visible roll');
  const query = buildQuery(result.item, result.filters, {
    game: 'poe2',
    category: result.category,
    exactBase: result.exactBase
  });
  assert.equal(query.query.filters.equipment_filters.filters.spirit.min, 144);

  const blockRaw = [
    'Item Class: Targes',
    'Rarity: Normal',
    'Polished Targe',
    '--------',
    'Block chance: 25%',
    'Armour: 71',
    '--------',
    'Item Level: 54'
  ].join('\n');
  assert.equal(parseItem(blockRaw, { game: 'poe2' }).item.defences?.block, 25);
  const wardRaw = [
    'Item Class: Body Armours',
    'Rarity: Rare',
    'Test',
    'Test Vest',
    '--------',
    'Runic Ward: 88',
    '--------',
    'Item Level: 70',
    '--------',
    '10% increased Stun Threshold'
  ].join('\n');
  assert.equal(parseItem(wardRaw, { game: 'poe2' }).item.defences?.ward, 88);
  const reloadRaw = [
    'Item Class: Crossbows',
    'Rarity: Rare',
    'Test',
    'Test Crossbow',
    '--------',
    'Physical Damage: 10-20',
    'Attacks per Second: 2.00',
    'Reload Time: 0.60 (augmented)',
    '--------',
    'Item Level: 70',
    '--------',
    '10% increased Physical Damage'
  ].join('\n');
  assert.equal(parseItem(reloadRaw, { game: 'poe2' }).item.weapon?.reload, 0.6);
});

test('classless Rarity: Gem Meta Skill Gems keep their level and do not parse instructions as mods', () => {
  const raw = [
    'Rarity: Gem',
    'Mirage Archer',
    '--------',
    'Buff, Persistent, Trigger, Duration, Meta',
    'Level: 14',
    'Reservation: 60 Spirit',
    '--------',
    'Requires: Level 58, 103 Dex',
    '--------',
    'Sockets: G G G G',
    '--------',
    'Place one or more Skill Gems into this Meta Gem\'s sockets in the Skills Panel.'
  ].join('\n');
  const parsed = parseItem(raw, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.rarity, 'gem');
  assert.equal(parsed.item.gemLevel, 14);
  assert.equal(parsed.item.itemClass, 'Meta Skill Gems');
  assert.equal(parsed.item.mods.length, 0);
  assert.equal(categoryFor(parsed.item.itemClass, null, 'poe2'), 'gem.metagem');
});
