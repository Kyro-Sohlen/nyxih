import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseItem } = require('../src/main/trade/item-parser.js');
const { buildItemIntelligence, getItemIntelligence } = require('../src/main/trade/intelligence.js');

test('Tame Beast +1 corruption reports current 21, base 20 and potential 21', () => {
  const raw = [
    'Item Class: Skill Gems',
    'Rarity: Gem',
    'Tame Beast',
    '--------',
    'Level: 21 (augmented)',
    '20 Levels from Gem (Max)',
    '+1 Level from Corruption (augmented)',
    'Quality: +20% (augmented)',
    'Corrupted'
  ].join('\n');
  const parsed = parseItem(raw, { game: 'poe2' }).item;
  const intel = buildItemIntelligence(parsed, { game: 'poe2' });
  assert.equal(intel.states.corrupted, true);
  assert.equal(intel.gem.baseLevel, 20);
  assert.equal(intel.gem.currentEffectiveLevel, 21);
  assert.equal(intel.gem.corruptionLevelBonus, 1);
  assert.equal(intel.gem.potentialLevel, 21);
  assert.equal(intel.gem.upgradeable, false);
  assert.equal(intel.gem.maxBaseLevelSource, 'tooltip');
  assert.equal(intel.gem.maxed, true);
  assert.match(intel.warnings.join(' '), /Corrupted/);
});

test('non-max corrupted +1 gem is upgradeable and negative corruption stays signed', () => {
  const plus = buildItemIntelligence(
    { itemClass: 'Skill Gems', rarity: 'gem', gemLevel: 17, gemLevelFromGem: 16, gemCorruptionLevelBonus: 1, corrupted: true },
    { game: 'poe2' }
  );
  assert.equal(plus.gem.baseLevel, 16);
  assert.equal(plus.gem.potentialLevel, 21);
  assert.equal(plus.gem.upgradeable, true);
  assert.equal(plus.gem.maxBaseLevelSource, 'default-20');
  const minus = buildItemIntelligence(
    { itemClass: 'Skill Gems', rarity: 'gem', gemLevel: 16, gemLevelFromGem: 17, gemCorruptionLevelBonus: -1, corrupted: true },
    { game: 'poe2' }
  );
  assert.equal(minus.gem.corruptionLevelBonus, -1);
  assert.equal(minus.gem.baseLevel, 17);
  assert.equal(minus.gem.potentialLevel, 19);
  assert.match(minus.unverified.join(' '), /negative corruption/i);
});

test('affix slots, fractured state and caches are reported without changing item text', () => {
  const item = {
    raw: 'Rarity: Rare\nTest Body Armour',
    rarity: 'rare',
    itemClass: 'Body Armours',
    affixes: { prefixes: 2, suffixes: 1, maxPrefixes: 3, maxSuffixes: 3, emptyPrefixes: 1, emptySuffixes: 2 },
    mods: [{ type: 'fractured' }, { type: 'crafted' }, { type: 'explicit' }],
    sockets: ['R', 'G', 'B'],
    influences: ['elder']
  };
  const intel = getItemIntelligence(item, { game: 'poe1' });
  assert.equal(intel.affixes.known, true);
  assert.equal(intel.affixes.emptyPrefixes, 1);
  assert.equal(intel.affixes.emptySuffixes, 2);
  assert.equal(intel.affixes.fractured, 1);
  assert.equal(intel.affixes.crafted, 1);
  assert.equal(intel.states.fractured, true);
  assert.deepEqual(intel.influences, ['elder']);
  assert.equal(intel.sockets.total, 3);
  assert.equal(getItemIntelligence(item, { game: 'poe1' }), intel);
});

test('installed rune/soul-core effects are exposed as socketable facts', () => {
  const intel = buildItemIntelligence(
    {
      itemClass: 'Gloves',
      rarity: 'rare',
      sockets: ['S', 'S', 'S'],
      mods: [
        { type: 'rune', label: 'rune', text: 'Adds 1 to 10 Lightning Damage', affix: 'Storm Rune', affixId: 7, tier: 1 },
        { type: 'explicit', text: '+40 to maximum Life' },
        { type: 'rune', label: 'soulcore', text: '+20 to Strength', affix: null, affixId: null, tier: null }
      ]
    },
    { game: 'poe2' }
  );
  assert.equal(intel.socketables.length, 2);
  assert.equal(intel.sockets.total, 3);
  assert.equal(intel.socketables[0].text, 'Adds 1 to 10 Lightning Damage');
  assert.equal(intel.socketables[0].affix, 'Storm Rune');
  assert.equal(intel.socketables[1].label, 'soulcore');
  assert.match(intel.warnings.join(' '), /socketable effects detected/);
});
