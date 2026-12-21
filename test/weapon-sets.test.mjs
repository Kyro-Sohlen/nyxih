import test from 'node:test';
import assert from 'node:assert/strict';

const {
  WEAPON_SET_LABELS,
  supportsThirdWeaponSet,
  weaponSetCount,
  initialWeaponSet,
  clampWeaponSet,
  weaponSlotInfo
} = await import('../src/renderer/js/weapon-sets.js');

test('weapon set tabs default to two for ordinary PoE2 ascendancies', () => {
  const build = {
    game: 'poe2',
    build: { ascendClassName: 'Acolyte of Chayula' },
    itemSets: [{ id: '1', weaponSet: '3', slots: [] }]
  };
  assert.equal(supportsThirdWeaponSet(build), false);
  assert.equal(weaponSetCount(build), 2);
  assert.equal(initialWeaponSet(build, build.itemSets[0]), 1);
  assert.equal(clampWeaponSet(build, 3), 1);
});

test('Master at Arms unlocks the third weapon set for PoE2 only', () => {
  const build = {
    game: 'poe2',
    build: { ascendClassName: 'Master at Arms' },
    itemSets: [{ id: '1', weaponSet: '3', slots: [] }]
  };
  assert.equal(supportsThirdWeaponSet(build), true);
  assert.equal(weaponSetCount(build), 3);
  assert.equal(initialWeaponSet(build, build.itemSets[0]), 3);
  assert.equal(clampWeaponSet(build, 3), 3);
  assert.equal(clampWeaponSet(build, 4), 1);
  assert.equal(WEAPON_SET_LABELS.slice(0, weaponSetCount(build)).join(','), 'I,II,III');
});

test('PoE1 has only two sets and respects the active second weapon set flag', () => {
  const build = {
    game: 'poe1',
    build: { ascendClassName: 'Master at Arms' },
    itemSets: [
      { id: '1', useSecondWeaponSet: 'true', slots: [] },
      { id: '2', useSecondWeaponSet: 'false', slots: [] }
    ]
  };
  assert.equal(supportsThirdWeaponSet(build), false);
  assert.equal(weaponSetCount(build), 2);
  assert.equal(initialWeaponSet(build, build.itemSets[0]), 2);
  assert.equal(initialWeaponSet(build, build.itemSets[1]), 1);
  assert.equal(clampWeaponSet(build, 3), 1);
});

test('weapon slot names map to the correct side and set', () => {
  assert.deepEqual(weaponSlotInfo('Weapon 1'), { area: 'w1', set: 1 });
  assert.deepEqual(weaponSlotInfo('Weapon 2'), { area: 'w2', set: 1 });
  assert.deepEqual(weaponSlotInfo('Weapon 1 Swap'), { area: 'w1', set: 2 });
  assert.deepEqual(weaponSlotInfo('Weapon 2 Swap'), { area: 'w2', set: 2 });
  assert.deepEqual(weaponSlotInfo('Weapon 1 Set 3'), { area: 'w1', set: 3 });
  assert.deepEqual(weaponSlotInfo('Weapon 2 Set 3'), { area: 'w2', set: 3 });
  assert.equal(weaponSlotInfo('Helmet'), null);
});
