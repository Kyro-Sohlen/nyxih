import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildQuery } = require('../src/main/trade/query.js');
const { buildClusterPlan } = require('../src/main/trade/cluster.js');
const { groupFilters, groupMin, propertyFilterRows } = require('../src/main/trade/client.js');
const { normalizeText } = require('../src/main/trade/stats.js');
const { categoryFor, isEquipment, normalizeClass } = require('../src/main/trade/categories.js');
const { getEngine } = require('../src/main/data/matrix/engine.js');

test('reduced modifiers query the increased stat as a negative max', () => {
  const item = {
    rarity: 'unique',
    name: 'Rime Gaze',
    baseType: 'Mind Cage',
    tradeBase: 'Mind Cage',
    itemClass: 'Helmets',
    mods: []
  };
  const body = buildQuery(
    item,
    [{ id: 'explicit.stat_2339757871', min: 50, max: null, negated: true }],
    { withBase: false }
  );
  const filter = body.query.stats[0].filters[0];
  assert.equal(filter.id, 'explicit.stat_2339757871');
  assert.equal(filter.value.max, -50);
  assert.equal(filter.value.min, undefined);
});

test('item level is a miscellaneous filter, not a stat', () => {
  const body = buildQuery(
    { rarity: 'rare', baseType: 'Opal Wand', itemClass: 'Wands', mods: [] },
    [{ id: 'misc.ilvl', min: 70, max: 80 }],
    { category: 'weapon.wand' }
  );
  assert.equal(body.query.stats[0].filters.length, 0);
  assert.deepEqual(body.query.filters.misc_filters.filters.ilvl, { min: 70, max: 80 });
});

test('base mode searches the exact base type, not the category', () => {
  const body = buildQuery(
    { rarity: 'rare', baseType: 'Opal Wand', tradeBase: 'Opal Wand', itemClass: 'Wands', mods: [] },
    [],
    { exactBase: true, category: 'weapon.wand' }
  );
  assert.equal(body.query.type, 'Opal Wand');
  assert.equal(body.query.filters, undefined);
});

test('database class names normalize to printed item classes', () => {
  assert.equal(normalizeClass('Body Armour'), 'Body Armours');
  assert.equal(normalizeClass('Wand'), 'Wands');
  assert.equal(categoryFor('Body Armour'), 'armour.chest');
  assert.equal(categoryFor('Wand'), 'weapon.wand');
  assert.equal(isEquipment('Body Armour'), true);
  assert.equal(isEquipment('Wand'), true);
});

test('unidentified items only search unidentified listings', () => {
  const rare = buildQuery(
    {
      rarity: 'rare',
      baseType: 'Vaal Regalia',
      tradeBase: 'Vaal Regalia',
      itemClass: 'Body Armours',
      unidentified: true,
      mods: []
    },
    [],
    { category: 'armour.chest' }
  );
  assert.equal(rare.query.name, undefined);
  assert.equal(rare.query.type, 'Vaal Regalia');
  assert.equal(rare.query.filters.misc_filters.filters.identified.option, 'false');
  assert.equal(rare.query.filters.type_filters.filters.category, undefined);
  assert.equal(rare.query.filters.type_filters.filters.rarity.option, 'rare');

  const unique = buildQuery(
    {
      rarity: 'unique',
      name: 'Twyzel',
      baseType: 'Blasting Wand',
      tradeBase: 'Blasting Wand',
      itemClass: 'Wands',
      unidentified: true,
      mods: []
    },
    []
  );
  assert.equal(unique.query.name, 'Twyzel');
  assert.equal(unique.query.type, 'Blasting Wand');
  assert.equal(unique.query.filters.misc_filters.filters.identified.option, 'false');
  assert.equal(unique.query.filters.type_filters.filters.rarity.option, 'unique');
});

test('weapon property filters keep exact decimals', () => {
  const rows = propertyFilterRows({
    itemClass: 'Wands',
    weapon: { dps: 159.5, aps: 1.39, crit: 6.93 },
    affixes: { maxPrefixes: 3, emptyPrefixes: 1, emptySuffixes: 2 }
  });
  const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
  assert.equal(byId['weapon.dps'].step, 0.01);
  assert.equal(byId['weapon.pdps']?.step ?? 0.01, 0.01);
  assert.equal(byId['weapon.aps'].step, 0.01);
  assert.equal(byId['weapon.crit'].step, 0.01);
  assert.equal(byId['pseudo.pseudo_number_of_empty_prefix_mods'].minOnly, true);
  assert.equal(byId['pseudo.pseudo_number_of_empty_suffix_mods'].minOnly, true);
});

test('cluster jewels use the inline item level in the query', () => {
  const item = {
    itemClass: 'Jewels',
    rarity: 'rare',
    baseType: 'Large Cluster Jewel',
    itemLevel: 84,
    raw: 'Adds 8 Passive Skills',
    mods: []
  };
  const plan = buildClusterPlan(item, { index: new Map() }, { mins: { 'misc.ilvl': 85 } });
  assert.equal(plan.query.type, 'Large Cluster Jewel');
  assert.equal(
    plan.query.filters.type_filters.filters.category.option,
    'jewel.cluster',
    'cluster jewels use the dedicated trade category, never the generic jewel market'
  );
  assert.equal(plan.query.filters.misc_filters.filters.ilvl.min, 85);
});

test('cluster base mode pins the enchant grant and passive count', () => {
  const grantText = 'Added Small Passive Skills grant: 12% increased Attack Damage while holding a Shield';
  const stats = {
    index: new Map([
      [
        normalizeText(grantText),
        [{ type: 'enchant', id: 'enchant.stat_3948993189|123', text: grantText }]
      ]
    ])
  };
  const item = {
    itemClass: 'Jewels',
    rarity: 'rare',
    baseType: 'Large Cluster Jewel',
    itemLevel: 82,
    raw: [
      'Adds 8 Passive Skills',
      '2 Added Passive Skills are Jewel Sockets',
      grantText,
      'Added Small Passive Skills also grant: 5% increased Mana Regeneration Rate',
      '1 Added Passive Skill is Fuel the Fight'
    ].join('\n'),
    mods: []
  };
  const plan = buildClusterPlan(item, stats, { baseMode: true, mins: { 'misc.ilvl': 82 } });
  const ids = plan.query.stats[0].filters.map((filter) => filter.id);
  assert.deepEqual(ids, ['enchant.stat_3086156145', 'enchant.stat_3948993189']);
  assert.equal(plan.query.stats[0].filters[1].value.option, 123);
  assert.equal(plan.query.filters.misc_filters.filters.ilvl.min, 82);
  assert.equal(plan.filters.length, 2);
  assert.ok(plan.filters.every((filter) => filter.baseIdentity && filter.enabled));
});

test('fixed unique modifiers remain searchable', () => {
  const grouped = groupFilters(
    [
      {
        mod: { text: 'Magic Utility Flasks cannot be Used', values: [], fixedUnique: true },
        stat: { id: 'explicit.fixed', text: 'Magic Utility Flasks cannot be Used', type: 'explicit' }
      }
    ],
    { byId: new Map() }
  );
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].id, 'explicit.fixed');
});

test('a single energy-shield roll becomes the total energy-shield pseudo', () => {
  const pseudoId = 'pseudo.pseudo_total_energy_shield';
  const stats = { byId: new Map([[pseudoId, { text: '+# total maximum Energy Shield' }]]) };
  const mod = { text: '+32 to maximum Energy Shield', values: [32], type: 'explicit' };
  const stat = { id: 'explicit.stat_es', text: '+# to maximum Energy Shield', type: 'explicit' };
  const [filter] = groupFilters([{ mod, stat }], stats);
  assert.equal(filter.pseudo, true);
  assert.equal(filter.id, pseudoId);
  assert.equal(filter.roll, 32);
});

test('a single elemental resistance roll becomes a pseudo total', () => {
  const pseudoId = 'pseudo.pseudo_total_elemental_resistance';
  const stats = { byId: new Map([[pseudoId, { text: '+#% total Elemental Resistance' }]]) };
  const mod = {
    text: '+22% to Cold Resistance',
    values: [22],
    type: 'implicit',
    bounds: { min: 20, max: 30 }
  };
  const stat = { id: 'implicit.stat_cold_resistance', text: '+#% to Cold Resistance', type: 'implicit' };
  const [filter] = groupFilters([{ mod, stat }], stats);
  assert.equal(filter.pseudo, true);
  assert.equal(filter.id, pseudoId);
  assert.equal(filter.roll, 22);
  assert.equal(filter.display, '+22% total Elemental Resistance');
  assert.equal(filter.implicitOnly, true);
});

test('PoE1 chaos resistance becomes total chaos pseudo, never elemental resistance', () => {
  const elementalId = 'pseudo.pseudo_total_elemental_resistance';
  const stats = {
    byId: new Map([
      [elementalId, { text: '+#% total Elemental Resistance' }],
      ['pseudo.pseudo_total_chaos_resistance', { text: '+#% total Chaos Resistance' }]
    ])
  };
  const mod = { text: '+22% to Chaos Resistance', values: [22], type: 'implicit' };
  const stat = { id: 'implicit.stat_chaos_resistance', text: '+#% to Chaos Resistance', type: 'implicit' };
  const [filter] = groupFilters([{ mod, stat }], stats);
  assert.equal(filter.pseudo, true);
  assert.equal(filter.id, 'pseudo.pseudo_total_chaos_resistance');
  assert.notEqual(filter.id, elementalId);
});

test('all elemental resistance counts once per element in the pseudo total', () => {
  const pseudoId = 'pseudo.pseudo_total_elemental_resistance';
  const stats = { byId: new Map([[pseudoId, { text: '+#% total Elemental Resistance' }]]) };
  const mod = { text: '+15% to all Elemental Resistances', values: [15], type: 'explicit' };
  const stat = { id: 'explicit.stat_all_res', text: '+#% to all Elemental Resistances', type: 'explicit' };
  const [filter] = groupFilters([{ mod, stat }], stats);
  assert.equal(filter.pseudo, true);
  assert.equal(filter.roll, 45);
});

test('exact base checkbox query keeps the selected mods', () => {
  const body = buildQuery(
    { rarity: 'rare', baseType: 'Obsidian Dagger', tradeBase: 'Obsidian Dagger', itemClass: 'Daggers', mods: [] },
    [{ id: 'explicit.stat_1509134228', min: 17, max: null }],
    { exactBase: true, category: 'weapon.dagger' }
  );
  assert.equal(body.query.type, 'Obsidian Dagger');
  assert.equal(body.query.stats[0].filters[0].id, 'explicit.stat_1509134228');
  assert.equal(body.query.stats[0].filters[0].value.min, 17);
});

test('desecrated mods keep their desecrated stat in the query', () => {
  const stats = {
    byId: new Map([
      ['explicit.stat_1940865751', { text: 'Adds # to # Physical Damage' }],
      ['desecrated.stat_1940865751', { text: 'Adds # to # Physical Damage' }]
    ])
  };
  const mod = {
    text: 'Adds 2 to 5 Physical Damage',
    values: [2, 5],
    type: 'desecrated',
    label: 'desecrated'
  };
  const stat = {
    id: 'desecrated.stat_1940865751',
    text: 'Adds # to # Physical Damage',
    type: 'desecrated'
  };
  const [filter] = groupFilters([{ mod, stat }], stats);
  assert.equal(filter.label, 'desecrated');
  assert.equal(filter.id, 'desecrated.stat_1940865751');
  assert.equal(filter.orIds, undefined);

  const body = buildQuery(
    { rarity: 'rare', baseType: 'Obsidian Dagger', tradeBase: 'Obsidian Dagger', itemClass: 'Daggers', mods: [] },
    [
      { id: 'explicit.stat_1509134228', min: 15 },
      { id: filter.id, min: 2.5 }
    ],
    { exactBase: true, category: 'weapon.dagger' }
  );
  assert.equal(body.query.type, 'Obsidian Dagger');
  assert.equal(body.query.stats.length, 1);
  assert.equal(body.query.stats[0].type, 'and');
  assert.deepEqual(
    body.query.stats[0].filters.map((entry) => entry.id),
    ['explicit.stat_1509134228', 'desecrated.stat_1940865751']
  );
  assert.equal(body.query.stats.some((group) => group.type === 'count'), false);
});

test('multiple life rolls still combine into a pseudo total', () => {
  const pseudoId = 'pseudo.pseudo_total_life';
  const stats = { byId: new Map([[pseudoId, { text: '+# total maximum Life' }]]) };
  const stat = { id: 'explicit.stat_life', text: '+# to maximum Life', type: 'explicit' };
  const mods = [32, 15].map((value) => ({
    text: `+${value} to maximum Life`,
    values: [value],
    type: 'explicit'
  }));
  const [filter] = groupFilters(mods.map((mod) => ({ mod, stat })), stats);
  assert.equal(filter.pseudo, true);
  assert.equal(filter.id, pseudoId);
});

test('single Life rolls use pseudo total Life in PoE2, including plain explicit sources', () => {
  const pseudoId = 'pseudo.pseudo_total_life';
  const stats = {
    byId: new Map([
      [pseudoId, { text: '+# total maximum Life' }],
      ['desecrated.stat_3299347043', { text: '# to maximum Life', type: 'desecrated' }],
      ['desecrated.stat_2923486259', { text: '#% to Chaos Resistance', type: 'desecrated' }]
    ])
  };
  const mod = {
    text: '+37 to maximum Life',
    values: [37],
    type: 'desecrated',
    label: 'desecrated'
  };
  const stat = { id: 'desecrated.stat_3299347043', text: '# to maximum Life', type: 'desecrated' };
  const [filter] = groupFilters([{ mod, stat }], stats, { game: 'poe2' });
  assert.equal(filter.id, pseudoId);
  assert.equal(filter.pseudo, true);
  assert.equal(filter.roll, 37);

  const explicit = { id: 'explicit.stat_3299347043', text: '# to maximum Life', type: 'explicit' };
  const [plain] = groupFilters(
    [{ mod: { ...mod, type: 'explicit', label: 'prefix' }, stat: explicit }],
    stats,
    { game: 'poe2' }
  );
  assert.equal(plain.id, pseudoId);
  assert.equal(plain.pseudo, true);
  assert.equal(plain.roll, 37);
});

test('normal modifiers keep positive ranges', () => {
  const item = {
    rarity: 'unique',
    name: 'Test',
    baseType: 'Mind Cage',
    tradeBase: 'Mind Cage',
    itemClass: 'Helmets',
    mods: []
  };
  const body = buildQuery(item, [{ id: 'explicit.stat_1', min: 10, max: 20 }], { withBase: false });
  const filter = body.query.stats[0].filters[0];
  assert.equal(filter.value.min, 10);
  assert.equal(filter.value.max, 20);
});

test('a zero field does not turn a negative unique roll into a zero minimum', () => {
  const group = { id: 'explicit.stat_4220027924', roll: -14, bounds: { min: -15, max: -10 } };
  assert.equal(groupMin(group, { rarity: 'unique' }, { [group.id]: 0 }, 0.9, false), -14);
});

test('normal unique property filters get the same 5% margin as rares and stay open-ended', () => {
  const rows = propertyFilterRows(
    { rarity: 'unique', itemClass: 'Gloves', defences: { armour: 112, evasion: 98 } },
    {}
  );
  assert.equal(rows.find((row) => row.id === 'armour.ar')?.min, 106);
  assert.equal(rows.find((row) => row.id === 'armour.ev')?.min, 93);
  assert.equal(rows.find((row) => row.id === 'armour.ar')?.max, null);
  assert.equal(rows.find((row) => row.id === 'armour.ev')?.max, null);
});


test('PoE2 socket count is parsed and queried as an equipment filter', () => {
  const { parseItem } = require('../src/main/trade/item-parser.js');
  const text = [
    'Item Class: Body Armours',
    'Rarity: Rare',
    'Test Plate',
    'Expert Plate',
    '--------',
    'Armour: 100',
    '--------',
    'Item Level: 80',
    '--------',
    'Sockets: S S S',
    '--------',
    '+10 to maximum Life',
    '--------',
    'Corrupted'
  ].join('\n');
  const parsed = parseItem(text);
  assert.equal(parsed.item.sockets.length, 3);
  const query = buildQuery(
    { rarity: 'rare', itemClass: 'Body Armours', baseType: 'Expert Plate', tradeBase: 'Expert Plate', mods: [], sockets: parsed.item.sockets },
    [{ id: 'socket.count', min: 3, max: 3 }],
    { category: 'armour.chest', game: 'poe2' }
  );
  assert.equal(query.query.filters.equipment_filters.filters.total_augment_sockets.min, 3);
  assert.equal(query.query.filters.equipment_filters.filters.total_augment_sockets.max, 3);
});



test('influence stat ids are only labelled when exclusive', () => {
  const labels = getEngine('poe1').influenceStatLabels();
  assert.equal(labels.get('implicit.stat_3342989455'), undefined);
  assert.equal(labels.get('implicit.stat_1880071428'), undefined);
  assert.ok(labels.size > 0);
});


test('Foulborn uniques query the real name and mutated flag', () => {
  const base = {
    rarity: 'unique',
    name: "Foulborn Great Old One's Ward",
    tradeName: "Great Old One's Ward",
    baseType: 'Corrugated Buckler',
    tradeBase: 'Corrugated Buckler',
    itemClass: 'Shields',
    variant: 'foulborn',
    mods: [],
    unidentified: false
  };
  const foulborn = buildQuery(base, [], { game: 'poe1' }).query;
  assert.equal(foulborn.name, "Great Old One's Ward");
  assert.equal(foulborn.filters.misc_filters.filters.mutated.option, 'true');
  assert.equal(foulborn.filters.misc_filters.filters.foulborn_item, undefined);
  const normal = buildQuery({ ...base, name: "Great Old One's Ward", tradeName: undefined, variant: null }, [], { game: 'poe1' }).query;
  assert.equal(normal.filters.misc_filters, undefined);
});


test('influence listing labels only use exclusive stat ids', () => {
  const labels = getEngine('poe1').influenceStatLabels();
  // Shared by base/unique and influence domains, so it must not be labelled.
  assert.equal(labels.get('implicit.stat_3342989455'), undefined);
  assert.equal(labels.get('implicit.stat_1880071428'), undefined);
  assert.ok(labels.size > 0);
});

test('PoE2 sums pure and hybrid increased Physical Damage into one explicit stat filter', () => {
  const incPhys = { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage', type: 'explicit' };
  const stats = { byId: new Map([[incPhys.id, incPhys]]) };
  const make = (value, bounds, tier) => ({
    mod: {
      text: `${value}% increased Physical Damage`,
      display: `${value}(${bounds.min}-${bounds.max})% increased Physical Damage`,
      values: [value],
      bounds,
      type: 'explicit',
      label: 'prefix',
      tier
    },
    stat: incPhys
  });
  const groups = groupFilters(
    [make(67, { min: 65, max: 84 }, 6), make(18, { min: 15, max: 19 }, 8)],
    stats,
    { game: 'poe2' }
  );
  assert.equal(groups.length, 1);
  const [group] = groups;
  assert.equal(group.id, incPhys.id);
  assert.equal(group.key, incPhys.id);
  assert.equal(group.pseudo, true);
  assert.equal(group.mods.length, 2);
  assert.equal(group.roll, 85);
  assert.deepEqual(group.bounds, { min: 80, max: 103 });
  assert.equal(group.display, '85(80-103)% increased Physical Damage');
  // 5% margin under the combined roll, floored at the combined band minimum.
  assert.equal(groupMin(group, { rarity: 'rare' }, {}, 0.95, false), 81);

  // The query carries one summed explicit filter; GGG adds pure + hybrid rolls.
  const body = buildQuery(
    {
      rarity: 'rare',
      name: 'Woe Edge',
      baseType: 'Ritual Sword',
      tradeBase: 'Ritual Sword',
      itemClass: 'Two Hand Swords',
      mods: []
    },
    [{ id: group.id, min: 81, max: null }],
    { game: 'poe2', category: 'weapon.twosword' }
  );
  const statFilters = body.query.stats.flatMap((entry) => entry.filters || []);
  assert.equal(statFilters.length, 1);
  assert.equal(statFilters[0].id, incPhys.id);
  assert.deepEqual(statFilters[0].value, { min: 81 });
});

test('PoE2 keeps the hybrid accuracy part as its own row with its own roll', () => {
  const incPhys = { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage', type: 'explicit' };
  const accuracy = { id: 'explicit.stat_691932474', text: '# to Accuracy Rating', type: 'explicit' };
  const stats = { byId: new Map([[incPhys.id, incPhys], [accuracy.id, accuracy]]) };
  const resolutions = [
    {
      mod: {
        text: '67% increased Physical Damage',
        values: [67],
        bounds: { min: 65, max: 84 },
        type: 'explicit',
        label: 'prefix',
        tier: 6
      },
      stat: incPhys
    },
    {
      mod: {
        text: '18% increased Physical Damage',
        values: [18],
        bounds: { min: 15, max: 19 },
        type: 'explicit',
        label: 'prefix',
        tier: 8
      },
      stat: incPhys
    },
    {
      mod: {
        text: '+18 to Accuracy Rating',
        values: [18],
        bounds: { min: 16, max: 20 },
        type: 'explicit',
        label: 'prefix',
        tier: 8
      },
      stat: accuracy
    }
  ];
  const groups = groupFilters(resolutions, stats, { game: 'poe2' });
  assert.equal(groups.length, 2);
  const phys = groups.find((group) => group.id === incPhys.id);
  const acc = groups.find((group) => group.id === accuracy.id);
  assert.equal(phys.roll, 85);
  assert.equal(acc.pseudo, false);
  assert.equal(acc.roll, 18);
  assert.equal(acc.tier, 8);
  assert.equal(groupMin(acc, { rarity: 'rare' }, {}, 0.95, false), 18);
});

test('PoE1 uses the total increased Physical Damage pseudo stat for hybrid pairs', () => {
  const pseudoId = 'pseudo.pseudo_increased_physical_damage';
  const incPhys = { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage', type: 'explicit' };
  const stats = {
    byId: new Map([
      [incPhys.id, incPhys],
      [pseudoId, { id: pseudoId, text: '#% total increased Physical Damage' }]
    ])
  };
  const mods = [67, 18].map((value) => ({
    mod: {
      text: `${value}% increased Physical Damage`,
      values: [value],
      bounds: { min: value - 2, max: value + 2 },
      type: 'explicit'
    },
    stat: incPhys
  }));
  const groups = groupFilters(mods, stats, { game: 'poe1' });
  assert.equal(groups.length, 1);
  assert.equal(groups[0].id, pseudoId);
  assert.equal(groups[0].pseudo, true);
  assert.equal(groups[0].roll, 85);
  assert.equal(groups[0].display, '85% total increased Physical Damage');
});

test('PoE2 attack speed and increased physical damage stay explicit (EE2 keeps those pseudo rules disabled)', () => {
  const attack = { id: 'explicit.stat_attack_speed', text: '#% increased Attack Speed', type: 'explicit' };
  const phys = { id: 'explicit.stat_physical', text: '#% increased Physical Damage', type: 'explicit' };
  const stats = {
    byId: new Map([
      [attack.id, attack],
      [phys.id, phys],
      ['pseudo.pseudo_total_attack_speed', { text: '#% total Attack Speed' }],
      ['pseudo.pseudo_increased_physical_damage', { text: '#% total increased Physical Damage' }]
    ])
  };
  const attackGroups = groupFilters(
    [10, 8].map((value) => ({
      mod: { text: `${value}% increased Attack Speed`, values: [value], type: 'explicit' },
      stat: attack
    })),
    stats,
    { game: 'poe2' }
  );
  assert.equal(attackGroups.length, 1);
  assert.match(attackGroups[0].id, /^explicit\.stat_attack_speed/);
  const physGroups = groupFilters(
    [60, 18].map((value) => ({
      mod: { text: `${value}% increased Physical Damage`, values: [value], type: 'explicit' },
      stat: phys
    })),
    stats,
    { game: 'poe2' }
  );
  assert.equal(physGroups.length, 1);
  assert.equal(physGroups[0].id, 'explicit.stat_physical');
});

test('duplicate rows that cannot be summed keep unique keys and independent minimums', () => {
  // Adds # to # Physical Damage is a two-placeholder stat, so rows stay
  // separate; their keys must still differ so inputs do not overwrite each other.
  const adds = { id: 'explicit.stat_1940865751', text: 'Adds # to # Physical Damage', type: 'explicit' };
  const stats = { byId: new Map([[adds.id, adds]]) };
  const mods = [
    { text: 'Adds 7 to 14 Physical Damage', values: [7, 14], bounds: { min: 10.5, max: 16 }, type: 'explicit' },
    { text: 'Adds 8 to 16 Physical Damage', values: [8, 16], bounds: { min: 12, max: 18 }, type: 'explicit' }
  ];
  const groups = groupFilters(mods.map((mod) => ({ mod, stat: adds })), stats, { game: 'poe2' });
  assert.equal(groups.length, 2);
  assert.equal(groups[0].id, adds.id);
  assert.equal(groups[1].id, adds.id);
  assert.notEqual(groups[0].key, groups[1].key);
  assert.equal(groupMin(groups[0], { rarity: 'rare' }, {}, 0.95, false), 10);
  assert.equal(groupMin(groups[0], { rarity: 'rare' }, { [groups[0].key]: 12 }, 0.95, false), 12);
  assert.equal(groupMin(groups[1], { rarity: 'rare' }, { [groups[0].key]: 12 }, 0.95, false), 12);
  assert.equal(groupMin(groups[1], { rarity: 'rare' }, { [groups[1].key]: 20 }, 0.95, false), 20);
});
