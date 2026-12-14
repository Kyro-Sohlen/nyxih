import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { categoryFor, isEquipment } = require('../src/main/trade/categories.js');
const { archetypeFor } = require('../src/main/trade/client.js');

test('PoE2 traps use the official trade category', () => {
  assert.equal(categoryFor('Traps', null, 'poe2'), 'weapon.trap');
  assert.equal(isEquipment('Traps', 'poe2'), true);
});

test('PoE2 traps are priced through the weapon archetype', () => {
  assert.equal(archetypeFor({ itemClass: 'Traps', baseType: 'Clamping Trap' }), 'weapon');
});
