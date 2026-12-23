import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/poe2/unique-mod-pools');
const pools = fs.readdirSync(dir)
  .filter((file) => file.endsWith('.json'))
  .map((file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')));

test('unique knowledge pool corpus is structurally valid and coverage counts are explicit', () => {
  assert.equal(pools.length, 14);
  assert.equal(new Set(pools.map((pool) => pool.unique)).size, 14);
  let total = 0;
  let mapped = 0;
  const unmapped = [];
  const empty = [];
  for (const pool of pools) {
    assert.equal(pool.modifierCount, pool.modifiers.length, `${pool.unique}: declared count equals parsed rows`);
    for (const modifier of pool.modifiers) {
      total += 1;
      assert.ok(Array.isArray(modifier.parts), `${pool.unique}: parts array present`);
      if (modifier.tradeStats?.length) {
        mapped += 1;
        assert.ok(modifier.tradeStats.every((entry) => typeof entry.id === 'string' && typeof entry.type === 'string'));
      } else if (!modifier.text) {
        empty.push(pool.unique);
      } else {
        unmapped.push(`${pool.unique}: ${modifier.text}`);
      }
    }
  }
  assert.equal(total, 381);
  assert.equal(mapped, 366);
  assert.equal(unmapped.length, 14);
  assert.deepEqual(empty, ['Undying Hate']);
  for (const pool of pools) {
    const complete = pool.modifiers.every((modifier) => modifier.tradeStats?.length);
    assert.equal(complete, pool.unique !== 'Against the Darkness' && pool.unique !== 'Grip of Kulemak' &&
      pool.unique !== 'Loreweave' && pool.unique !== 'Rite of Passage' && pool.unique !== 'Undying Hate',
      `${pool.unique}: complete flag derived from mapped rows`);
  }
});
