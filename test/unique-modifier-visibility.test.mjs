import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { gggListingDetailHtml, render as renderPrice } from '../src/renderer/js/views/price.js';

const require = createRequire(import.meta.url);
const { priceCheck } = require('../src/main/trade/client.js');
const { buildItemIntelligence } = require('../src/main/trade/intelligence.js');
const { buildQuery } = require('../src/main/trade/query.js');
const { mapSearchMods } = require('../src/main/trade/search-mods.js');

const CACHE = path.join(process.cwd(), '.smoke', 'cache');
const preview = (itemText, extra = {}) => priceCheck({
  itemText,
  league: 'Conquerors of Wraeclast',
  game: 'poe2',
  previewOnly: true,
  cacheDir: CACHE,
  ...extra
});
const render = (result) => renderPrice({
  state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
  compact: false,
  openListings: new Set(),
  tradeStatus: 'idle',
  trade: { ...result, intelligence: buildItemIntelligence(result.item, { game: 'poe2' }) }
});
const sentIds = (result) => buildQuery(
  result.item,
  result.filters.filter((filter) => filter.enabled).map((filter) => ({
    id: filter.id, key: filter.key, min: filter.min, max: filter.max
  })),
  { game: 'poe2', category: result.category, exactBase: result.exactBase }
).query.stats.flatMap((group) => group.filters || []).map((filter) => filter.id);

const HORRORS_FLIGHT = `Item Class: Gloves
Rarity: Unique
Horror's Flight
Engraved Bracers
--------
Evasion Rating: 438 (augmented)
--------
Requires: Level 65 (unmet), 76 (unmet) Dex
--------
Item Level: 84
--------
Grants Skill: Level 19 Crushing Fear
--------
{ Unique Modifier — Evasion }
215(200-300)% increased Evasion Rating
{ Unique Modifier — Attack, Speed }
13(7-17)% increased Attack Speed
{ Unique Modifier — Attribute }
+23(13-23) to Dexterity
{ Unique Modifier — Damage, Chaos, Attack }
Adds 20(19-23) to 37(31-37) Chaos Damage to Attacks
{ Unique Modifier }
Gain 1 Fear Incarnate when you Cull a target — Unscalable Value
{ Unique Modifier }
Raven-Touched — Unscalable Value
--------
If fear doesn't kill you, I will.
--------
Note: ~b/o 19 divine`;

const GRIP_OF_KULEMAK = `Item Class: Rings
Rarity: Unique
Grip of Kulemak
Abyssal Signet
--------
Item Level: 79
--------
{ Implicit Modifier }
Inflict Abyssal Wasting on Hit
--------
{ Unique Modifier — Aura }
21(30-20)% reduced Presence Area of Effect
{ Unique Modifier }
23(30-20)% reduced Light Radius
--------
Drink deeply of the Well.
Let the Abyss coil within.`;

const THE_UNBORN_LICH = `Item Class: Staves
Rarity: Unique
The Unborn Lich
Ravenous Staff
--------
Requires: Level 65 (unmet), 114 (unmet) Int
--------
Item Level: 81
--------
Grants Skill: Level 18 Feast of Flesh
--------
{ Unique Modifier }
70(60-80)% increased Desecrated Modifier magnitudes — Unscalable Value
{ Prefix Modifier "" }
Desecrated Prefix
{ Prefix Modifier "" }
Desecrated Prefix
{ Suffix Modifier "of the Veil" }
Desecrated Suffix
{ Suffix Modifier "of the Veil" }
Desecrated Suffix
--------
In ghastly pits beneath the world,
Kulemak grows countless new bodies,
each more powerful than the last.
Not all of his abominations survive.`;

test("Horror's Flight starts every modifier ticked, including numberless Raven-Touched and Fear Incarnate", async () => {
  const result = await preview(HORRORS_FLIGHT);
  assert.equal(result.ok, true);
  assert.ok(result.filters.length >= 8);
  assert.ok(result.filters.every((filter) => filter.enabled), 'no unique modifier is pre-filtered by a value heuristic');
  for (const text of ['Gain 1 Fear Incarnate when you Cull a target', 'Raven-Touched']) {
    const filter = result.filters.find((entry) => entry.text === text);
    assert.ok(filter, `${text} is a searchable row`);
    assert.equal(filter.enabled, true, `${text} is checked by default`);
    assert.equal(filter.presence, true, `${text} is a presence filter`);
    assert.equal(filter.min, null);
  }
  const sent = sentIds(result);
  assert.ok(sent.includes('explicit.stat_3198163869'), 'Raven-Touched is sent by default');
  assert.ok(sent.includes('explicit.stat_3775736880'), 'Fear Incarnate is sent by default');
  const html = render(result);
  assert.match(html, /data-filter="explicit\.stat_3198163869(?:#\d+)?"/);
  assert.match(html, /Raven-Touched/);
  assert.match(html, /Gain 1 Fear Incarnate when you Cull a target/);

  const withoutRaven = await preview(HORRORS_FLIGHT, {
    enabledIds: result.filters.filter((filter) => filter.id !== 'explicit.stat_3198163869').map((filter) => filter.key)
  });
  assert.equal(withoutRaven.filters.find((filter) => filter.id === 'explicit.stat_3198163869').enabled, false);
  assert.equal(sentIds(withoutRaven).includes('explicit.stat_3198163869'), false, 'a user can still untick one row');
});

test('Grip of Kulemak ticks its implicit too and no longer shows misleading unknown-pool warnings', async () => {
  const result = await preview(GRIP_OF_KULEMAK);
  assert.equal(result.ok, true);
  assert.ok(result.filters.every((filter) => filter.enabled));
  const implicit = result.filters.find((filter) => filter.id === 'implicit.stat_2646093132');
  assert.equal(implicit.text, 'Inflict Abyssal Wasting on Hit');
  assert.equal(implicit.enabled, true);
  assert.equal(implicit.presence, true);
  assert.ok(sentIds(result).includes('implicit.stat_2646093132'));
  const facts = buildItemIntelligence(result.item, { game: 'poe2' });
  const html = render(result);
  assert.equal(facts.uniquePool.unknownCount, 2, 'the stored reference still has not learned these two rolls');
  assert.doesNotMatch(html, /not in known unique pool/);
  assert.doesNotMatch(html, /unique pool incomplete/);
  assert.match(html, /Inflict Abyssal Wasting on Hit/);
  assert.match(html, /21\(30-20\)% reduced Presence Area of Effect/);
  assert.match(html, /23\(30-20\)% reduced Light Radius/);

  const withoutImplicit = await preview(GRIP_OF_KULEMAK, {
    enabledIds: result.filters.filter((filter) => filter.id !== implicit.id).map((filter) => filter.key)
  });
  assert.equal(withoutImplicit.filters.find((filter) => filter.id === implicit.id).enabled, false);
  assert.equal(sentIds(withoutImplicit).includes(implicit.id), false);
});

test('The Unborn Lich surfaces unrevealed Abyss prefix/suffix counts as editable checked filters', async () => {
  const result = await preview(THE_UNBORN_LICH);
  assert.equal(result.ok, true);
  assert.deepEqual(result.unmatched, []);
  const byId = Object.fromEntries(result.filters.map((filter) => [filter.id, filter]));
  assert.equal(byId['skill.feast_of_flesh']?.enabled, true);
  assert.equal(byId['skill.feast_of_flesh']?.min, 18);
  assert.equal(byId['explicit.stat_586037801']?.enabled, true);
  assert.equal(byId['explicit.stat_586037801']?.presence, false, 'a numeric Unscalable Value roll is not presence-only');
  assert.equal(byId['explicit.stat_586037801']?.uniqueExact, true);
  assert.equal(byId['explicit.stat_586037801']?.min, 70);
  assert.deepEqual(byId['explicit.stat_586037801']?.bounds, { roll: 70, min: 60, max: 80 });
  const prefixId = 'pseudo.pseudo_number_of_unrevealed_prefix_mods';
  const suffixId = 'pseudo.pseudo_number_of_unrevealed_suffix_mods';
  assert.equal(byId[prefixId]?.display, '2 Unrevealed Prefix Modifiers');
  assert.equal(byId[suffixId]?.display, '2 Unrevealed Suffix Modifiers');
  assert.equal(byId[prefixId]?.enabled, true);
  assert.equal(byId[suffixId]?.enabled, true);
  assert.equal(byId[prefixId]?.min, 2);
  assert.equal(byId[suffixId]?.min, 2);
  assert.equal(byId[prefixId]?.max, 2);
  assert.equal(byId[suffixId]?.max, 2);
  const previewBody = result.queryBody?.query?.stats?.[0]?.filters || [];
  assert.deepEqual(previewBody.find((filter) => filter.id === prefixId)?.value, { min: 2, max: 2 });
  assert.deepEqual(previewBody.find((filter) => filter.id === suffixId)?.value, { min: 2, max: 2 });
  assert.equal(result.queryBody?.query?.filters?.misc_filters?.filters?.veiled?.option, 'true');
  assert.ok(result.filters.every((filter) => filter.enabled));

  const query = buildQuery(
    result.item,
    result.filters.filter((filter) => filter.enabled).map((filter) => ({
      id: filter.id, key: filter.key, min: filter.min, max: filter.max
    })),
    { game: 'poe2', category: result.category, exactBase: result.exactBase }
  ).query;
  assert.deepEqual(query.filters.misc_filters.filters.veiled, { option: 'true' }, 'the trade site Unrevealed property accompanies the exact count rows');
  const counts = Object.fromEntries(query.stats[0].filters.map((filter) => [filter.id, filter.value]));
  assert.deepEqual(counts[prefixId], { min: 2, max: 2 });
  assert.deepEqual(counts[suffixId], { min: 2, max: 2 });
  assert.equal(counts['pseudo.pseudo_number_of_unrevealed_mods'], undefined);

  const withoutPrefix = await preview(THE_UNBORN_LICH, {
    enabledIds: result.filters.filter((filter) => filter.id !== prefixId).map((filter) => filter.key)
  });
  assert.equal(withoutPrefix.filters.find((filter) => filter.id === prefixId).enabled, false);
  const fewer = sentIds(withoutPrefix);
  assert.equal(fewer.includes(prefixId), false, 'unticking the unrevealed-prefix row removes that constraint');
  assert.ok(fewer.includes(suffixId), 'the remaining unrevealed-suffix row still applies');
  assert.deepEqual(
    buildQuery(withoutPrefix.item, withoutPrefix.filters.filter((filter) => filter.enabled).map((filter) => ({ id: filter.id, min: filter.min, max: filter.max })), {
      game: 'poe2', category: withoutPrefix.category, exactBase: withoutPrefix.exactBase
    }).query.filters.misc_filters.filters.veiled,
    { option: 'true' },
    'the Unrevealed property remains while the other visible count row is still checked'
  );
  const withoutBoth = await preview(THE_UNBORN_LICH, {
    enabledIds: result.filters.filter((filter) => filter.id !== prefixId && filter.id !== suffixId).map((filter) => filter.key)
  });
  const withoutBothQuery = buildQuery(
    withoutBoth.item,
    withoutBoth.filters.filter((filter) => filter.enabled).map((filter) => ({ id: filter.id, min: filter.min, max: filter.max })),
    { game: 'poe2', category: withoutBoth.category, exactBase: withoutBoth.exactBase }
  ).query;
  assert.equal(withoutBothQuery.stats[0].filters.some((filter) => filter.id.includes('unrevealed')), false);
  assert.deepEqual(
    withoutBothQuery.filters.misc_filters.filters.veiled,
    { option: 'true' },
    'Unrevealed is part of the item identity and remains even when both count rows are unticked'
  );

  const edited = await preview(THE_UNBORN_LICH, { mins: { [prefixId]: 1 } });
  assert.equal(edited.filters.find((filter) => filter.id === prefixId).min, 1, 'the count is editable');

  const html = render(result);
  assert.match(html, /Grants Skill: Level 18 Feast of Flesh/);
  assert.match(html, /2 Unrevealed Prefix Modifiers/);
  assert.match(html, /2 Unrevealed Suffix Modifiers/);
  assert.doesNotMatch(html, /not in known unique pool/);
  assert.doesNotMatch(html, /unique pool incomplete/);
  assert.equal(buildItemIntelligence(result.item, { game: 'poe2' }).uniquePool.unknownCount, 1, 'skill and placeholder lines are not counted as unknown unique rolls');
});

test("fetched listing previews show GGG's unrevealed modifier rows instead of dropping veiledMods", () => {
  const rawItem = {
    name: 'The Unborn Lich',
    typeLine: 'Ravenous Staff',
    rarity: 'Unique',
    explicitMods: [{
      description: '73% increased [Abyssalify|Desecrated Modifier] magnitudes',
      domain: 'explicit',
      hash: 'stat.explicit.stat_586037801',
      mods: [{ magnitudes: [{ min: '60', max: '80' }] }]
    }],
    veiledMods: [
      { description: 'Prefix Modifier ""', image: 'Prefix02', flags: { veiled: true } },
      { description: 'Prefix Modifier ""', image: 'Prefix02', flags: { veiled: true } },
      { description: 'Suffix Modifier "of the Veil"', image: 'Suffix06', flags: { veiled: true } },
      { description: 'Suffix Modifier "of the Veil"', image: 'Suffix06', flags: { veiled: true } }
    ]
  };
  const mods = mapSearchMods(rawItem);
  const unrevealed = mods.filter((mod) => mod.type === 'veiled');
  assert.deepEqual(unrevealed.map((mod) => mod.text), [
    'Unrevealed Prefix Modifier',
    'Unrevealed Prefix Modifier',
    'Unrevealed Suffix Modifier: of the Veil',
    'Unrevealed Suffix Modifier: of the Veil'
  ]);
  assert.ok(unrevealed.every((mod) => mod.label === 'veiled' && mod.flags.veiled === true));
  const html = gggListingDetailHtml({
    name: 'The Unborn Lich',
    typeLine: 'Ravenous Staff',
    rarity: 'unique',
    itemClass: 'Staves',
    ilvl: 83,
    price: { amount: 2, currency: 'exalted' },
    preview: {},
    stats: {},
    displayMods: mods
  });
  assert.equal((html.match(/ggg-mod-text/g) || []).length, 5, 'one visible magnitude and four unrevealed rows render');
  assert.match(html, /73% increased Desecrated Modifier magnitudes/);
  assert.equal((html.match(/Unrevealed Prefix Modifier/g) || []).length, 2);
  assert.equal((html.match(/Unrevealed Suffix Modifier: of the Veil/g) || []).length, 2);
  assert.match(html, /ggg-mod-desecrated/);
});
