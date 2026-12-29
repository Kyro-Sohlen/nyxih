import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { render as renderPrice } from '../src/renderer/js/views/price.js';

const require = createRequire(import.meta.url);
const { priceCheck } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

const STOIC = `Item Class: Sceptres
Rarity: Rare
Vengeance Cry
Stoic Sceptre
--------
Spirit: 153 (augmented)
--------
Requires: Level 54, 12 Int
--------
Item Level: 82
--------
Grants Skill: Level 19 Discipline
--------
{ Prefix Modifier "Arcing" (Tier: 4) — Damage, Elemental, Lightning, Attack }
Allies in your Presence deal 2(1-2) to 38(33-40) added Attack Lightning Damage
{ Prefix Modifier "Duke's" (Tier: 3) }
53(51-55)% increased Spirit
{ Suffix Modifier "of Progression" (Tier: 2) — Elemental, Fire, Cold, Lightning, Resistance }
Allies in your Presence have +15(15-16)% to all Elemental Resistances
{ Suffix Modifier "of Euphoria" (Tier: 2) — Mana }
58(50-59)% increased Mana Regeneration Rate
`;

const preview = (extra = {}) => priceCheck({
  itemText: STOIC,
  league: 'Conquerors of Wraeclast',
  game: 'poe2',
  previewOnly: true,
  cacheDir: path.join(process.env.APPDATA || '', 'Nyxih', 'cache'),
  ...extra
});

const render = (result, extra = {}) => renderPrice({
  state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
  compact: false,
  openListings: new Set(),
  tradeStatus: 'idle',
  trade: result,
  ...extra
});

test('Stoic Sceptre shows every real affix and its actual roll values; granted skill lives only in the header and no rune name leaks onto a suffix', async () => {
  const result = await preview();
  assert.equal(result.ok, true);
  const byId = Object.fromEntries(result.filters.map((filter) => [filter.id, filter]));
  assert.ok(byId['armour.spirit'], 'the printed Spirit total remains a property filter');
  const rolls = [
    ['explicit.stat_2854751904', 'Allies in your Presence deal 2(1-2) to 38(33-40) added Attack Lightning Damage', 20],
    ['explicit.stat_3984865854', '53(51-55)% increased Spirit', 53],
    ['explicit.stat_3850614073', 'Allies in your Presence have +15(15-16)% to all Elemental Resistances', 15],
    ['explicit.stat_789117908', '58(50-59)% increased Mana Regeneration Rate', 58]
  ];
  for (const [id, display, roll] of rolls) {
    assert.ok(byId[id], `visible ${id}`);
    assert.equal(byId[id].display, display);
    assert.equal(byId[id].roll, roll);
  }
  assert.equal(byId['explicit.stat_3850614073'].runeName, null, 'an Ox Idol rune twin must not label this explicit suffix');
  assert.equal(byId['explicit.stat_3850614073'].label, 'suffix');
  assert.equal(byId['explicit.stat_3984865854'].enabled, true, 'ordinary valuable-roll default still ticks this visible Spirit roll');
  assert.ok(byId['skill.discipline'], 'backend grant filter remains available to the default query');
  assert.equal(byId['skill.discipline'].enabled, true);

  const html = render(result);
  for (const [id] of rolls) assert.match(html, new RegExp(`data-filter="${byId[id].key.replace('.', '\\.')}"`));
  assert.equal((html.match(/data-filter="skill\.discipline"/g) || []).length, 0, 'granted skill is not repeated as a stat row');
  assert.match(html, /class="granted-skill"[^>]*>\s*<span class="granted-skill-label">Grants Skill:<\/span>\s*<strong>Level 19 Discipline<\/strong>/);
  assert.ok(html.indexOf('class="granted-skill"') < html.indexOf('class="stat-row'), 'granted skill stays above the stat rows');
  assert.doesNotMatch(html, /Ox Idol/, 'the unrelated rune name is not displayed on an explicit suffix');
  const positions = rolls.map(([id]) => html.indexOf(`data-filter="${byId[id].key}"`));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions, 'prefixes then suffixes stay in printed item order');
});

test('a checked socket count of 2 reaches equipment_filters even when the clipboard omitted its Sockets line', async () => {
  const result = await preview({ socketEnabled: true, mins: { 'socket.count': 2 } });
  assert.equal(result.ok, true);
  assert.deepEqual(result.item.sockets, [], 'the fixture really has no parsed socket line');
  const socket = result.filters.find((filter) => filter.id === 'socket.count');
  assert.ok(socket, 'manual socket count still produces the header-owned property row');
  assert.equal(socket.enabled, true);
  assert.equal(socket.min, 2);
  assert.equal(socket.roll, 2);
  assert.equal(result.filters.find((filter) => filter.id === 'explicit.stat_3984865854').enabled, true);

  const body = buildQuery(
    result.item,
    result.filters.filter((filter) => filter.enabled).map((filter) => ({
      id: filter.id, key: filter.key, min: filter.min, max: filter.max
    })),
    { category: result.category, exactBase: result.exactBase, game: 'poe2' }
  );
  assert.deepEqual(body.query.filters.equipment_filters.filters.rune_sockets, { min: 2 });
  assert.equal(body.query.filters.equipment_filters.filters.spirit.min, 145, 'rare Spirit default is 5% below the printed total, rounded down');
  const html = render(result, {
    socketEnabled: true,
    mins: { 'socket.count': 2 },
    enabledIds: result.filters.filter((filter) => filter.enabled).map((filter) => filter.key || filter.id)
  });
  assert.equal((html.match(/data-action="socket-filter"/g) || []).length, 1);
  assert.match(html, /data-action="socket-filter" aria-pressed="true"/);
  assert.match(html, /value="2" data-min="socket\.count"/);
});
