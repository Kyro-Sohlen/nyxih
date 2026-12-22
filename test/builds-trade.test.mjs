import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { preparePobItemText } = require('../src/main/pob.js');
const { parseItem } = require('../src/main/trade/item-parser.js');

test('PoB flat rare blocks get clipboard sections so every rare keeps its Trade modifiers', () => {
  const raw = [
    'Rarity: RARE',
    'Storm Clasp',
    'Leather Belt',
    'Unique ID: example',
    'Item Level: 56',
    'LevelReq: 44',
    'Implicits: 1',
    '+31 to maximum Life',
    '+36 to Strength',
    '+9 to maximum Energy Shield',
    '+63 to maximum Life',
    '{crafted}+28% to Cold Resistance'
  ].join('\n');
  const prepared = preparePobItemText(raw, 'poe1');
  assert.equal(prepared.ok, true);
  assert.match(prepared.text, /^Item Class: Belts\nRarity: RARE\nStorm Clasp\nLeather Belt\n--------\n/);
  assert.match(prepared.text, /\n--------\n\+31 to maximum Life\n/);
  assert.equal(prepared.text.includes('Implicits:'), false);
  const parsed = parseItem(prepared.text, { game: 'poe1' });
  assert.equal(parsed.ok, true, 'the Trade parser must accept the prepared rare');
  assert.equal(parsed.item.itemClass, 'Belts');
  assert.equal(parsed.item.baseType, 'Leather Belt');
  assert.equal(parsed.item.itemLevel, 56);
  assert.equal(parsed.item.mods.length, 5);
  assert.equal(parsed.item.mods[0].type, 'implicit');
  assert.match(parsed.item.mods[0].text, /maximum Life/);
  assert.ok(parsed.item.mods.slice(1).every((mod) => mod.type === 'explicit'));
  assert.ok(parsed.item.mods.some((mod) => /Cold Resistance/.test(mod.text)));
});

test('PoB metadata stays parseable while unique property sections are preserved', () => {
  const raw = [
    'Rarity: UNIQUE',
    'Unlight Extant',
    'Sage Wand',
    'Item Level: 83',
    'Quality: 20',
    'Sockets: R-B-G',
    'LevelReq: 30',
    'Implicits: 1',
    '20% increased Spell Damage',
    '+1 to Level of all Chaos Spell Skill Gems'
  ].join('\n');
  const prepared = preparePobItemText(raw, 'poe1');
  assert.equal(prepared.ok, true);
  const parsed = parseItem(prepared.text, { game: 'poe1' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.itemClass, 'Wands');
  assert.equal(parsed.item.quality, 20);
  assert.equal(parsed.item.itemLevel, 83);
  assert.equal(parsed.item.sockets.length, 3);
  assert.equal(parsed.item.mods.length, 2);
});

test('already-clipboard-shaped item text is left in its original sections', () => {
  const raw = [
    'Rarity: RARE',
    'Example',
    'Iron Ring',
    '--------',
    'Item Level: 70',
    '--------',
    '+10% to Fire Resistance'
  ].join('\n');
  const prepared = preparePobItemText(raw, 'poe1');
  assert.equal(prepared.ok, true);
  assert.match(prepared.text, /^Item Class: Rings\nRarity: RARE\nExample\nIron Ring\n--------\n/);
  assert.equal((prepared.text.match(/--------/g) || []).length, 2);
  const parsed = parseItem(prepared.text, { game: 'poe1' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.mods.length, 1);
});
