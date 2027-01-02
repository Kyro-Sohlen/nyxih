import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  listingActionPayload,
  bindListingRows,
  priceCheckSelectionPayload,
  openCurrentPriceInTrade,
  openCurrentPriceInBrowser
} from '../src/renderer/js/views/price.js';

const require = createRequire(import.meta.url);
const { mapSearchMods } = require('../src/main/trade/search-mods.js');
const { listingSearchQuery, priceCheck } = require('../src/main/trade/client.js');

const CACHE = path.join(process.cwd(), '.smoke', 'cache');

// Trimmed from the real GGG fetch for the user's The Unborn Lich listing.
const RAW_ITEM = {
  name: 'The Unborn Lich',
  typeLine: 'Ravenous Staff',
  baseType: 'Ravenous Staff',
  rarity: 'Unique',
  grantedSkills: [{
    name: 'Grants Skill',
    values: [['Level 19 Feast of Flesh', 25]],
    domain: 'skill',
    hash: 'stat.skill.feast_of_flesh'
  }],
  explicitMods: [{
    description: '73% increased [Abyssalify|Desecrated Modifier] magnitudes',
    domain: 'explicit',
    hash: 'stat.explicit.stat_586037801',
    mods: [{ magnitudes: [{ min: '60', max: '80' }] }]
  }],
  veiledMods: [
    { description: 'Prefix Modifier ""', flags: { veiled: true } },
    { description: 'Prefix Modifier ""', flags: { veiled: true } },
    { description: 'Suffix Modifier "of the Veil"', flags: { veiled: true } },
    { description: 'Suffix Modifier "of the Veil"', flags: { veiled: true } }
  ]
};

const displayMods = mapSearchMods(RAW_ITEM);
const listing = {
  id: 'unborn-1',
  name: 'The Unborn Lich',
  typeLine: 'Ravenous Staff',
  baseType: 'Ravenous Staff',
  itemClass: '',
  rarity: 'unique',
  unidentified: false,
  corrupted: false,
  mods: [{
    type: 'explicit',
    label: 'explicit',
    text: '73% increased Desecrated Modifier magnitudes',
    value: 73,
    mine: 70,
    delta: 3
  }],
  displayMods
};

test('display rows retain exact skill and unrevealed sides for listing actions', () => {
  const grant = displayMods.find((mod) => mod.type === 'grant');
  assert.equal(grant.statId, 'skill.feast_of_flesh');
  assert.deepEqual(displayMods.filter((mod) => mod.type === 'veiled').map((mod) => mod.veiledSide), [
    'prefix', 'prefix', 'suffix', 'suffix'
  ]);
});

test('per-listing Open in Trade/browser payload sends every displayed modifier for this listing', async () => {
  const payload = listingActionPayload(listing, { item: { name: 'The Unborn Lich' } });
  assert.equal(payload.displayMods, displayMods, 'all rich preview rows travel to the main process');
  assert.equal(payload.corrupted, false);
  const prepared = await listingSearchQuery(payload, {
    league: 'Conquerors of Wraeclast', cacheDir: CACHE, game: 'poe2'
  });
  const query = prepared.query;
  assert.equal(query.name, 'The Unborn Lich');
  assert.equal(query.type, 'Ravenous Staff');
  const byId = Object.fromEntries(query.stats[0].filters.map((filter) => [filter.id, filter.value]));
  assert.deepEqual(byId['skill.feast_of_flesh'], { min: 19, max: 19 });
  assert.deepEqual(byId['explicit.stat_586037801'], { min: 73, max: 73 });
  assert.deepEqual(byId['pseudo.pseudo_number_of_unrevealed_prefix_mods'], { min: 2, max: 2 });
  assert.deepEqual(byId['pseudo.pseudo_number_of_unrevealed_suffix_mods'], { min: 2, max: 2 });
  assert.equal(query.stats[0].filters.length, 4, 'placeholder labels are never sent as unresolved explicit stats');
  assert.deepEqual(query.filters.misc_filters.filters.veiled, { option: 'true' });
  assert.deepEqual(query.filters.misc_filters.filters.corrupted, { option: 'false' });
});

test('both per-listing button handlers pass the same full payload to their main-process actions', async () => {
  const makeButton = (dataset, text) => {
    const label = { textContent: text };
    return {
      dataset,
      disabled: false,
      label,
      click: null,
      querySelector(selector) {
        return selector === 'span' ? label : null;
      },
      addEventListener(type, handler) {
        if (type === 'click') this.click = handler;
      }
    };
  };
  const appButton = makeButton({ listingOpenTrade: listing.id }, 'Open in Trade');
  const browserButton = makeButton({ listingTrade: listing.id }, 'Open in browser');
  const host = {
    querySelectorAll(selector) {
      if (selector === '[data-listing-open-trade]') return [appButton];
      if (selector === '[data-listing-trade]') return [browserButton];
      return [];
    }
  };
  const calls = {};
  const previousWindow = globalThis.window;
  globalThis.window = {
    nyxih: {
      openInTrade: async (payload) => {
        calls.openInTrade = payload;
        return { ok: true };
      },
      listingUrl: async (payload) => {
        calls.listingUrl = payload;
        return { ok: true, url: 'https://pathofexile2.com/trade/search/poe2/CONQ/listing' };
      },
      openExternal: async (url) => {
        calls.externalUrl = url;
      }
    }
  };
  try {
    bindListingRows(host, {
      trade: { item: { name: 'The Unborn Lich' }, listings: [listing] },
      league: 'Conquerors of Wraeclast',
      toast() {}
    });
    const event = { stopPropagation() {} };
    await appButton.click(event);
    assert.equal(calls.openInTrade.kind, 'listing');
    assert.equal(calls.openInTrade.listing.displayMods.length, 6);
    assert.equal(calls.openInTrade.listing.corrupted, false);
    await browserButton.click(event);
    assert.equal(calls.listingUrl.listing.displayMods, displayMods);
    assert.equal(calls.listingUrl.listing.corrupted, false);
    assert.equal(calls.externalUrl, 'https://pathofexile2.com/trade/search/poe2/CONQ/listing');
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test('footer Open in Trade/browser actions rebuild the visible selection instead of reusing an old query', async () => {
  const ctx = {
    trade: { ok: true, item: { name: 'The Unborn Lich', baseType: 'Ravenous Staff' }, queryBody: { query: { stale: true } }, url: 'https://stale.invalid' },
    tradeStatus: 'idle',
    enabledIds: [
      'skill.feast_of_flesh#0',
      'explicit.stat_586037801#1',
      'pseudo.pseudo_number_of_unrevealed_prefix_mods',
      'pseudo.pseudo_number_of_unrevealed_suffix_mods'
    ],
    widenLevel: 0,
    lastItemText: 'item text',
    league: 'Conquerors of Wraeclast',
    fromOcr: false,
    mins: {
      'pseudo.pseudo_number_of_unrevealed_prefix_mods': 2,
      'pseudo.pseudo_number_of_unrevealed_suffix_mods': 3
    },
    maxs: {},
    listingLimit: 20,
    exactBase: false,
    mode: 'stats',
    fracturedOnly: false,
    corruptedOnly: false,
    nonCorruptedOnly: false,
    socketEnabled: false,
    gemLevelEnabled: true,
    gemQualityEnabled: true,
    gemSocketsEnabled: true,
    rarities: undefined
  };
  const freshBody = {
    query: {
      name: 'The Unborn Lich',
      type: 'Ravenous Staff',
      stats: [{ type: 'and', filters: [
        { id: 'skill.feast_of_flesh', value: { min: 18 } },
        { id: 'explicit.stat_586037801', value: { min: 70 } },
        { id: 'pseudo.pseudo_number_of_unrevealed_prefix_mods', value: { min: 2, max: 2 } },
        { id: 'pseudo.pseudo_number_of_unrevealed_suffix_mods', value: { min: 3, max: 3 } }
      ] }],
      filters: { misc_filters: { filters: { veiled: { option: 'true' } } } }
    },
    sort: { price: 'asc' }
  };
  const fresh = {
    ok: true,
    previewOnly: true,
    item: { name: 'The Unborn Lich', baseType: 'Ravenous Staff' },
    league: 'Conquerors of Wraeclast',
    queryBody: freshBody,
    filters: [
      { id: 'skill.feast_of_flesh', display: 'Grants Skill: Level 18 Feast of Flesh' },
      { id: 'explicit.stat_586037801', display: '70(60-80)% increased Desecrated Modifier magnitudes' }
    ]
  };
  const calls = [];
  const api = {
    priceCheck: async (payload) => {
      calls.push(['priceCheck', payload]);
      return fresh;
    },
    openInTrade: async (payload) => {
      calls.push(['openInTrade', payload]);
      return { ok: true };
    },
    tradeSearchRunImported: async (payload) => {
      calls.push(['tradeSearchRunImported', payload]);
      return { ok: true, url: 'https://pathofexile2.com/trade/search/poe2/Conquerors%20of%20Wraeclast/fresh' };
    },
    openExternal: async (url) => {
      calls.push(['openExternal', url]);
    }
  };
  await openCurrentPriceInTrade(api, ctx);
  const request = calls[0][1];
  assert.equal(request.previewOnly, true);
  assert.equal(request.exactSelection, true);
  assert.deepEqual(request.mins, ctx.mins);
  assert.deepEqual(request.enabledIds, ctx.enabledIds);
  assert.deepEqual(calls[1][1].queryBody, freshBody, 'in-app Trade receives the freshly rebuilt query, not ctx.trade.queryBody');
  assert.equal(calls[1][1].kind, 'item');
  assert.equal(calls[1][1].statLabels['skill.feast_of_flesh'], 'Grants Skill: Level 18 Feast of Flesh');

  calls.length = 0;
  await openCurrentPriceInBrowser(api, ctx);
  assert.equal(calls[0][1].previewOnly, true);
  assert.deepEqual(calls[1][1].queryBody, freshBody);
  assert.equal(calls[2][0], 'openExternal');
  assert.equal(calls[2][1], 'https://pathofexile2.com/trade/search/poe2/Conquerors%20of%20Wraeclast/fresh');
});

test('footer handlers use the rebuilt selection and do not open the stale result URL directly', () => {
  const source = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  assert.match(source, /runFooterAction\(\(\) => openCurrentPriceInBrowser\(window\.nyxih, ctx\)\)/);
  assert.match(source, /runFooterAction\(\(\) => openCurrentPriceInTrade\(window\.nyxih, ctx\)\)/);
  assert.doesNotMatch(source, /openExternal\(ctx\.trade\.url\)/);
  assert.doesNotMatch(source, /queryBody:\s*ctx\.trade\.queryBody/);
  assert.match(source, /const actionBusy = checkInFlight \|\| ctx\.tradeStatus === 'loading' \|\| ctx\.footerActionBusy === true/);
});

function unrevealedItemText(rarity, prefixLine, suffixLine) {
  const nameLines = rarity === 'Rare'
    ? ['Doom Loop', 'Sapphire Ring']
    : rarity === 'Magic'
      ? ['Sapphire Ring of the Veil']
      : ['Sapphire Ring'];
  return [
    'Item Class: Rings',
    `Rarity: ${rarity}`,
    ...nameLines,
    '--------',
    'Item Level: 83',
    '--------',
    '{ Prefix Modifier "" }',
    prefixLine,
    '{ Suffix Modifier "of the Veil" }',
    suffixLine
  ].join('\n');
}

test('normal, magic and rare unrevealed items all tick exact count rows and send Unrevealed:Yes', async () => {
  const variants = [
    ['Normal', 'Desecrated Prefix', 'Desecrated Suffix'],
    ['Magic', 'Unrevealed Prefix', 'Unrevealed Suffix'],
    ['Rare', 'Veiled Prefix', 'Veiled Suffix']
  ];
  for (const [rarity, prefixLine, suffixLine] of variants) {
    const raw = unrevealedItemText(rarity, prefixLine, suffixLine);
    const result = await priceCheck({
      itemText: raw, league: 'Conquerors of Wraeclast', game: 'poe2', previewOnly: true, cacheDir: CACHE
    });
    assert.equal(result.ok, true, `${rarity}: preview succeeds`);
    assert.equal(result.item.isVeiled, true, `${rarity}: unrevealed marker is recognized`);
    assert.deepEqual(result.item.veiledMods, ['prefix', 'suffix']);
    const counts = result.filters.filter((filter) => filter.id.includes('pseudo_number_of_unrevealed_'));
    assert.deepEqual(counts.map((filter) => filter.id).sort(), [
      'pseudo.pseudo_number_of_unrevealed_prefix_mods',
      'pseudo.pseudo_number_of_unrevealed_suffix_mods'
    ]);
    assert.ok(counts.every((filter) => filter.enabled && filter.min === 1 && filter.max === 1));
    const sent = result.queryBody.query.stats[0].filters;
    assert.deepEqual(sent.map((filter) => filter.id).sort(), counts.map((filter) => filter.id).sort());
    assert.deepEqual(result.queryBody.query.filters.misc_filters.filters.veiled, { option: 'true' });

    const unticked = await priceCheck({
      itemText: raw, league: 'Conquerors of Wraeclast', game: 'poe2', previewOnly: true, cacheDir: CACHE,
      enabledIds: result.filters.filter((filter) => !filter.id.includes('pseudo_number_of_unrevealed_')).map((filter) => filter.key)
    });
    assert.equal(unticked.filters.some((filter) => filter.enabled && filter.id.includes('pseudo_number_of_unrevealed_')), false);
    assert.deepEqual(
      unticked.queryBody.query.filters.misc_filters.filters.veiled,
      { option: 'true' },
      `${rarity}: intrinsic Unrevealed property stays even when the editable count rows are unticked`
    );
  }
});

test('per-listing preview actions also send Unrevealed:Yes for every rarity, never only uniques', async () => {
  for (const rarity of ['normal', 'magic', 'rare', 'unique']) {
    const payload = listingActionPayload({ ...listing, rarity }, {});
    const prepared = await listingSearchQuery(payload, {
      league: 'Conquerors of Wraeclast', cacheDir: CACHE, game: 'poe2'
    });
    const query = prepared.query;
    assert.deepEqual(query.filters.misc_filters.filters.veiled, { option: 'true' }, `${rarity}: listing sends Unrevealed`);
    assert.deepEqual(query.stats[0].filters.find((filter) => filter.id.endsWith('unrevealed_prefix_mods'))?.value, { min: 2, max: 2 });
    assert.deepEqual(query.stats[0].filters.find((filter) => filter.id.endsWith('unrevealed_suffix_mods'))?.value, { min: 2, max: 2 });
    if (rarity !== 'unique') assert.equal(query.name, undefined, 'Non-unique listing does not search by rare/magic item name');
  }
});
