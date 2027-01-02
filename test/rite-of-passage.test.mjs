import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { priceCheck, augmentUniqueBounds } = require('../src/main/trade/client.js');
const { parseItem } = require('../src/main/trade/item-parser.js');
const { buildItemIntelligence } = require('../src/main/trade/intelligence.js');
const { render: renderPrice } = await import('../src/renderer/js/views/price.js');

const RITE_OF_PASSAGE = `Item Class: Charms
Rarity: Unique
Rite of Passage
Golden Charm
--------
Lasts 1 Second
Consumes 80 of 80 Charges on use
Currently has 0 Charges
15% increased Rarity of Items found
--------
Requires: Level 50
--------
Item Level: 81
--------
{ Implicit Modifier }
Used when you kill a Rare or Unique enemy
--------
{ Unique Modifier — Charm }
Possessed by Spirit Of The Serpent for 12(10-20) seconds on use
--------
To become a warrior and a hunter, each young
Azmeri must prove themselves before the Spirit.
--------
Used automatically when condition is met. Can only hold charges while in belt. Refill at Wells or by killing monsters.`;

test('Rite of Passage shows its actual fixed implicit and selected Serpent roll both ticked exact with no pool warnings', async () => {
  const parsed = parseItem(RITE_OF_PASSAGE, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  const facts = buildItemIntelligence(parsed.item, { game: 'poe2' });
  assert.equal(facts.uniquePool.unknownCount, 0, 'the guaranteed base implicit is not an unknown unique modifier');
  assert.deepEqual(facts.uniquePool.unknown, []);
  assert.equal(facts.uniquePool.complete, true, 'the current selected outcome is fully mapped');
  assert.equal(facts.uniquePool.unmappedCount, 1, 'the unused random-Spirit alternative remains a raw pool fact only');

  const result = await priceCheck({
    itemText: RITE_OF_PASSAGE,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: path.join(process.cwd(), '.smoke', 'cache')
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.unmatched, []);
  const resultIntelligence = buildItemIntelligence(result.item, { game: 'poe2' });
  assert.equal(resultIntelligence.uniquePool.unknownCount, 0);
  assert.equal(resultIntelligence.uniquePool.complete, true);
  assert.deepEqual(
    result.filters.map((filter) => ({ id: filter.id, enabled: filter.enabled, implicit: filter.implicit })),
    [
      { id: 'implicit.stat_4010341289', enabled: true, implicit: true },
      { id: 'explicit.stat_3181677174', enabled: true, implicit: false }
    ],
    'exactly the two actual item modifiers are listed; the other Spirit outcomes are not'
  );
  const fixed = result.filters[0];
  assert.equal(fixed.text, 'Used when you kill a Rare or Unique enemy');
  assert.equal(fixed.alwaysFixed, true, 'the guarantee is searchable and now ticked with every unique modifier');
  assert.equal(fixed.enabled, true);
  assert.equal(fixed.presence, true);
  const rolled = result.filters[1];
  assert.match(rolled.text, /^Possessed by Spirit Of The Serpent for # seconds on use$/);
  assert.equal(rolled.display, 'Possessed by Spirit Of The Serpent for 12(10-20) seconds on use');
  assert.equal(rolled.roll, 12);
  assert.equal(rolled.min, 12, 'unique numeric rolls remain exact');
  assert.equal(rolled.choice, true);
  assert.equal(rolled.variable, true);
  assert.equal(rolled.uniqueExact, true);

  // The fetched listing bands must not undo the exact unique default. This was
  // the production path that showed 11 instead of 12 after the search completed.
  const fetchedFilters = result.filters.map((filter) => ({ ...filter }));
  augmentUniqueBounds(
    fetchedFilters,
    [{
      item: {
        explicitMods: [{
          hash: 'stat.explicit.stat_3181677174',
          mods: [{ magnitudes: [{ min: 10, max: 20 }] }]
        }]
      }
    }],
    {},
    {}
  );
  const afterFetch = fetchedFilters[1];
  assert.equal(afterFetch.min, 12, 'the final search keeps the exact printed unique value');
  assert.equal(afterFetch.max, null, 'no automatic maximum is invented after listing fetch');
  assert.deepEqual(afterFetch.bounds, { roll: 12, min: 10, max: 20 });

  const html = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    trade: { ...result, intelligence: resultIntelligence }
  });
  assert.doesNotMatch(html, /not in known unique pool/);
  assert.doesNotMatch(html, /unique pool incomplete/);
  assert.doesNotMatch(html, /modifiers? not searched/);
  assert.doesNotMatch(html, /Roll comparison|unique-roll-comparison|printed rolls higher/);
  assert.match(html, /Used when you kill a Rare or Unique enemy/);
  assert.match(html, /Possessed by Spirit Of The Serpent for 12\(10-20\) seconds on use/);
});
