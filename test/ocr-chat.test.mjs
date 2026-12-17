import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  buildItemText,
  extractOcrModLines,
  mergeOcrModLines
} = require('../src/main/ocr/item-text.js');
const { parseItem } = require('../src/main/trade/item-parser.js');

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

test('PoE2 advanced tooltip keeps Lightning Damage, Critical Hit Chance, item class and crit multi', () => {
  // Windows OCR lines from a real PoE2 advanced tooltip (Alt+S, 1.0.0c).
  const lines = [
    'SOUL RAZOR',
    'SANCTUARY SWORD',
    'ONE HAND SWORD: ITEM LEVEL 11',
    'QUALITY: +20%',
    'IMPLICIT',
    'PREFIX',
    'SUFFIX',
    'PHYSICAL DAMAGE: 34-62',
    'LIGHTNING DAMAGE: 1-16',
    'CRITICAL HIT CHANCE:',
    '5.00%',
    'ATTACKS PER SECOND:',
    '1.45',
    'REQUIRES: LEVEL 10, 11 STR, 15 DEX',
    '14% INCREASED PHYSICAL DAMAGE',
    'PARRIED DEBUFF LASTS FOR AN ADDITIONAL +1 SECOND',
    '76(65-84)% INCREASED PHYSICAL DAMAGE',
    'ADDS 5(4-6) TO 10(7-11) PHYSICAL DAMAGE',
    'ADDS 1 TO 16(13-19) LIGHTNING DAMAGE',
    '+6(5-8) TO DEXTERITY',
    'GAIN 2(2-3) MANA PER ENEMY KILLED'
  ];
  const text = buildItemText(lines, {
    bases: new Set(['Sanctuary Sword']),
    uniques: new Set(),
    uniquesByBase: new Map(),
    classOfBase: (name) => (name === 'Sanctuary Sword' ? 'One Hand Swords' : '')
  });
  assert.match(text, /^Item Class: One Hand Swords$/m);
  assert.match(text, /^Item Level: 11$/m);
  assert.match(text, /^LIGHTNING DAMAGE: 1-16$/m);
  assert.match(text, /^CRITICAL HIT CHANCE: 5\.00%$/m);
  assert.match(text, /^ATTACKS PER SECOND: 1\.45$/m);

  const parsed = parseItem(text);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.itemClass, 'One Hand Swords');
  assert.equal(parsed.item.itemLevel, 11);
  assert.equal(parsed.item.weapon.crit, 5);
  assert.equal(parsed.item.weapon.aps, 1.45);
  assert.equal(parsed.item.weapon.dps, 81.93);
  assert.equal(parsed.item.weapon.pdps, 69.6);
  assert.equal(parsed.item.weapon.edps, 12.33);
});

test('bottom-tooltip OCR crop restores the crit multi line without duplicating mods', () => {
  const baseText = [
    'Item Class: One Hand Swords',
    'Rarity: Rare',
    'Soul Razor',
    'Sanctuary Sword',
    '--------',
    'Item Level: 11',
    'QUALITY: +20%',
    'PHYSICAL DAMAGE: 34-62',
    'LIGHTNING DAMAGE: 1-16',
    'CRITICAL HIT CHANCE: 5.00%',
    'ATTACKS PER SECOND: 1.45',
    '--------',
    '14% increased Physical Damage',
    'Parried debuff lasts for an additional +1 second',
    '76(65-84)% increased Physical Damage',
    'Adds 5(4-6) to 10(7-11) Physical Damage',
    'Adds 1 to 16(13-19) Lightning Damage',
    '+6(5-8) to Dexterity',
    'Gain 2(2-3) Mana per Enemy killed'
  ].join('\n');
  const extra = extractOcrModLines([
    '+10(10-11)% TO CRITICAL DAMAGE BON',
    'ADDS 1 TO LIGHTNING DAMAGE',
    'GAIN 2(2-3) MANA PER ENEMY KILLED',
    '4 l-5) iviaina'
  ]);
  assert.equal(extra[0], '+10(10-11)% to Critical Damage Bonus');
  assert.equal(extra.some((line) => /iviaina/i.test(line)), false);
  const merged = mergeOcrModLines(baseText, extra);
  assert.match(merged, /\+10\(10-11\)% to Critical Damage Bonus/);
  assert.equal((merged.match(/Adds 1 to 16\(13-19\) Lightning Damage/g) || []).length, 1);
  assert.equal((merged.match(/Gain 2\(2-3\) Mana per Enemy killed/g) || []).length, 1);
  const parsed = parseItem(merged);
  assert.equal(parsed.ok, true);
  const crit = parsed.item.mods.find((mod) => /Critical Damage Bonus/i.test(mod.text));
  assert.equal(crit.text, '+10% to Critical Damage Bonus');
  assert.deepEqual(crit.bounds, { min: 10, max: 11 });
});
