import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildImportedState } = require('../src/renderer/js/search-import.js');
const { buildBody } = require('../src/main/trade/search-service.js');

const meta = {
  stats: [
    {
      id: 'explicit',
      label: 'Explicit',
      entries: [
        { id: 'explicit.stat_2891184298', text: '#% increased Cast Speed' },
        { id: 'explicit.stat_3372524247', text: '#% to Fire Resistance' }
      ]
    },
    {
      id: 'pseudo',
      label: 'Pseudo',
      entries: [{ id: 'pseudo.pseudo_total_elemental_resistance', text: '+#% total Elemental Resistance' }]
    }
  ]
};

test('imported Price Check query becomes visible Trade Search filters and selected stats', () => {
  const queryBody = {
    query: {
      status: { option: 'available' },
      stats: [
        {
          type: 'and',
          filters: [
            { id: 'explicit.stat_2891184298', value: { min: 23 } },
            { id: 'pseudo.pseudo_total_elemental_resistance', value: { min: 38 } },
            { id: 'explicit.stat_3372524247', value: { min: 1, max: 1 } }
          ]
        }
      ],
      filters: {
        type_filters: { filters: { category: { option: 'accessory.amulet' } } },
        trade_filters: { filters: { price: { min: 1, max: 100 }, collapse: { option: 'false' } } }
      }
    },
    sort: { price: 'asc' }
  };
  const state = buildImportedState(queryBody, {
    meta,
    statLabels: {
      'explicit.stat_2891184298': '+24(24-24)% increased Cast Speed',
      'pseudo.pseudo_total_elemental_resistance': '+40% total Elemental Resistance'
    }
  });
  assert.deepEqual(state.filters, {
    'type_filters|category': { option: 'accessory.amulet' },
    'trade_filters|price': { min: 1, max: 100 },
    'trade_filters|collapse': { option: 'false' }
  });
  assert.deepEqual(state.openGroups, ['type_filters', 'trade_filters']);
  assert.equal(state.stats.length, 3);
  assert.deepEqual(
    state.stats.map((stat) => [stat.id, stat.text, stat.type, stat.min, stat.max]),
    [
      ['explicit.stat_2891184298', '+24(24-24)% increased Cast Speed', 'explicit', 23, ''],
      ['pseudo.pseudo_total_elemental_resistance', '+40% total Elemental Resistance', 'pseudo', 38, ''],
      ['explicit.stat_3372524247', '#% to Fire Resistance', 'explicit', 1, 1]
    ]
  );
  assert.equal(state.queryName, '');
  assert.equal(state.itemKind, null);
  assert.equal(state.status, 'available');
});

test('name/type queries keep base or unique identity; meta labels and option stats are imported', () => {
  const unique = buildImportedState(
    {
      query: {
        status: { option: 'securable' },
        name: 'Kalandra\u2019s Touch',
        type: 'Amulet',
        stats: [
          {
            type: 'and',
            filters: [
              { id: 'explicit.stat_2891184298', value: { option: 3 } },
              { id: 'explicit.stat_3372524247', value: { min: 10 }, disabled: true }
            ]
          }
        ]
      }
    },
    { meta }
  );
  assert.equal(unique.queryName, 'Kalandra\u2019s Touch');
  assert.equal(unique.itemKind, 'unique');
  assert.equal(unique.stats.length, 1);
  assert.deepEqual(unique.stats[0], {
    id: 'explicit.stat_2891184298|3',
    text: '#% increased Cast Speed',
    type: 'explicit',
    group: 'Explicit',
    min: '',
    max: ''
  });
  const base = buildImportedState({ query: { status: { option: 'available' }, type: 'Solar Amulet' } }, { meta });
  assert.equal(base.queryName, 'Solar Amulet');
  assert.equal(base.itemKind, 'base');
  assert.deepEqual(base.stats, []);
});

test('imported query preserves AND / NOT / IF / COUNT / WEIGHTED SUM groups and weights', () => {
  const queryBody = {
    query: {
      status: { option: 'securable' },
      stats: [
        { type: 'and', filters: [{ id: 'explicit.stat_2891184298', value: { min: 23 } }] },
        { type: 'not', filters: [{ id: 'explicit.stat_3372524247', value: { min: 1 } }] },
        {
          type: 'count',
          value: { min: 1, max: 2 },
          filters: [
            { id: 'explicit.stat_2891184298', value: { min: 5 } },
            { id: 'pseudo.pseudo_total_elemental_resistance', value: { min: 10 } }
          ]
        },
        { type: 'if', value: { min: 1 }, filters: [{ id: 'explicit.stat_3372524247', value: { min: 1 } }] },
        {
          type: 'weight',
          value: { min: 40, max: 100 },
          filters: [
            { id: 'explicit.stat_2891184298', value: { min: 5, weight: 2 } },
            { id: 'explicit.stat_3372524247', value: { weight: 0.5 } }
          ]
        }
      ]
    }
  };
  const state = buildImportedState(queryBody, { meta });
  assert.deepEqual(
    state.statGroups.map((group) => [group.type, group.min ?? '', group.max ?? '', group.filters.length]),
    [
      ['and', '', '', 1],
      ['not', '', '', 1],
      ['count', 1, 2, 2],
      ['if', 1, '', 1],
      ['weight', 40, 100, 2]
    ]
  );
  assert.equal(state.statGroups[4].filters[0].weight, 2);
  assert.equal(state.statGroups[4].filters[0].min, 5);
  assert.equal(state.statGroups[4].filters[1].weight, 0.5);
  // Legacy flat list still has each distinct stat once.
  assert.deepEqual(state.stats.map((stat) => stat.id), [
    'explicit.stat_2891184298',
    'explicit.stat_3372524247',
    'pseudo.pseudo_total_elemental_resistance'
  ]);
});

test('query without stat groups imports as one empty AND group', () => {
  const state = buildImportedState({ query: { status: { option: 'available' }, type: 'Solar Amulet' } }, { meta });
  assert.deepEqual(state.statGroups, [{ type: 'and', filters: [] }]);
});

test('buildBody emits GGG stats groups for every supported group type', () => {
  const payload = {
    status: 'securable',
    statGroups: [
      {
        type: 'and',
        filters: [
          { id: 'explicit.stat_1', min: 5, max: 10 },
          { id: 'explicit.stat_opt|2', min: '', max: '' }
        ]
      },
      { type: 'not', filters: [{ id: 'explicit.stat_2', min: 1 }] },
      {
        type: 'count',
        min: 1,
        max: 3,
        filters: [
          { id: 'explicit.stat_1', min: 1 },
          { id: 'explicit.stat_2', min: 1 }
        ]
      },
      { type: 'if', filters: [{ id: 'explicit.stat_3', min: 2 }] },
      {
        type: 'weight',
        variant: 'v2',
        min: 40,
        filters: [
          { id: 'explicit.stat_1', min: 5, weight: 2 },
          { id: 'explicit.stat_2', weight: 0.5 }
        ]
      },
      { type: 'and', filters: [] }
    ]
  };
  const body = buildBody(payload, { filters: [] });
  // The first weighted-sum group is emitted at index 0 so the statgroup.0 sort
  // references it (same convention as Path of Building / GGG purchase links).
  assert.deepEqual(body.query.stats, [
    {
      type: 'weight',
      value: { min: 40 },
      filters: [
        { id: 'explicit.stat_1', value: { min: 5, weight: 2 }, disabled: false, hide: false },
        { id: 'explicit.stat_2', value: { weight: 0.5 }, disabled: false, hide: false }
      ]
    },
    {
      type: 'and',
      filters: [
        { id: 'explicit.stat_1', value: { min: 5, max: 10 }, disabled: false, hide: false },
        { id: 'explicit.stat_opt|2', disabled: false, hide: false }
      ]
    },
    {
      type: 'not',
      filters: [{ id: 'explicit.stat_2', value: { min: 1 }, disabled: false, hide: false }]
    },
    {
      type: 'count',
      value: { min: 1, max: 3 },
      filters: [
        { id: 'explicit.stat_1', value: { min: 1 }, disabled: false, hide: false },
        { id: 'explicit.stat_2', value: { min: 1 }, disabled: false, hide: false }
      ]
    },
    {
      type: 'if',
      filters: [{ id: 'explicit.stat_3', value: { min: 2 }, disabled: false, hide: false }]
    }
  ]);
  assert.deepEqual(body.sort, { 'statgroup.0': 'desc' });
  assert.equal(body.engine, 'new');
});

test('buildBody defaults COUNT/IF/weight values and keeps legacy flat stats working', () => {
  const grouped = buildBody(
    {
      status: 'securable',
      statGroups: [
        { type: 'count', filters: [{ id: 'explicit.stat_1', min: 1 }] },
        { type: 'if', filters: [{ id: 'explicit.stat_2', min: 1 }] },
        { type: 'weight', filters: [{ id: 'explicit.stat_3', weight: 2 }] }
      ]
    },
    { filters: [] }
  );
  // Weight group is moved to index 0; COUNT and IF keep their relative order.
  assert.equal(grouped.query.stats[0].type, 'weight');
  assert.deepEqual(grouped.query.stats[0].value, { min: 0 });
  assert.equal(grouped.query.stats[1].type, 'count');
  assert.deepEqual(grouped.query.stats[1].value, { min: 1 });
  assert.equal(grouped.query.stats[2].type, 'if');
  assert.equal(grouped.query.stats[2].value, undefined);
  assert.deepEqual(grouped.sort, { 'statgroup.0': 'desc' });

  const legacy = buildBody(
    { status: 'securable', stats: [{ id: 'explicit.stat_1', min: 7 }] },
    { filters: [] }
  );
  assert.deepEqual(legacy.query.stats, [
    { type: 'and', filters: [{ id: 'explicit.stat_1', value: { min: 7 }, disabled: false, hide: false }] }
  ]);
  assert.deepEqual(legacy.sort, { price: 'asc' });
});

test('buildBody emits Crucible and Mercenary domain groups for Path of Exile 1', () => {
  const body = buildBody(
    {
      status: 'securable',
      statGroups: [
        {
          type: 'mercenary',
          filters: [
            { id: 'mercenary.skill_5893', min: 1 },
            { id: 'mercenary.skill_41484', min: 1 }
          ]
        },
        {
          type: 'crucible',
          min: 2,
          filters: [
            { id: 'crucible.mod_58320' },
            { id: 'crucible.mod_2397' }
          ]
        }
      ]
    },
    { filters: [] }
  );
  assert.deepEqual(body.query.stats, [
    {
      type: 'mercenary',
      filters: [
        { id: 'mercenary.skill_5893', value: { min: 1 }, disabled: false, hide: false },
        { id: 'mercenary.skill_41484', value: { min: 1 }, disabled: false, hide: false }
      ]
    },
    {
      type: 'crucible',
      value: { min: 2 },
      filters: [
        { id: 'crucible.mod_58320', value: {}, disabled: false, hide: false },
        { id: 'crucible.mod_2397', value: {}, disabled: false, hide: false }
      ]
    }
  ]);
  assert.deepEqual(body.sort, { price: 'asc' });
});

test('buildBody keeps level and price caps when the active sort is physical DPS', () => {
  const filterMeta = {
    filters: [
      { id: 'req_filters', filters: [{ id: 'lvl', minMax: true }] },
      { id: 'trade_filters', filters: [{ id: 'price', option: true }] }
    ]
  };
  const body = buildBody(
    {
      status: 'available',
      filters: {
        'req_filters|lvl': { max: 42 },
        'trade_filters|price': { max: 1, option: 'chaos' }
      },
      sortKey: 'pdps',
      sortDirection: 'desc'
    },
    filterMeta
  );
  assert.deepEqual(body.query.filters.req_filters.filters, { lvl: { max: 42 } });
  assert.deepEqual(body.query.filters.trade_filters.filters, {
    price: { option: 'chaos', max: 1 }
  });
  assert.deepEqual(body.sort, { pdps: 'desc' });
});

test('inactive Trade stat rows stay in the saved group but are sent disabled', () => {
  const body = buildBody(
    {
      statGroups: [
        {
          type: 'and',
          filters: [
            { id: 'explicit.stat_1', min: 5, disabled: true },
            { id: 'explicit.stat_2', min: 10, disabled: false },
            { id: 'explicit.stat_opt|1', disabled: true }
          ]
        }
      ]
    },
    { filters: [] }
  );
  const filters = body.query.stats[0].filters;
  assert.equal(filters[0].disabled, true, 'inactive numeric stat is kept but disabled');
  assert.equal(filters[1].disabled, false, 'active numeric stat remains enabled');
  assert.equal(filters[2].disabled, true, 'inactive option stat is kept but disabled');
});

test('buildBody sends server-wide price and domain-qualified stat sort columns', () => {
  const price = buildBody({ sortKey: 'price', sortDirection: 'asc' }, { filters: [] });
  assert.deepEqual(price.sort, { price: 'asc' });
  const stat = buildBody(
    { sortKey: 'stat.explicit.stat_1062208444', sortDirection: 'desc' },
    { filters: [] }
  );
  assert.deepEqual(stat.sort, { 'stat.explicit.stat_1062208444': 'desc' });
});
