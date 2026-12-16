import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getEngine } = require('../src/main/data/matrix/engine.js');
const {
  defaultRuneAllowed,
  defaultEnabledIds,
  selectRareDefaultIds
} = require('../src/main/trade/client.js');

const engine = getEngine('poe2');

function group(id, text, { tier = null, roll = 0, bounds = null, runeInfo = null, mods = null } = {}) {
  return {
    id,
    text,
    tier,
    roll,
    bounds,
    rune: Boolean(runeInfo),
    runeInfo,
    mods: mods || [{ type: 'explicit', label: 'prefix' }]
  };
}

test('rune values resolve to the right rune tier', () => {
  assert.equal(engine.runeInfo('Adds 1 to 10 Lightning Damage', [1, 10]).tier, 'lesser');
  assert.equal(engine.runeInfo('Adds 1 to 10 Lightning Damage', [1, 10]).name, 'Lesser Storm Rune');
  assert.equal(engine.runeInfo('Adds 1 to 10 Lightning Damage', [1, 20]).tier, 'basic');
  assert.equal(engine.runeInfo('Adds 1 to 10 Lightning Damage', [1, 30]).tier, 'greater');
  assert.equal(engine.runeInfo('Adds 1 to 10 Lightning Damage', [1, 40]).tier, 'perfect');
  const soulCore = engine.runeInfo('Adds 19 to 29 Chaos damage', [19, 29]);
  assert.equal(soulCore.tier, 'soulcore');
  assert.match(soulCore.name, /Soul Core/);
  // Basic and high tiers can share identical values; never guess a high tier.
  const ambiguous = engine.runeInfo('15% increased Global Armour, Evasion and Energy Shield', [15]);
  assert.equal(ambiguous.tier, 'ambiguous');
});

test('basic rune stats are not default-ticked; high-tier runes and soul cores are', () => {
  const low = group('rune-low', 'Adds # to # Lightning Damage', {
    runeInfo: { name: 'Lesser Storm Rune', tier: 'lesser' },
    mods: [{ type: 'rune', label: 'rune' }]
  });
  const basic = group('rune-basic', 'Adds # to # Lightning Damage', {
    runeInfo: { name: 'Storm Rune', tier: 'basic' },
    mods: [{ type: 'rune', label: 'rune' }]
  });
  const greater = group('rune-greater', 'Adds # to # Lightning Damage', {
    runeInfo: { name: 'Greater Storm Rune', tier: 'greater' },
    mods: [{ type: 'rune', label: 'rune' }]
  });
  const perfect = group('rune-perfect', 'Adds # to # Lightning Damage', {
    runeInfo: { name: 'Perfect Storm Rune', tier: 'perfect' },
    mods: [{ type: 'rune', label: 'rune' }]
  });
  const soulCore = group('soul-core', 'Adds # to # Chaos damage', {
    runeInfo: { name: "Citaqualotl's Soul Core of Foulness", tier: 'soulcore' },
    mods: [{ type: 'rune', label: 'rune' }]
  });
  const unknownRune = group('rune-unknown', 'Adds # to # Lightning Damage', {
    mods: [{ type: 'rune', label: 'rune' }]
  });
  const ambiguousRune = group('rune-ambiguous', '#% increased Global Armour, Evasion and Energy Shield', {
    runeInfo: { name: 'Ward Rune', tier: 'ambiguous' },
    mods: [{ type: 'rune', label: 'rune' }]
  });
  const normal = group('physical', '#% increased Physical Damage');

  assert.equal(defaultRuneAllowed(low), false);
  assert.equal(defaultRuneAllowed(basic), false);
  assert.equal(defaultRuneAllowed(unknownRune), false);
  assert.equal(defaultRuneAllowed(ambiguousRune), false);
  assert.equal(defaultRuneAllowed(greater), true);
  assert.equal(defaultRuneAllowed(perfect), true);
  assert.equal(defaultRuneAllowed(soulCore), true);
  assert.equal(defaultRuneAllowed(normal), true);
});

test('example PoE2 dagger ticks Elemental Damage with Attacks and skips the basic rune stat', () => {
  const groups = [
    group('rune-low', 'Adds # to # Lightning Damage', {
      roll: 5,
      runeInfo: { name: 'Lesser Storm Rune', tier: 'lesser' },
      mods: [{ type: 'rune', label: 'rune' }]
    }),
    group('implicit', 'Gain # Life per enemy killed', { mods: [{ type: 'implicit', label: 'implicit' }] }),
    group('adds-phys', 'Adds # to # Physical Damage', {
      tier: 8,
      roll: 8,
      bounds: { min: 5.5, max: 8.5 }
    }),
    group('inc-phys', '#% increased Physical Damage', {
      tier: 7,
      roll: 23,
      bounds: { min: 20, max: 24 }
    }),
    group('accuracy', '# to Accuracy Rating (Local)', {
      tier: 7,
      roll: 46,
      bounds: { min: 21, max: 46 }
    }),
    group('ele-attacks', '#% increased Elemental Damage with Attacks', {
      tier: 5,
      roll: 50,
      bounds: { min: 36, max: 52 }
    }),
    group('life-hit', 'Grants # Life per Enemy Hit', {
      tier: 4,
      roll: 2,
      mods: [{ type: 'explicit', label: 'suffix' }]
    }),
    group('attack-speed', '#% increased Attack Speed (Local)', {
      tier: 8,
      roll: 5,
      bounds: { min: 5, max: 7 },
      mods: [{ type: 'explicit', label: 'suffix' }]
    })
  ];
  const item = { itemClass: 'Daggers', baseType: 'Skinning Knife', rarity: 'rare' };
  const selected = new Set(selectRareDefaultIds(groups, item));
  assert.equal(selected.has('ele-attacks'), true, 'increased Elemental Damage with Attacks');
  assert.equal(selected.has('adds-phys'), true);
  assert.equal(selected.has('inc-phys'), true);
  assert.equal(selected.has('attack-speed'), true);
  assert.equal(selected.has('rune-low'), false, 'basic rune stat');
  assert.equal(selected.has('accuracy'), false);
  assert.equal(selected.has('life-hit'), true, 'useful T4 stat (better than T8)');
  // The low rune is excluded from the scored defaults too.
  assert.equal(defaultEnabledIds(groups, item, 4).includes('rune-low'), false);
});

test('rare defaults tick useful T1–T7 stats, high accuracy and exact skill levels; skip mana, stun, attributes and low accuracy', () => {
  const groups = [
    group('inc-phys', '#% increased Physical Damage', { tier: 7, roll: 60, bounds: { min: 55, max: 64 } }),
    group('adds-phys', 'Adds # to # Physical Damage', { tier: 7, roll: 8, bounds: { min: 5.5, max: 8.5 } }),
    group('crit', '+#% to Critical Damage Bonus', { tier: 5, roll: 13, bounds: { min: 12, max: 13 } }),
    group('speed', '#% increased Attack Speed (Local)', { tier: 6, roll: 13, bounds: { min: 11, max: 13 } }),
    group('life-hit', 'Grants # Life per Enemy Hit', { tier: 4, roll: 2 }),
    group('weapon-t8', 'Grants # Life per Enemy Hit', { tier: 8, roll: 1 }),
    group('accuracy-low', '# to Accuracy Rating (Local)', { tier: 7, roll: 46, bounds: { min: 21, max: 46 } }),
    group('accuracy-149', '# to Accuracy Rating (Local)', { tier: 6, roll: 149, bounds: { min: 124, max: 149 } }),
    group('accuracy-150', '# to Accuracy Rating (Local)', { tier: 7, roll: 150, bounds: { min: 150, max: 174 } }),
    group('accuracy-high-t8', '# to Accuracy Rating', { tier: 8, roll: 200, bounds: { min: 175, max: 200 } }),
    group('mana', '+# to maximum Mana', { tier: 2, roll: 40 }),
    group('stun', '#% increased Stun Buildup', { tier: 2, roll: 20 }),
    group('strength', '+# to Strength', { tier: 2, roll: 20 }),
    group('melee-level', '+# to Level of all Melee Skills', { tier: 8, roll: 2 }),
    group('spell-level', '+# to Level of all Spell Skills', { tier: 4, roll: 1 })
  ];
  const item = { itemClass: 'Two Hand Swords', baseType: 'Ritual Sword', rarity: 'rare' };
  const selected = new Set(selectRareDefaultIds(groups, item));
  for (const id of ['inc-phys', 'adds-phys', 'crit', 'speed', 'life-hit']) {
    assert.equal(selected.has(id), true, `${id} should be ticked`);
  }
  assert.equal(selected.has('weapon-t8'), false, 'low-value T8 stat is not auto-ticked');
  assert.equal(selected.has('accuracy-low'), false, 'accuracy 46 is not useful');
  assert.equal(selected.has('accuracy-149'), false, 'accuracy below 150 is not useful');
  assert.equal(selected.has('accuracy-150'), true, 'accuracy 150+ is useful');
  assert.equal(selected.has('accuracy-high-t8'), true, 'high accuracy is useful even on T8');
  for (const id of ['mana', 'stun', 'strength']) {
    assert.equal(selected.has(id), false, `${id} is excluded`);
  }
  assert.equal(selected.has('melee-level'), true, 'exact +level is always ticked regardless of tier');
  assert.equal(selected.has('spell-level'), true, 'every extra skill level is ticked');
});

test('pseudo totals inherit default worth from their contributing T1–T7 mods', () => {
  const groups = [
    {
      ...group('explicit.stat_1509134228', '#% increased Physical Damage', {
        roll: 85,
        bounds: { min: 80, max: 103 },
        mods: [
          { type: 'explicit', label: 'prefix', tier: 6 },
          { type: 'explicit', label: 'prefix', tier: 8 }
        ]
      }),
      pseudo: true
    },
    {
      ...group('pseudo.pseudo_total_life', '+# total maximum Life', {
        roll: 90,
        bounds: null,
        mods: [
          { type: 'explicit', label: 'prefix', tier: 8 },
          { type: 'explicit', label: 'suffix', tier: 8 }
        ]
      }),
      pseudo: true
    },
    {
      ...group('pseudo.pseudo_total_mana', '+# total maximum Mana', {
        roll: 80,
        bounds: null,
        mods: [{ type: 'explicit', label: 'prefix', tier: 2 }]
      }),
      pseudo: true
    }
  ];
  const item = { itemClass: 'Rings', baseType: 'Sapphire Ring', rarity: 'rare' };
  const selected = new Set(selectRareDefaultIds(groups, item));
  assert.equal(selected.has('explicit.stat_1509134228'), true, 'T6 pure + T8 hybrid inc phys is ticked');
  assert.equal(selected.has('pseudo.pseudo_total_mana'), false, 'mana pseudo stays off');
});

test('high-tier rune and soul-core groups are kept in rare defaults', () => {
  const groups = [
    group('rune-low', 'Adds # to # Lightning Damage', {
      runeInfo: { name: 'Lesser Storm Rune', tier: 'lesser' },
      mods: [{ type: 'rune', label: 'rune' }]
    }),
    group('rune-greater', 'Adds # to # Lightning Damage', {
      runeInfo: { name: 'Greater Storm Rune', tier: 'greater' },
      mods: [{ type: 'rune', label: 'rune' }]
    }),
    group('soul-core', 'Adds # to # Chaos damage', {
      runeInfo: { name: "Citaqualotl's Soul Core of Foulness", tier: 'soulcore' },
      mods: [{ type: 'rune', label: 'rune' }]
    }),
    group('adds-phys', 'Adds # to # Physical Damage', { tier: 8, roll: 8, bounds: { min: 5.5, max: 8.5 } })
  ];
  const item = { itemClass: 'Daggers', baseType: 'Skinning Knife', rarity: 'rare' };
  const selected = new Set(selectRareDefaultIds(groups, item));
  assert.equal(selected.has('rune-greater'), true);
  assert.equal(selected.has('soul-core'), true);
  assert.equal(selected.has('rune-low'), false);
});

test('pseudo total elemental resistance is checked by default even for a single implicit', () => {
  const groups = [
    {
      ...group('pseudo.pseudo_total_elemental_resistance', '#% total Elemental Resistance', {
        roll: 22,
        bounds: { min: 20, max: 30 },
        mods: [{ type: 'implicit', label: 'base_implicit' }]
      }),
      pseudo: true
    }
  ];
  const item = { itemClass: 'Rings', baseType: 'Sapphire Ring', rarity: 'rare' };
  const selected = new Set(selectRareDefaultIds(groups, item));
  assert.equal(selected.has('pseudo.pseudo_total_elemental_resistance'), true);
});
