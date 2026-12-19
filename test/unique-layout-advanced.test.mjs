import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseItem, hasReliableAdvancedMods } = require('../src/main/trade/item-parser.js');
const { getEngine } = require('../src/main/data/matrix/engine.js');
const { layoutFromMatrix, applyLayout } = require('../src/main/trade/unique-layouts.js');

const ADVANCED = `Item Class: Amulets
Rarity: Unique
Surefooted Sigil
Jade Amulet
--------
Requirements:
Level: 8
--------
Item Level: 41
--------
{ Implicit Modifier }
+13(10-15) to Dexterity
{ Unique Modifier }
+44(40-60) to maximum Life
{ Unique Modifier }
+15(10-15) to Dexterity
{ Unique Modifier }
+1 metre to Dodge Roll distance
{ Unique Modifier }
50% increased Evasion Rating if you've Dodge Rolled Recently
{ Unique Modifier }
Skills which leap into the air grant Agility when you land — Unscalable Value
--------
Natural grace is born, not earned.`;

test('advanced unique copies carry authoritative mod domains and skip the layout lookup', () => {
  const parsed = parseItem(ADVANCED, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.advanced, true);
  assert.equal(hasReliableAdvancedMods(parsed.item), true);
  assert.deepEqual(
    parsed.item.mods.map((mod) => mod.type),
    ['implicit', 'explicit', 'explicit', 'explicit', 'explicit', 'explicit']
  );
  assert.deepEqual(
    parsed.item.mods.map((mod) => mod.text),
    [
      '+13 to Dexterity',
      '+44 to maximum Life',
      '+15 to Dexterity',
      '+1 metre to Dodge Roll distance',
      "50% increased Evasion Rating if you've Dodge Rolled Recently",
      'Skills which leap into the air grant Agility when you land'
    ]
  );

  const plain = parseItem(
    ADVANCED.split('\n')
      .filter((line) => !/^\{.*\}$/.test(line.trim()))
      .join('\n'),
    { game: 'poe2' }
  );
  assert.equal(plain.ok, true);
  assert.equal(plain.item.advanced, false);
  assert.equal(hasReliableAdvancedMods(plain.item), false);

  const unknown = parseItem(
    ADVANCED.replace('{ Unique Modifier }\n+44(40-60)', '{ Mystery Modifier }\n+44(40-60)'),
    { game: 'poe2' }
  );
  assert.equal(unknown.item.mods.some((mod) => mod.type === 'unknown'), true);
  assert.equal(hasReliableAdvancedMods(unknown.item), false);
});

test('PoE2 unique layout fetches are gated off for reliable advanced headers', () => {
  const client = fs.readFileSync(new URL('../src/main/trade/client.js', import.meta.url), 'utf8');
  assert.match(client, /const reliableAdvanced = hasReliableAdvancedMods\(item\)/);
  assert.match(client, /!reliableAdvanced/);
  assert.match(client, /layoutFromMatrix\(localUnique\)/);
  assert.match(client, /uniqueDetailsByName\(item\.name\)/);
  assert.match(client, /layout = await getUniqueLayout\(item/);
});

test('the bundled unique database can classify a plain copy without a remote layout', () => {
  const plain = parseItem(
    ADVANCED.split('\n')
      .filter((line) => !/^\{.*\}$/.test(line.trim()))
      .join('\n'),
    { game: 'poe2' }
  ).item;
  const recognition = getEngine('poe2').recognize(plain);
  assert.equal(recognition.unique?.name, 'Surefooted Sigil');
  const layout = layoutFromMatrix(recognition.unique);
  assert.ok(layout);
  assert.equal(applyLayout(plain, layout, plain.mods.slice()), true);
  assert.deepEqual(
    plain.mods.map((mod) => mod.type),
    ['implicit', 'explicit', 'explicit', 'explicit', 'explicit', 'explicit']
  );
  assert.equal(plain.mods.length, 6);
  assert.equal(plain.mods.filter((mod) => mod.layoutSupported).length, 5);
});

test('a shared unique name reuses the best-populated base row for new base variants', () => {
  const engine = getEngine('poe2');
  const alpha = engine.uniqueDetailsByName("Alpha's Howl");
  assert.equal(alpha?.name, "Alpha's Howl");
  assert.ok(alpha.rows.length >= 4);
  assert.equal(alpha.base, 'Armoured Cap');

  const plain = parseItem(
    `Item Class: Helmets
Rarity: Unique
Alpha's Howl
Runemastered Plumed Cap
--------
Requirements:
Level: 45
--------
Item Level: 60
--------
+100 to Spirit
+65(50-75)% to Cold Resistance
Presence Radius is doubled
--------
` ,
    { game: 'poe2' }
  ).item;
  const layout = layoutFromMatrix(alpha);
  assert.equal(applyLayout(plain, layout, plain.mods.slice()), true);
  assert.ok(plain.mods.filter((mod) => mod.layoutSupported).length >= 2);
});
