import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseItem } = require('../src/main/trade/item-parser.js');
const { priceCheck } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

const UNDYING = `Item Class: Jewels
Rarity: Unique
Undying Hate
Timeless Jewel
--------
Limited to: 1 Historic
Radius: Very Large
--------
Item Level: 83
--------
Glorifying the defilement of 9765 souls in tribute to Amanamu
Passives in radius are Conquered by the Abyssals
Desecration makes this item unstable
Historic
--------
They believed themselves driven by necessity,
but that desperation made them monstrous.
--------
Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.
Can be Desecrated 4 Times.
Item becomes Unstable when Desecrated
--------
Note: ~b/o 80 divine`;

test('numberless unique info lines are preserved and the generic multi-line matcher resolves the Timeless Jewel combined stat', async () => {
  const parsed = parseItem(UNDYING, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  const texts = parsed.item.mods.map((mod) => mod.text);
  for (const expected of [
    // The parser keeps the printed lines separate; joining against the official
    // stat index happens in the resolver, not in an item-specific parser rule.
    'Glorifying the defilement of 9765 souls in tribute to Amanamu',
    'Passives in radius are Conquered by the Abyssals',
    'Desecration makes this item unstable',
    'Historic',
    'Can be Desecrated 4 Times.',
    'Item becomes Unstable when Desecrated'
  ]) assert.ok(texts.includes(expected), `preserved: ${expected}`);
  const preview = await priceCheck({ itemText: UNDYING, league: 'Conquerors of Wraeclast', game: 'poe2', cacheDir: path.join(process.cwd(), '.smoke', 'cache'), previewOnly: true });
  assert.deepEqual(
    preview.filters.map((filter) => filter.id),
    ['explicit.stat_3418580811|24', 'explicit.stat_3787436548'],
    'the three printed conquest lines become one optionized stat; the fixed Historic row stays visible'
  );
  assert.equal(preview.filters.find((filter) => filter.id === 'explicit.stat_3787436548').enabled, false);
  const combined = preview.filters.find((filter) => filter.id === 'explicit.stat_3418580811|24');
  assert.match(combined.text, /Amanamu/, 'the official index text for the selected tribute is kept');
  assert.equal(combined.roll, 9765);
  assert.deepEqual(preview.unmatched, [
    'Can be Desecrated 4 Times.',
    'Item becomes Unstable when Desecrated'
  ]);
  const body = buildQuery(preview.item, preview.filters, { game: 'poe2', category: preview.category, exactBase: preview.exactBase });
  const sent = body.query.stats.flatMap((group) => group.filters || []);
  const timeless = sent.find((entry) => entry.id === 'explicit.stat_3418580811|24');
  assert.ok(timeless?.value && Number.isFinite(timeless.value.min), 'optionized combined stat preserves numeric min in GGG query');
});

test('any numberless line inside a modifier block is retained for matching/unmatched reporting', () => {
  const raw = UNDYING.replace('Historic\n--------', 'Historic\nSome future unique conditional effect\n--------');
  const parsed = parseItem(raw, { game: 'poe2' });
  assert.ok(parsed.item.mods.some((mod) => mod.text === 'Some future unique conditional effect'));
});

test('a rare jewel with unusual parsed stats resolves them and ticks its valuable cold modifiers by default', async () => {
  const raw = `Item Class: Jewels
Rarity: Rare
Ghoul Heart
Time-Lost Sapphire
--------
Radius: Small
--------
Item Level: 80
--------
Small Passive Skills in Radius also grant 2% increased Cold Damage
Small Passive Skills in Radius also grant Damage Penetrates 2% Cold Resistance
21% increased Effect of Small Passive Skills in Radius
Notable Passive Skills in Radius also grant 4% increased Skill Effect Duration
--------
Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.`;
  const preview = await priceCheck({
    itemText: raw, league: 'Conquerors of Wraeclast', game: 'poe2',
    cacheDir: path.join(process.cwd(), '.smoke', 'cache'), previewOnly: true
  });
  assert.equal(preview.ok, true);
  assert.ok(preview.filters.length >= 4);
  assert.equal(preview.item.mods[0].type, 'explicit', 'unannotated PoE2 line is not misclassified as implicit');
  assert.deepEqual(preview.unmatched, []);
  for (const filter of preview.filters.filter((entry) => /increased Cold Damage|Damage Penetrates/.test(entry.text || ''))) {
    assert.equal(filter.enabled, true, `${filter.text} is a valuable cold roll`);
  }
  for (const filter of preview.filters.filter((entry) => /increased Effect of Small Passive|Skill Effect Duration/.test(entry.text || ''))) {
    assert.equal(filter.enabled, false, `${filter.text} is not one of the valuable default families`);
  }
  const selected = await priceCheck({
    itemText: raw, league: 'Conquerors of Wraeclast', game: 'poe2',
    cacheDir: path.join(process.cwd(), '.smoke', 'cache'), previewOnly: true,
    enabledIds: preview.filters.map((filter) => filter.key)
  });
  assert.ok(selected.filters.every((filter) => filter.enabled), 'the user can tick every resolved jewel stat');
});

test('Heroic Tragedy Kalguur/Olroth combined stat resolves to optionized ID with deed minimum', async () => {
  const raw = `Item Class: Jewels
Rarity: Unique
Heroic Tragedy
Timeless Jewel
--------
Limited to: 1 Historic
Radius: Very Large
--------
Item Level: 81
--------
Remembrancing 6179 songworthy deeds by the line of Olroth
Passives in radius are Conquered by the Kalguur
Historic
--------
Corrupted`;
  const preview = await priceCheck({ itemText: raw, league: 'Conquerors of Wraeclast', game: 'poe2', cacheDir: path.join(process.cwd(), '.smoke', 'cache'), previewOnly: true });
  assert.deepEqual(preview.filters.map((filter) => filter.id), ['explicit.stat_3418580811|23', 'explicit.stat_3787436548']);
  assert.equal(preview.filters.find((filter) => filter.id === 'explicit.stat_3787436548').enabled, false);
  assert.deepEqual(preview.unmatched, []);
  const body = buildQuery(preview.item, preview.filters, { game: 'poe2', category: preview.category, exactBase: preview.exactBase });
  const sent = body.query.stats.flatMap((group) => group.filters || []);
  assert.deepEqual(sent.find((entry) => entry.id === 'explicit.stat_3418580811|23').value, { min: 6179 });
});

test('Pale Sovereign affinity variants all resolve as optionized explicit stats', async () => {
  const variants = [
    ['Grants Lesser Defiance Affinity', 'Grants Moderate Resilience Affinity', 'Grants Greater Leadership Affinity'],
    ['Grants Lesser Assault Affinity', 'Grants Moderate Conduction Affinity', 'Grants Greater Defiance Affinity'],
    ['Grants Lesser Bewitchment Affinity', 'Grants Moderate Scorching Affinity'],
    ['Grants Lesser Aegis Affinity', 'Grants Moderate Ruination Affinity', 'Grants Greater Aegis Affinity']
  ];
  for (const lines of variants) {
    const raw = `Item Class: Jewels
Rarity: Unique
Pale Sovereign's Demand
Diamond
--------
Limited to: 1
--------
Item Level: 82
--------
${lines.join('\n')}`;
    const preview = await priceCheck({ itemText: raw, league: 'Conquerors of Wraeclast', game: 'poe2', cacheDir: path.join(process.cwd(), '.smoke', 'cache'), previewOnly: true });
    assert.deepEqual(preview.unmatched, [], `unmatched empty for ${lines[0]}`);
    assert.equal(preview.filters.length, lines.length);
    assert.ok(preview.filters.every((filter) => filter.id.startsWith('explicit.stat_') && filter.id.includes('|')));
    assert.ok(preview.filters.every((filter) => filter.enabled));
  }
});
