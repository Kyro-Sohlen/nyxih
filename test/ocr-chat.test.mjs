import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildItemText } = require('../src/main/ocr/item-text.js');

test('chat lines behind a tooltip are not promoted to the item name', () => {
  const bases = new Set(['Eternal Sword']);
  const uniques = new Set(['Dreamfeather', 'Replica Dreamfeather']);
  const uniquesByBase = new Map([
    ['eternal sword', ['Dreamfeather', 'Replica Dreamfeather']]
  ]);
  const lines = [
    '19 @From IOnyPayHim: / Replica Dreamfeather, Eternal Sword',
    'Replica Dreamfeather',
    'Eternal Sword',
    'Physical Damage: 125-235',
    '+46 to Strength',
    '157% increased Physical Damage'
  ];
  const text = buildItemText(lines, { bases, uniques, uniquesByBase });
  assert.match(text, /Replica Dreamfeather/);
  assert.match(text, /Eternal Sword/);
  assert.doesNotMatch(text, /IOnyPayHim|@From/);
});

test('PoE2 OCR tooltips resolve bases from the active game catalog, not the PoE1 one', () => {
  // Lines captured by Windows OCR from a real PoE2 rare tooltip (Alt+S). The
  // same OCR output failed with "No item tooltip found on screen" while the OCR
  // pipeline loaded the PoE1 catalog: "Engraved Knife" only exists in PoE2.
  const lines = [
    'STASH',
    'DRAGON SCRATCH',
    'ENGRAVED KNIFE',
    'DAGGER',
    'QUALITY: +18%',
    'PHYSICAL DAMAGE: 27-67',
    'CRITICAL HIT CHANCE:',
    '15.00%',
    'ATTACKS PER SECOND:',
    '1.60',
    'REQUIRES: LEVEL 27, 28 DEX, 20 INT',
    '14% INCREASED PHYSICAL DAMAGE',
    'DAMAGE OF AMBUSHING HITS WITH THIS WEAPON IS LUCKY',
    'ADDS 12 TO 17 PHYSICAL DAMAGE',
    'ADDS 1 TO 4 FIRE DAMAGE',
    'ADDS 1 TO 19 LIGHTNING DAMAGE',
    '15% REDUCED ATTRIBUTE REQUIREMENTS',
    '+13 TO DEXTERITY',
    'GRANTS 2 LIFE PER ENEMY HIT'
  ];
  const poe2Bases = new Set(['Engraved Knife', 'Dagger']);
  const text = buildItemText(lines, { bases: poe2Bases, uniques: new Set(), uniquesByBase: new Map() });
  assert.match(text, /Rarity: Rare/);
  assert.match(text, /Dragon Scratch/);
  assert.match(text, /Engraved Knife/);
  assert.match(text, /Adds 12 to 17 Physical Damage/);
  assert.match(text, /\+13 to Dexterity/);

  // PoE 1's catalog has no Engraved Knife; using it for a PoE2 tooltip is what
  // produced the empty/manual-fallback Alt+S result.
  assert.throws(
    () => buildItemText(lines, { bases: new Set(['Eternal Sword']), uniques: new Set(), uniquesByBase: new Map() }),
    /No item tooltip found/
  );
});
