import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { priceCheck } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

const BREATH_OF_THE_MOUNTAINS = `Item Class: Charms
Rarity: Unique
Breath of the Mountains
Sapphire Charm
--------
Lasts 4 Seconds
Consumes 17 (augmented) of 40 Charges on use
Currently has 0 Charges
+25% to Cold Resistance
--------
Requires: Level 5
--------
Item Level: 69
--------
{ Implicit Modifier }
Used when you take Cold damage from a Hit
--------
{ Unique Modifier }
11(15-10)% reduced Charges per use
{ Unique Modifier — Charm }
Grants a Power Charge on use — Unscalable Value
--------
"To scrape the sky,
to touch the clouds themselves,
is to know true freedom."
- Mutewind saying
--------
Used automatically when condition is met. Can only hold charges while in belt. Refill at Wells or by killing monsters.
`;

test('Breath of the Mountains reduced Charges per use sends a negative max, not a positive min', async () => {
  const result = await priceCheck({
    itemText: BREATH_OF_THE_MOUNTAINS,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: path.join(process.env.APPDATA || '', 'Nyxih', 'cache')
  });
  assert.equal(result.ok, true);
  assert.equal(result.item.name, 'Breath of the Mountains');
  assert.equal(result.item.baseType, 'Sapphire Charm');
  const filter = result.filters.find((row) => row.id === 'explicit.stat_388617051');
  assert.ok(filter, 'the rolled reduced-charge modifier has a trade filter');
  assert.equal(filter.text, '#% increased Charges per use');
  assert.equal(filter.display, '11(15-10)% reduced Charges per use');
  assert.equal(filter.roll, 11);
  assert.equal(filter.signedRoll, -11);
  assert.deepEqual(filter.bounds, { roll: 11, min: 10, max: 15 });
  assert.equal(filter.negated, true);
  assert.equal(filter.uniqueExact, true);
  assert.equal(filter.enabled, true);
  assert.equal(filter.min, 11, 'the editable threshold is the printed reduction magnitude');
  assert.equal(filter.max, null);

  const body = buildQuery(
    result.item,
    result.filters.filter((row) => row.enabled).map((row) => ({
      id: row.id, key: row.key, min: row.min, max: row.max, negated: row.negated
    })),
    { game: 'poe2', category: result.category, exactBase: result.exactBase }
  );
  const stat = body.query.stats.flatMap((group) => group.filters || []).find(
    (entry) => entry.id === 'explicit.stat_388617051'
  );
  assert.deepEqual(stat?.value, { max: -11 }, 'GGG must receive the actual signed increased-charge value');
  assert.equal(body.query.name, 'Breath of the Mountains');
  assert.equal(body.query.type, 'Sapphire Charm');
  assert.equal(body.query.filters.misc_filters.filters.corrupted.option, 'false');
});
