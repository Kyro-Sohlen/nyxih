import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { classifyModHeader } = require('../src/main/trade/mod-headers.js');
const { priceCheck } = require('../src/main/trade/client.js');

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const cacheDir = process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined;

const TWISTED_AMULET = `Item Class: Amulets
Rarity: Normal
Twisted Amulet
--------
Item Level: 72
--------
{ Enhancement }
Allocates Delayed Danger
{ Enhancement }
Allocates Killer Instinct
--------
{ Implicit Modifier }
-1 Prefix Modifier allowed`;

test('PoE2 Enhancement headers map to the Enchant trade family', () => {
  assert.deepEqual(classifyModHeader('{ Enhancement }'), { type: 'enchant', label: 'enchant' });
  assert.deepEqual(classifyModHeader('{ Corruption Enhancement — Life }'), {
    type: 'enchant',
    label: 'corrupted'
  });
});

test('Twisted Amulet: both Enhancement allocations are filterable, ticked by default, and the base is pinned', async () => {
  const result = await priceCheck({
    itemText: TWISTED_AMULET,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir
  });
  assert.equal(result.ok, true);
  assert.equal(result.exactBase, true);
  assert.deepEqual(result.unmatched, []);
  assert.deepEqual(
    result.item.mods.map((mod) => [mod.text, mod.type]),
    [
      ['Allocates Delayed Danger', 'enchant'],
      ['Allocates Killer Instinct', 'enchant'],
      ['-1 Prefix Modifier allowed', 'implicit']
    ]
  );
  const allocations = result.filters.filter((filter) => /^Allocates /.test(filter.display || filter.text || ''));
  assert.equal(allocations.length, 2);
  assert.deepEqual(
    allocations.map((filter) => filter.id),
    ['enchant.stat_2954116742|45329', 'enchant.stat_2954116742|56453']
  );
  assert.ok(allocations.every((filter) => filter.enabled === true));
  assert.ok(allocations.every((filter) => filter.label === 'enchant'));
  assert.ok(allocations.every((filter) => filter.min === null && filter.max === null));
  const implicit = result.filters.find((filter) => filter.id === 'implicit.stat_3182714256');
  assert.ok(implicit);
  // The EE2 exact preset ticks the implicit as well as both Enhancement
  // allocations on this enchanted normal base.
  assert.equal(implicit.enabled, true);
  // "-1 Prefix Modifier allowed" must search at -1, not clamp to +1.
  assert.equal(implicit.min, -1);
});

test('PoE2 jewellery bases are pinned by their exact base (plural class names included)', async () => {
  const stellar = `Item Class: Amulets
Rarity: Normal
Stellar Amulet
--------
Item Level: 72
--------
{ Implicit Modifier }
+6 to all Attributes`;
  const result = await priceCheck({
    itemText: stellar,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir
  });
  assert.equal(result.ok, true);
  assert.equal(result.exactBase, true);
  assert.deepEqual(result.unmatched, []);
});

test('Twisted Amulet fixture: exact pair falls back to one allocation with a relaxed chip', () => {
  const fixture = JSON.parse(read('test/fixtures/price-result-twisted-amulet.json'));
  assert.equal(fixture.ok, true);
  assert.equal(fixture.exactBase, true);
  assert.deepEqual(fixture.unmatched, []);
  assert.equal(fixture.enchantRelaxed, true);
  assert.equal(fixture.total, 21);
  assert.equal(fixture.listings.length, 10);
  assert.deepEqual(
    fixture.relaxedFilters.map((entry) => entry.text),
    ['Allocates Killer Instinct']
  );
  assert.equal(fixture.queryBody.query.type, 'Twisted Amulet');
  assert.deepEqual(
    fixture.queryBody.query.stats[0].filters.map((filter) => filter.value.option),
    [45329]
  );
  const allocations = fixture.filters.filter((filter) => /^Allocates /.test(filter.display || ''));
  assert.equal(allocations.length, 2);
  assert.ok(allocations.every((filter) => filter.enabled === true));
  assert.deepEqual(
    allocations.map((filter) => filter.applied),
    [true, false]
  );
  assert.equal(fixture.filters.find((filter) => filter.label === 'implicit')?.min, -1);

  // UI/contract checks for the new chip + smoke flag.
  assert.match(read('src/renderer/js/views/price.js'), /allocation relaxed/);
  assert.match(read('src/main/main.js'), /priceEnhancementOk/);
});
