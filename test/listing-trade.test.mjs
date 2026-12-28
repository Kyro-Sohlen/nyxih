import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { listingQueryFilters, preferLocalStat, tradeStatRolls, mapListing } = require('../src/main/trade/client.js');
const { buildIndex, resolveMod } = require('../src/main/trade/stats.js');
const { buildQuery } = require('../src/main/trade/query.js');
const { buildBody } = require('../src/main/trade/search-service.js');
const { parseItem } = require('../src/main/trade/item-parser.js');

function statsIndex() {
  return {
    index: buildIndex([
      {
        id: 'explicit',
        entries: [
          { id: 'explicit.stat_phys', text: '#% increased Physical Damage' },
          { id: 'explicit.stat_adds', text: 'Adds # to # Physical Damage' },
          { id: 'explicit.stat_accuracy_global', text: '# to Accuracy Rating' },
          { id: 'explicit.stat_accuracy_local', text: '# to Accuracy Rating (Local)' },
          { id: 'explicit.stat_attack_speed_global', text: '#% increased Attack Speed' },
          { id: 'explicit.stat_attack_speed_local', text: '#% increased Attack Speed (Local)' },
          { id: 'explicit.stat_life_kill', text: 'Gain # Life per Enemy Killed' },
          { id: 'explicit.stat_stun', text: 'Causes #% increased Stun Buildup' }
        ]
      },
      {
        id: 'implicit',
        entries: [
          { id: 'implicit.stat_impale_electrified', text: 'Impales inflicted with this Weapon are Electrified' },
          { id: 'implicit.stat_fire_cold', text: '+#% to Fire and Cold Resistances' }
        ]
      }
    ]).byText
  };
}

const chargedDirk = {
  mods: [
    { type: 'implicit', text: 'Impales inflicted with this Weapon are Electrified', value: 0 },
    { type: 'explicit', text: '21% increased Physical Damage', value: 21 },
    { type: 'explicit', text: 'Adds 6 to 10 Physical Damage', value: 8 },
    { type: 'explicit', text: '+32 to Accuracy Rating', value: 32 },
    { type: 'explicit', text: '7% increased Attack Speed', value: 7 },
    { type: 'explicit', text: 'Gain 29 Life per Enemy Killed', value: 29 },
    { type: 'explicit', text: 'Causes 51% increased Stun Buildup', value: 51 }
  ]
};

test('Open in trade uses local stat twins for weapon rolls', () => {
  const filters = listingQueryFilters(chargedDirk, statsIndex(), { game: 'poe2', preferLocal: true });
  const accuracy = filters.find((entry) => entry.id.includes('accuracy'));
  const attackSpeed = filters.find((entry) => entry.id.includes('attack_speed'));
  assert.equal(accuracy.id, 'explicit.stat_accuracy_local');
  assert.deepEqual(accuracy.value, { min: 32, max: 32 });
  assert.equal(attackSpeed.id, 'explicit.stat_attack_speed_local');
  assert.deepEqual(attackSpeed.value, { min: 7, max: 7 });
});

test('Open in trade omits min/max for numberless implicits', () => {
  const filters = listingQueryFilters(chargedDirk, statsIndex(), { game: 'poe2', preferLocal: true });
  const implicit = filters.find((entry) => entry.id.startsWith('implicit.'));
  assert.equal(implicit.id, 'implicit.stat_impale_electrified');
  assert.equal('value' in implicit, false);
});

test('Open in trade keeps values for implicits that have a roll', () => {
  const filters = listingQueryFilters(
    { mods: [{ type: 'implicit', text: '+9% to Fire and Cold Resistances', value: 9 }] },
    statsIndex(),
    { game: 'poe2', preferLocal: true }
  );
  assert.equal(filters[0].id, 'implicit.stat_fire_cold');
  assert.deepEqual(filters[0].value, { min: 9, max: 9 });
});

test('Open in trade derives a missing mod value from the printed roll', () => {
  const filters = listingQueryFilters(
    { mods: [{ type: 'explicit', text: '21% increased Physical Damage' }] },
    statsIndex(),
    { game: 'poe2', preferLocal: true }
  );
  assert.equal(filters.length, 1);
  assert.deepEqual(filters[0].value, { min: 21, max: 21 });
});

test('local twin preference follows item class and stat kind', () => {
  assert.equal(preferLocalStat('Daggers', '#% increased Attack Speed', 'explicit', 'poe2'), true);
  assert.equal(preferLocalStat('Daggers', '# to Accuracy Rating', 'explicit', 'poe2'), true);
  assert.equal(preferLocalStat('Gloves', '#% increased Attack Speed', 'explicit', 'poe2'), false);
  assert.equal(preferLocalStat('Quivers', '# to Accuracy Rating', 'explicit', 'poe2'), false);
  assert.equal(preferLocalStat('Shields', '#% increased Block chance', 'explicit', 'poe2'), true);
  assert.equal(preferLocalStat('Body Armours', '# to maximum Energy Shield', 'explicit', 'poe1'), true);
  assert.equal(preferLocalStat('Rings', '# to Accuracy Rating', 'explicit', 'poe1'), false);
});

test('Open in trade averages multi-placeholder rolls', () => {
  const filters = listingQueryFilters(
    { mods: [{ type: 'explicit', text: 'Adds 6 to 10 Physical Damage' }] },
    statsIndex(),
    { game: 'poe2', preferLocal: true }
  );
  assert.equal(filters[0].id, 'explicit.stat_adds');
  assert.deepEqual(filters[0].value, { min: 8, max: 8 });
});

test('Open in trade keeps option stats as full ids without min/max values', () => {
  const index = {
    index: buildIndex([
      {
        id: 'explicit',
        entries: [{ id: 'explicit.stat_choice|2', text: 'Upgrades Radius to Large' }]
      }
    ]).byText
  };
  const filters = listingQueryFilters(
    { mods: [{ type: 'explicit', text: 'Upgrades Radius to Large', value: 0 }] },
    index,
    { game: 'poe2', preferLocal: false }
  );
  assert.equal(filters[0].id, 'explicit.stat_choice|2');
  assert.equal(filters[0].value, undefined);
});

test('listing rows and Open in Trade keep rune/desecrated sources in the right search families', () => {
  const listing = mapListing(
    {
      id: 'listing-source-test',
      listing: { price: { amount: 1, currency: 'chaos' }, account: { name: 'Seller' }, indexed: null },
      item: {
        name: 'Test Gloves',
        typeLine: 'Test Gloves',
        baseType: 'Test Gloves',
        frameType: 2,
        rarity: 'rare',
        explicitMods: [{ description: '+106 to maximum Life', flags: { desecrated: true } }],
        runeMods: [{ description: 'Adds 1 to 10 Lightning Damage' }],
        desecratedMods: [{ description: '+20% to Fire Resistance', mods: [{ tier: 'P2', name: 'Rotund' }] }]
      }
    },
    new Map(),
    null,
    'poe2'
  );
  assert.ok(listing, 'listing maps');
  assert.ok(
    listing.mods.some((mod) => mod.type === 'rune' && /Lightning Damage/.test(mod.text)),
    'runeMods stay rune'
  );
  assert.ok(
    listing.mods.some((mod) => mod.type === 'desecrated' && /maximum Life/.test(mod.text)),
    'flags.desecrated in explicitMods becomes desecrated'
  );
  assert.ok(
    listing.mods.some((mod) => mod.type === 'desecrated' && /Fire Resistance/.test(mod.text)),
    'desecratedMods stay desecrated'
  );
  assert.ok(listing.affixes && listing.affixes.prefixes >= 1, 'desecrated prefixes count as a prefix slot');

  const index = {
    index: buildIndex([
      {
        id: 'explicit',
        entries: [
          { id: 'explicit.stat_lightning', text: 'Adds # to # Lightning Damage' },
          { id: 'explicit.stat_life', text: '# to maximum Life' },
          { id: 'explicit.stat_fire', text: '#% to Fire Resistance' }
        ]
      },
      {
        id: 'rune',
        entries: [{ id: 'rune.stat_lightning', text: 'Adds # to # Lightning Damage' }]
      },
      {
        id: 'desecrated',
        entries: [
          { id: 'desecrated.stat_life', text: '# to maximum Life' },
          { id: 'desecrated.stat_fire', text: '#% to Fire Resistance' }
        ]
      }
    ]).byText
  };
  const filters = listingQueryFilters(
    { mods: listing.mods },
    index,
    { game: 'poe2', preferLocal: false }
  );
  const ids = filters.map((filter) => filter.id);
  assert.ok(ids.includes('rune.stat_lightning'), 'rune rows use the Rune family');
  assert.ok(ids.includes('desecrated.stat_life'), 'desecrated Life keeps the desecrated family');
  assert.ok(ids.includes('desecrated.stat_fire'), 'desecrated Fire res keeps the desecrated family');
});

test('price query keeps option ids as the full GGG stat id', () => {
  const body = buildQuery(
    { rarity: 'rare', baseType: 'Large Cluster Jewel', itemClass: 'Jewels', game: 'poe1' },
    [{ id: 'enchant.stat_3948993189|2', min: null, max: null }],
    { category: 'jewel', game: 'poe1' }
  );
  assert.deepEqual(body.query.stats[0].filters[0], {
    id: 'enchant.stat_3948993189|2',
    disabled: false,
    hide: false
  });
});

test('Prism of Belief skill option keeps its pipe id so GGG matches listings', () => {
  const body = buildQuery(
    {
      rarity: 'unique',
      name: 'Prism of Belief',
      baseType: 'Diamond',
      itemClass: 'Jewels',
      game: 'poe2'
    },
    [{ id: 'explicit.stat_448592698|116', min: 1, max: 1 }],
    { category: null, exactBase: true, game: 'poe2' }
  );
  assert.deepEqual(body.query.stats[0].filters[0], {
    id: 'explicit.stat_448592698|116',
    disabled: false,
    hide: false,
    value: { min: 1, max: 1 }
  });
});

test('Prism of Belief mods survive a clipboard/OCR copy without an Item Level line', () => {
  const raw = [
    'Item Class: Jewels',
    'Rarity: Unique',
    'Prism of Belief',
    'Diamond',
    '--------',
    'Limited to: 1',
    '--------',
    '{ Unique Modifier }',
    '+1(1-2) to Level of all Ice Shards Skills',
    '--------',
    'Entropy can be reversed.',
    '--------',
    'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.',
    '--------',
    'Corrupted'
  ].join('\n');
  const parsed = parseItem(raw, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.rarity, 'unique');
  assert.equal(parsed.item.name, 'Prism of Belief');
  assert.equal(parsed.item.baseType, 'Diamond');
  assert.deepEqual(
    parsed.item.mods.map((mod) => mod.text),
    ['+1 to Level of all Ice Shards Skills']
  );
  assert.equal(parsed.item.mods[0].type, 'explicit');
});

test('Trade Search keeps option ids and normal min/max', () => {
  const body = buildBody(
    {
      stats: [
        { id: 'explicit.stat_3891355829|1', min: 100, max: 200 },
        { id: 'explicit.stat_1509134228', min: 21, max: 30 }
      ],
      filters: {}
    },
    { filters: [], stats: [] }
  );
  assert.deepEqual(body.query.stats[0].filters[0], {
    id: 'explicit.stat_3891355829|1',
    disabled: false,
    hide: false
  });
  assert.deepEqual(body.query.stats[0].filters[1].value, { min: 21, max: 30 });
});

test('local twins keep the requested stat type (implicit/rune/fractured)', () => {
  const index = buildIndex([
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_armour_local', text: '+# to Armour (Local)' },
        { id: 'explicit.stat_attack_speed_local', text: '#% increased Attack Speed (Local)' },
        { id: 'explicit.stat_attack_speed', text: '#% increased Attack Speed' }
      ]
    },
    { id: 'implicit', entries: [{ id: 'implicit.stat_armour_local', text: '+# to Armour (Local)' }] },
    { id: 'rune', entries: [{ id: 'rune.stat_attack_speed_local', text: '#% increased Attack Speed (Local)' }] },
    {
      id: 'fractured',
      entries: [{ id: 'fractured.stat_attack_speed_local', text: '#% increased Attack Speed (Local)' }]
    }
  ]).byText;
  assert.equal(
    resolveMod({ text: '+500 to Armour', type: 'implicit', values: [] }, index, 'implicit', {
      preferLocal: true,
      game: 'poe1'
    }).id,
    'implicit.stat_armour_local'
  );
  assert.equal(
    resolveMod({ text: '7% increased Attack Speed', type: 'rune', values: [] }, index, 'rune', {
      preferLocal: true,
      game: 'poe2'
    }).id,
    'rune.stat_attack_speed_local'
  );
  assert.equal(
    resolveMod({ text: '7% increased Attack Speed', type: 'fractured', values: [] }, index, 'fractured', {
      preferLocal: true,
      game: 'poe2'
    }).id,
    'fractured.stat_attack_speed_local'
  );
  assert.equal(
    resolveMod({ text: '7% increased Attack Speed', type: 'explicit', values: [] }, index, 'explicit', {
      preferLocal: false,
      game: 'poe2'
    }).id,
    'explicit.stat_attack_speed'
  );
});

test('the worded rune "additional Arrow" modifier resolves to the numeric trade stat', () => {
  const index = buildIndex([
    {
      id: 'rune',
      entries: [
        {
          id: 'rune.stat_3885405204',
          text: 'Bow Attacks fire # additional Arrows'
        }
      ]
    },
    {
      id: 'explicit',
      entries: [
        {
          id: 'explicit.stat_3885405204',
          text: 'Bow Attacks fire # additional Arrows'
        }
      ]
    }
  ]).byText;
  const mod = { text: 'Bow Attacks fire an additional Arrow', type: 'rune', values: [] };
  const hit = resolveMod(mod, index, 'rune', { game: 'poe2' });
  assert.equal(hit?.id, 'rune.stat_3885405204');
  assert.equal(hit?.type, 'rune');
  assert.deepEqual(mod.values, [1]);
});

test('Open in trade uses the inferred 1 for the worded additional Arrow instead of sending 0/0', () => {
  const index = buildIndex([
    {
      id: 'rune',
      entries: [
        { id: 'rune.stat_3885405204', text: 'Bow Attacks fire # additional Arrows' }
      ]
    },
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_3885405204', text: 'Bow Attacks fire # additional Arrows' }
      ]
    }
  ]).byText;
  const filters = listingQueryFilters(
    {
      mods: [
        { type: 'rune', text: 'Bow Attacks fire an additional Arrow', value: null }
      ]
    },
    { index },
    { game: 'poe2', preferLocal: true }
  );
  assert.equal(filters.length, 1);
  assert.equal(filters[0].id, 'rune.stat_3885405204');
  assert.deepEqual(
    filters[0].value,
    { min: 1, max: 1 },
    'the resolved worded value must not fall back to Number(null) === 0'
  );
});

test('tradeStatRolls extracts only placeholder rolls, not literal constants', () => {
  assert.deepEqual(
    tradeStatRolls(
      'Adds 5 to 10 Lightning Damage to Attacks per 20 Intelligence',
      'Adds # to # Lightning Damage to Attacks per 20 Intelligence'
    ),
    [5, 10]
  );
  assert.deepEqual(
    tradeStatRolls(
      'Alternating every 5 seconds: Take 4% more Damage from Hits Take 7% more Damage over time',
      'Alternating every 5 seconds: Take #% more Damage from Hits Take #% more Damage over time'
    ),
    [4, 7]
  );
  assert.deepEqual(
    tradeStatRolls('7% increased Attack Speed', '#% increased Attack Speed (Local)'),
    [7]
  );
  assert.deepEqual(tradeStatRolls('Impales inflicted with this Weapon are Electrified', 'Impales inflicted with this Weapon are Electrified'), []);
});

test('Open in trade ignores literal numbers when averaging a compound stat', () => {
  const filters = listingQueryFilters(
    {
      mods: [
        {
          type: 'explicit',
          text: 'Adds 5 to 10 Lightning Damage to Attacks per 20 Intelligence',
          value: 11.67
        }
      ]
    },
    {
      index: buildIndex([
        {
          id: 'explicit',
          entries: [{ id: 'explicit.stat_per_int', text: 'Adds # to # Lightning Damage to Attacks per 20 Intelligence' }]
        }
      ]).byText
    },
    { game: 'poe2', preferLocal: false }
  );
  assert.equal(filters[0].id, 'explicit.stat_per_int');
  assert.deepEqual(filters[0].value, { min: 7.5, max: 7.5 });
});
