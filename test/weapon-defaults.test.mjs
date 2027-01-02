import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const require = createRequire(import.meta.url);
const { getEngine } = require('../src/main/data/matrix/engine.js');
const poeDb = require('../src/main/data/poe-db.js');
const { weaponKind } = require('../src/main/trade/weapon-types.js');
const {
  selectWeaponDefaultIds,
  propertyFilterRows
} = require('../src/main/trade/client.js');

const poe2 = getEngine('poe2');
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function groups() {
  return [
    { id: 'levels', text: '# to Level of all Projectile Skills' },
    { id: 'arrows', text: 'Bow Attacks fire # additional Arrows' },
    { id: 'spell', text: '#% increased Spell Damage' },
    { id: 'cast', text: '#% increased Cast Speed' },
    { id: 'spellcrit', text: '#% increased Critical Hit Chance for Spells' },
    { id: 'addsphys', text: 'Adds # to # Physical Damage' },
    { id: 'attackspeed', text: '#% increased Attack Speed (Local)' },
    { id: 'crit', text: '#% increased Critical Hit Chance (Local)' },
    { id: 'bowdamage', text: '#% increased Damage with Bows' },
    { id: 'life', text: '+# to maximum Life' }
  ].map((entry) => ({ ...entry, roll: 0 }));
}

const selected = (ids) => new Set(ids);

// The parser now keeps the printed damage bands as [low, high] pairs; DPS is
// derived from those, the attack speed/crit properties and the local affixes.
// This rare weapon has 20% quality, 60 average physical and 15 average
// elemental damage at 1.2 aps: 86.4 pDPS, 18 eDPS, 104.4 total DPS.
const poe2WeaponItem = (base) => ({
  game: 'poe2',
  rarity: 'rare',
  itemClass: base.class_name,
  baseTags: base.tags,
  weapon: {
    aps: 1.2,
    crit: 5,
    physical: [[50, 70]],
    elemental: [[10, 20]]
  }
});

test('PoE2 weapon families use the game-sized weapon classes', () => {
  const expected = [
    ['Warmonger Bow', 'attackWeapon'],
    ['Adherent Bow', 'attackWeapon'],
    ['Arced Claw', 'attackWeapon'],
    ['Alloy Crossbow', 'attackWeapon'],
    ['Bloodletting Dagger', 'attackWeapon'],
    ['Abyssal Flail', 'attackWeapon'],
    ['Bandit Hatchet', 'attackWeapon'],
    ['Akoyan Club', 'attackWeapon'],
    ['Broadsword', 'attackWeapon'],
    ['Aegis Quarterstaff', 'attackWeapon'],
    ['Akoyan Spear', 'attackWeapon'],
    ['Amphora Trap', 'attackWeapon'],
    ['Alpha Talisman', 'attackWeapon'],
    ['Arched Greataxe', 'attackWeapon'],
    ['Aberrant Sledge', 'attackWeapon'],
    ['Ancestral Sword', 'attackWeapon'],
    ['Withered Wand', 'casterWeapon'],
    ['Rattling Sceptre', 'casterWeapon'],
    ['Ashen Staff', 'casterWeapon'],
    ['Broadhead Quiver', 'quiver'],
    ['Twig Focus', 'casterOffhand']
  ];
  for (const [baseName, kind] of expected) {
    const base = poe2.base(baseName);
    assert.ok(base, `base ${baseName}`);
    assert.equal(
      weaponKind({ itemClass: base.class_name, baseTags: base.tags }, 'poe2'),
      kind,
      baseName
    );
  }
});

test('every weapon/quiver/focus base in each game database gets a family', () => {
  for (const game of ['poe1', 'poe2']) {
    const db = new DatabaseSync(
      path.join(repoRoot, 'data', game, 'db', `nyxih-${game}.sqlite`),
      { readOnly: true }
    );
    const rows = db
      .prepare(
        `select c.name as class_name, b.name, b.tags_json
         from item_bases b join item_classes c on c.id = b.class_id
         where lower(b.tags_json) like '%"weapon":true%'
            or lower(b.tags_json) like '%"quiver":true%'
            or lower(b.tags_json) like '%"focus":true%'`
      )
      .all();
    for (const row of rows) {
      const tags = JSON.parse(row.tags_json || '{}');
      // PoE 1 shields can carry the focus tag; they are not weapon families.
      if (game === 'poe1' && tags.focus && !tags.weapon && !tags.quiver) continue;
      assert.ok(
        weaponKind({ itemClass: row.class_name, baseTags: tags }, game),
        `${game} ${row.class_name} ${row.name}`
      );
    }
    db.close();
  }
});

test('PoE1 keeps caster staves and attack staves apart', () => {
  const expected = [
    ['Assassin Bow', 'attackWeapon'],
    ['Awl', 'attackWeapon'],
    ['Ambusher', 'attackWeapon'],
    ['Arming Axe', 'attackWeapon'],
    ['Ancestral Club', 'attackWeapon'],
    ['Anarchic Spiritblade', 'attackWeapon'],
    ['Coiled Staff', 'attackWeapon'],
    ['Abyssal Axe', 'attackWeapon'],
    ['Blunt Force Condenser', 'attackWeapon'],
    ['Banishing Blade', 'attackWeapon'],
    ['Artillery Quiver', 'quiver'],
    ['Abyssal Sceptre', 'casterWeapon'],
    ['Battery Staff', 'casterWeapon'],
    ['Accumulator Wand', 'casterWeapon'],
    ['Highborn Staff', 'casterWeapon']
  ];
  for (const [baseName, kind] of expected) {
    const base = poeDb.baseInfo(baseName);
    assert.ok(base, `base ${baseName}`);
    assert.equal(
      weaponKind({ itemClass: base.type, baseTags: base.tags }, 'poe1'),
      kind,
      baseName
    );
  }
  // PoE 1 shields carry a `focus` tag too; they are not caster offhands.
  const shield = poeDb.baseInfo('Ancient Spirit Shield');
  assert.ok(shield?.tags?.focus);
  assert.equal(weaponKind({ itemClass: shield.type, baseTags: shield.tags }, 'poe1'), null);
});

test('class fallbacks are separate for PoE1 and PoE2', () => {
  assert.equal(weaponKind({ itemClass: 'Quarterstaves' }, 'poe2'), 'attackWeapon');
  assert.equal(weaponKind({ itemClass: 'Staves' }, 'poe2'), 'casterWeapon');
  assert.equal(weaponKind({ itemClass: 'Staff' }, 'poe1'), 'casterWeapon');
  assert.equal(weaponKind({ itemClass: 'Warstaves' }, 'poe1'), 'attackWeapon');
  assert.equal(weaponKind({ itemClass: 'Talismans' }, 'poe2'), 'attackWeapon');
  assert.equal(weaponKind({ itemClass: 'Fishing Rods' }, 'poe2'), null);
});

test('attack weapons default to all offensive property rows plus levels and extra projectiles only', () => {
  const base = poe2.base('Warmonger Bow');
  const item = { itemClass: base.class_name, baseTags: base.tags };
  const ids = selected(selectWeaponDefaultIds(groups(), item, 'poe2'));
  assert.equal(ids.has('levels'), true);
  assert.equal(ids.has('arrows'), true);
  assert.equal(ids.has('spell'), false);
  assert.equal(ids.has('cast'), false);
  assert.equal(ids.has('addsphys'), false);
  assert.equal(ids.has('attackspeed'), false);
  assert.equal(ids.has('crit'), false);
  assert.equal(ids.has('bowdamage'), false);
  assert.equal(ids.has('life'), false);

  const rows = Object.fromEntries(
    propertyFilterRows(
      poe2WeaponItem(base),
      { game: 'poe2' }
    ).map((row) => [row.id, row])
  );
  for (const id of ['weapon.dps', 'weapon.pdps', 'weapon.edps']) {
    assert.equal(rows[id].enabled, true, id);
  }
  for (const id of ['weapon.aps', 'weapon.crit']) {
    assert.equal(rows[id].enabled, true, `${id} is a core attack-weapon property and starts checked`);
  }
});

test('a pure physical Engraved Knife ticks Phys. DPS, attack speed and crit chance', () => {
  const base = poe2.base('Engraved Knife');
  const rows = Object.fromEntries(
    propertyFilterRows({
      game: 'poe2',
      rarity: 'rare',
      itemClass: base.class_name,
      baseTags: base.tags,
      weapon: { aps: 1.6, crit: 15, physical: [[56, 56]] }
    }, { game: 'poe2' }).map((row) => [row.id, row])
  );
  for (const id of ['weapon.pdps', 'weapon.aps', 'weapon.crit']) {
    assert.equal(rows[id]?.enabled, true, id);
    assert.ok(Number.isFinite(rows[id].min), `${id} keeps its computed floor`);
  }
  assert.equal(rows['weapon.dps'], undefined, 'a pure physical dagger has no duplicate Total DPS row');
  assert.equal(rows['weapon.edps'], undefined, 'it also has no elemental DPS row');
});

test('Price Check rare weapon labels stay concise while property defaults use the 5% floor', () => {
  const base = poe2.base('Warmonger Bow');
  const rows = Object.fromEntries(
    propertyFilterRows(poe2WeaponItem(base), { game: 'poe2' }).map((row) => [row.id, row])
  );
  // These EE2 computations produce 104.39999999999999 / 86.39999999999999.
  assert.equal(rows['weapon.dps'].rollText, '104.4');
  assert.equal(rows['weapon.pdps'].rollText, '86.4');
  assert.equal(rows['weapon.edps'].rollText, '18');
  assert.equal(rows['weapon.aps'].rollText, '1.2');
  assert.equal(rows['weapon.crit'].rollText, '5%');
  assert.equal(rows['weapon.dps'].roll, 104.39999999999999, 'precise roll stays available for search bounds');
  assert.equal(rows['weapon.dps'].min, 99, '104.4 × 0.95 = 99.18, rounded down');
  assert.equal(rows['weapon.pdps'].min, 82, '86.4 × 0.95 = 82.08, rounded down');
  assert.equal(rows['weapon.edps'].min, 17, '18 × 0.95 = 17.1, rounded down');
  assert.equal(rows['weapon.aps'].min, 1);
  assert.equal(rows['weapon.crit'].min, 4.7);
});

test('PoE2 Crit Chance starts on a clean one-decimal field value', () => {
  const base = poe2.base('Bloodletting Dagger');
  const item = poe2WeaponItem(base);
  item.weapon.crit = 19.95;
  const crit = propertyFilterRows(item, { game: 'poe2' }).find((row) => row.id === 'weapon.crit');
  assert.equal(crit.step, 0.1);
  assert.equal(crit.min, 18.9, '19.95 × 0.95 = 18.9525, floored to one decimal');
  assert.equal(crit.rollText, '20%', 'roll labels also use the one-decimal display style');
  assert.equal(Math.abs(crit.min * 10 - Math.round(crit.min * 10)) < 1e-9, true);
});

test('caster weapons default to spell offence, levels and extra projectiles; no attack rows', () => {
  const base = poe2.base('Withered Wand');
  const item = { itemClass: base.class_name, baseTags: base.tags };
  const ids = selected(selectWeaponDefaultIds(groups(), item, 'poe2'));
  for (const id of ['levels', 'arrows', 'spell', 'cast', 'spellcrit']) {
    assert.equal(ids.has(id), true, id);
  }
  for (const id of ['addsphys', 'attackspeed', 'crit', 'bowdamage', 'life']) {
    assert.equal(ids.has(id), false, id);
  }
  const rows = Object.fromEntries(
    propertyFilterRows(
      poe2WeaponItem(base),
      { game: 'poe2' }
    ).map((row) => [row.id, row])
  );
  assert.equal(rows['weapon.dps'].enabled, true, 'elemental caster Total DPS is enabled');
  assert.equal(rows['weapon.edps'].enabled, true, 'elemental DPS is at least 15%');
  for (const id of ['weapon.pdps', 'weapon.aps', 'weapon.crit']) {
    assert.equal(rows[id].enabled, false, id);
  }
});

test('quivers default to attack damage, speed and crit stats', () => {
  const base = poe2.base('Broadhead Quiver');
  const item = { itemClass: base.class_name, baseTags: base.tags };
  const ids = selected(selectWeaponDefaultIds(groups(), item, 'poe2'));
  for (const id of ['levels', 'arrows', 'addsphys', 'attackspeed', 'crit', 'bowdamage']) {
    assert.equal(ids.has(id), true, id);
  }
  for (const id of ['spell', 'cast', 'spellcrit', 'life']) {
    assert.equal(ids.has(id), false, id);
  }
});

test('PoE2 Foci use the caster defaults', () => {
  const base = poe2.base('Twig Focus');
  const ids = selected(
    selectWeaponDefaultIds(
      groups(),
      { itemClass: base.class_name, baseTags: base.tags },
      'poe2'
    )
  );
  for (const id of ['levels', 'arrows', 'spell', 'cast', 'spellcrit']) {
    assert.equal(ids.has(id), true, id);
  }
  assert.equal(ids.has('addsphys'), false);
  assert.equal(ids.has('life'), false);
});

test('PoE1 uses the same rule with its own attack/caster staves', () => {
  const attack = poeDb.baseInfo('Coiled Staff');
  const attackIds = selected(
    selectWeaponDefaultIds(
      groups(),
      { itemClass: attack.type, baseTags: attack.tags },
      'poe1'
    )
  );
  assert.deepEqual([...attackIds].sort(), ['arrows', 'levels']);

  const caster = poeDb.baseInfo('Highborn Staff');
  const casterIds = selected(
    selectWeaponDefaultIds(
      groups(),
      { itemClass: caster.type, baseTags: caster.tags },
      'poe1'
    )
  );
  for (const id of ['levels', 'arrows', 'spell', 'cast', 'spellcrit']) {
    assert.equal(casterIds.has(id), true, id);
  }
  for (const id of ['addsphys', 'attackspeed', 'crit', 'bowdamage', 'life']) {
    assert.equal(casterIds.has(id), false, id);
  }

  const attackRows = Object.fromEntries(
    propertyFilterRows(
      {
        rarity: 'rare',
        itemClass: attack.type,
        baseTags: attack.tags,
        weapon: { dps: 100, pdps: 80, edps: 20, aps: 1.2, crit: 5 }
      },
      { game: 'poe1' }
    ).map((row) => [row.id, row])
  );
  for (const id of ['weapon.dps', 'weapon.pdps', 'weapon.edps']) {
    assert.equal(attackRows[id].enabled, true, id);
  }
  for (const id of ['weapon.aps', 'weapon.crit']) {
    assert.equal(attackRows[id].enabled, true, id);
  }
  const casterRows = Object.fromEntries(
    propertyFilterRows(
      {
        rarity: 'rare',
        itemClass: caster.type,
        baseTags: caster.tags,
        weapon: { dps: 100, pdps: 80, edps: 20, aps: 1.2, crit: 5 }
      },
      { game: 'poe1' }
    ).map((row) => [row.id, row])
  );
  for (const id of ['weapon.dps', 'weapon.pdps', 'weapon.edps', 'weapon.aps', 'weapon.crit']) {
    assert.equal(casterRows[id].enabled, false, id);
  }
});
