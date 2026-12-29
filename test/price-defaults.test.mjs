import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { oneDecimalDisplay } from '../src/renderer/js/views/price.js';

const require = createRequire(import.meta.url);
const { getEngine } = require('../src/main/data/matrix/engine.js');
const { buildQuery } = require('../src/main/trade/query.js');
const {
  defaultRuneAllowed,
  defaultEnabledIds,
  selectRareDefaultIds,
  selectPoe2PseudoDefaultIds,
  selectPoe2ExactDefaultIds,
  selectUniqueDefaultIds,
  propertyFilterRows,
  augmentUniquePropertyBounds,
  priceCheck
} = require('../src/main/trade/client.js');

const engine = getEngine('poe2');

test('raw added elemental weapon rows stay visible individually and every roll feeding a default DPS total is ticked', async () => {
  const raw = `Item Class: Daggers
Rarity: Rare
Corpse Razor
Charged Dirk
--------
Physical Damage: 10-57
Elemental Damage: 24-35, 23-44, 8-157
Critical Hit Chance: 15.00%
Attacks per Second: 1.96
--------
Requires: Level 58, 66 Dex, 47 Int
--------
Item Level: 79
--------
{ Implicit Modifier — Damage, Physical, Attack }
Impales Inflicted with this Weapon are Electrified
--------
{ Prefix Modifier "Flame" (Tier: 8) — Damage, Elemental, Fire }
Adds 11(10-12) to 19(18-20) Fire Damage
{ Prefix Modifier "Frost" (Tier: 5) — Damage, Elemental, Cold }
Adds 23(22-25) to 44(42-47) Cold Damage
{ Prefix Modifier "Storm" (Tier: 3) — Damage, Elemental, Lightning }
Adds 5(4-6) to 136(130-145) Lightning Damage
{ Suffix Modifier "of Skill" (Tier: 5) — Speed }
15(14-17)% increased Attack Speed
{ Suffix Modifier "of Deadliness" (Tier: 4) — Critical }
33(27-36)% increased Critical Hit Chance
{ Suffix Modifier "of Ruin" (Tier: 6) — Critical }
+10(10-11)% to Critical Damage Bonus
--------`;
  const result = await priceCheck({
    itemText: raw,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: path.join(process.env.APPDATA || '', 'Nyxih', 'cache')
  });
  assert.equal(result.ok, true);
  const damageRows = {};
  for (const damage of ['Fire', 'Cold', 'Lightning']) {
    const row = result.filters.find((filter) =>
      filter.id.startsWith('explicit.') && new RegExp(`Adds .* ${damage} Damage`).test(filter.display || '')
    );
    assert.ok(row, `${damage} added damage is visible as its own row, not merged into Ele. DPS only`);
    damageRows[damage] = row;
  }
  assert.equal(new Set(Object.values(damageRows).map((row) => row.id)).size, 3);
  assert.equal(damageRows.Fire.enabled, true, 'the Fire roll feeding Ele. DPS is ticked with the default aggregate');
  assert.equal(damageRows.Cold.enabled, true, 'Tier 5 Cold is auto-ticked');
  assert.equal(damageRows.Lightning.enabled, true, 'Tier 3 Lightning is auto-ticked');
  const critChance = result.filters.find((filter) => /increased Critical Hit Chance/.test(filter.display || ''));
  assert.ok(critChance, 'the explicit critical chance roll is visible');
  assert.equal(critChance.enabled, true, 'Tier 4 critical chance is auto-ticked');
  const critBonus = result.filters.find((filter) => /Critical Damage Bonus/.test(filter.display || ''));
  assert.ok(critBonus, 'the explicit critical damage bonus roll is visible');
  assert.equal(critBonus.enabled, false, 'Tier 6 critical damage bonus stays visible but unticked');
  assert.equal(result.filters.find((filter) => filter.id === 'weapon.edps')?.enabled, true);
  const attackSpeed = result.filters.find((filter) => /increased Attack Speed/.test(filter.display || ''));
  assert.ok(attackSpeed, 'the explicit attack-speed roll stays visible beside the DPS totals');
  assert.equal(attackSpeed.enabled, true, 'the contributing Tier 5 attack-speed roll is auto-ticked');
});

test('a magic weapon keeps its actual added Physical Damage roll visible and combines it with the default Phys. DPS filter', async () => {
  const result = await priceCheck({
    itemText: `Item Class: Two Hand Swords
Rarity: Magic
Flaring Tyrant Blade of Legend
--------
Physical Damage: 104-222 (augmented)
Critical Hit Chance: 5.00%
Attacks per Second: 1.20
--------
Requires: Level 78 (unmet), 102 (unmet) Str, 73 Dex
--------
Item Level: 82
--------
{ Implicit Modifier }
Intimidate enemies in your Presence on kill
--------
{ Prefix Modifier "Flaring" (Tier: 1) — Damage, Physical, Attack }
Adds 38(34-51) to 84(58-86) Physical Damage
{ Suffix Modifier "of Legend" (Tier: 1) — Life }
Gain 78(69-84) Life per enemy killed
`,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: path.join(process.env.APPDATA || '', 'Nyxih', 'cache')
  });
  assert.equal(result.ok, true);
  assert.equal(result.category, 'weapon.twosword');
  const pdps = result.filters.find((filter) => filter.id === 'weapon.pdps');
  assert.ok(pdps, 'the DPS aggregate is still available');
  assert.equal(pdps.enabled, true);
  assert.equal(pdps.min, 213);
  const addedPhysical = result.filters.find((filter) => filter.id === 'explicit.stat_1940865751');
  assert.ok(addedPhysical, 'the actual T1 Adds Physical Damage prefix is visible, not hidden behind DPS');
  assert.match(addedPhysical.display, /38\(34-51\) to 84\(58-86\) Physical Damage/);
  assert.equal(addedPhysical.enabled, true, 'the roll feeding the default DPS total is also searched by default');
  assert.equal(addedPhysical.min, 61);
  assert.equal(addedPhysical.tier, 1);
  const body = buildQuery(
    result.item,
    result.filters.filter((filter) => filter.enabled).map((filter) => ({
      id: filter.id, key: filter.key, min: filter.min, max: filter.max
    })),
    { category: result.category, exactBase: result.exactBase, game: 'poe2' }
  );
  assert.deepEqual(body.query.filters.equipment_filters.filters.pdps, { min: 213 });
  const explicitFilters = body.query.stats.flatMap((group) => group.filters || []);
  assert.deepEqual(explicitFilters.find((filter) => filter.id === 'explicit.stat_1940865751')?.value, { min: 61 });
  assert.ok(explicitFilters.some((filter) => filter.id === 'explicit.stat_3695891184'), 'the other real suffix roll remains present');
});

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

test('Price Check number-field display never goes past one decimal place', () => {
  assert.equal(oneDecimalDisplay(19.81), '19.8');
  assert.equal(oneDecimalDisplay(19.95), '20');
  assert.equal(oneDecimalDisplay(108.05), '108.1');
  assert.equal(oneDecimalDisplay(104.39999999999999), '104.4');
  assert.equal(oneDecimalDisplay(18), '18');
  assert.equal(oneDecimalDisplay(''), '');
});

test('flasks default-tick every modifier, including enchantments without Enkindling', () => {
  const item = { itemClass: 'Life Flasks', baseType: 'Divine Life Flask', rarity: 'rare' };
  const topTier = group('explicit.stat_flask_life', '#% increased effect', {
    tier: 1,
    roll: 25,
    mods: [{ type: 'explicit', label: 'prefix' }]
  });
  const enchant = group('enchant.stat_instilled', 'Used when Charges reach full', {
    roll: 1,
    mods: [{ type: 'enchant', label: 'enchant' }]
  });
  const enkindling = group('enchant.stat_4123533923', 'Gains no Charges during Effect', {
    roll: 0,
    mods: [{ type: 'enchant', label: 'enchant' }]
  });
  const withoutEnkindling = new Set(
    selectRareDefaultIds([topTier, enchant], item)
  );
  assert.equal(withoutEnkindling.has('enchant.stat_instilled'), true);
  assert.equal(withoutEnkindling.has('explicit.stat_flask_life'), true);
  const withEnkindling = new Set(
    selectRareDefaultIds([topTier, enchant, enkindling], item)
  );
  assert.equal(withEnkindling.has('enchant.stat_instilled'), true);
  const poe2Flask = { ...item, game: 'poe2' };
  const exact = new Set(selectPoe2ExactDefaultIds([topTier, enchant], poe2Flask, { category: 'flask.life' }));
  assert.equal(exact.has('enchant.stat_instilled'), true);
  assert.equal(exact.has('explicit.stat_flask_life'), true);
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

test('PoE2 pseudo defaults tick Tier 5-or-better valuable rolls, including added damage only at Tier 5 or better', () => {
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
    group('added-cold-t5', 'Adds # to # Cold Damage', { tier: 5, roll: 15 }),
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
    }),
    group('crit-t4', '+#% to Critical Hit Chance', { tier: 4, roll: 19.95 }),
    group('crit-bonus-t6', '+#% to Critical Damage Bonus', { tier: 6, roll: 10 }),
    group('mana-regen', '#% increased Mana Regeneration Rate', { tier: 4, roll: 20 }),
    group('rarity', '#% increased Rarity of Items found', { tier: 3, roll: 17 })
  ];
  const item = { itemClass: 'Daggers', baseType: 'Skinning Knife', rarity: 'rare', game: 'poe2' };
  const selected = new Set(selectPoe2PseudoDefaultIds(groups, item));
  for (const id of ['added-cold-t5', 'ele-attacks', 'crit-t4', 'mana-regen', 'rarity']) {
    assert.equal(selected.has(id), true, `${id} is an important default roll in the actual PoE2 pseudo path`);
  }
  for (const id of ['adds-phys', 'inc-phys', 'accuracy', 'life-hit', 'attack-speed', 'crit-bonus-t6']) {
    assert.equal(selected.has(id), false, `${id} is below the Tier 5 cutoff or not a valuable-roll family`);
  }
  assert.equal(selected.has('rune-low'), true, 'an actual socketed rune is ticked because it feeds the item stats');
  // The generic scored defaults still exclude low runes; only real socketed rows are ticked above.
  assert.equal(defaultEnabledIds(groups, item, 4).includes('rune-low'), false);
});

test('PoE2 pseudo defaults apply the Tier 5 cutoff and always tick exact skill/spell levels', () => {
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
    group('strength-t7', '+# to Dexterity', { tier: 7, roll: 12 }),
    group('melee-level', '+# to Level of all Melee Skills', { tier: 8, roll: 2 }),
    group('spell-level', '+# to Level of all Spell Skills', { tier: 4, roll: 1 })
  ];
  const item = { itemClass: 'Two Hand Swords', baseType: 'Ritual Sword', rarity: 'rare', game: 'poe2' };
  const selected = new Set(selectPoe2PseudoDefaultIds(groups, item));
  for (const id of [
    'inc-phys',
    'adds-phys',
    'crit',
    'speed',
    'life-hit',
    'weapon-t8',
    'accuracy-low',
    'accuracy-149',
    'accuracy-150',
    'accuracy-high-t8',
    'strength-t7',
    'melee-level',
    'spell-level'
  ]) {
    const expected = ['crit', 'melee-level', 'spell-level'].includes(id);
    assert.equal(selected.has(id), expected, `${id} ${expected ? 'is' : 'is not'} a valuable-roll default`);
  }
  for (const id of ['mana', 'stun']) {
    assert.equal(selected.has(id), false, `${id} stays excluded even at Tier 2`);
  }
  assert.equal(selected.has('strength'), false, 'T2 Strength is raw explicit and stays unticked');
});

test('PoE2 pseudo-preset defaults tick raw life but not leech or mana rows', () => {
  const groups = [
    group('leech-mana', 'Leech #% of Physical Attack Damage as Mana', { tier: 1, roll: 6.85 }),
    group('leech-life', 'Leech #% of Physical Attack Damage as Life', { tier: 8, roll: 2.5 }),
    group('leech-mana-tier7', 'Leech #% of Spell Damage as Mana', { tier: 7, roll: 1 }),
    group('mana', '+# to maximum Mana', { tier: 1, roll: 40 }),
    group('life', '+# to maximum Life', { tier: 1, roll: 139 })
  ];
  const item = { itemClass: 'Rings', baseType: 'Emerald Ring', rarity: 'rare' };
  const selected = new Set(selectPoe2PseudoDefaultIds(groups, item));
  assert.equal(selected.has('leech-mana'), false, 'raw Tier 1 leech is unticked');
  assert.equal(selected.has('leech-life'), false, 'Tier 8 leech is not auto-ticked');
  assert.equal(selected.has('leech-mana-tier7'), false, 'Tier 7 leech is not auto-ticked');
  assert.equal(selected.has('mana'), false, 'generic mana stays excluded');
  assert.equal(selected.has('life'), true, 'the raw maximum Life roll is valuable and default-ticked');
});

test('real PoE2 pseudo defaults tick utility rolls, glove added physical, all elemental damage types and exact levels', () => {
  const gloves = { itemClass: 'Gloves', baseType: 'Engraved Bracers', rarity: 'rare', game: 'poe2' };
  const groups = [
    group('added-phys', 'Adds # to # Physical Damage to Attacks', { tier: 2, roll: 20 }),
    group('added-cold', 'Adds # to # Cold Damage to Attacks', { tier: 5, roll: 15 }),
    group('added-lightning', 'Adds # to # Lightning Damage to Attacks', { tier: 5, roll: 15 }),
    group('mana-kill', 'Gain # Mana per enemy killed', { tier: 4, roll: 15 }),
    group('mana-regen', '#% increased Mana Regeneration Rate', { tier: 3, roll: 20 }),
    group('rarity', '#% increased Rarity of Items found', { tier: 4, roll: 20 }),
    group('attack-speed', '#% increased Attack Speed', { tier: 4, roll: 10 }),
    group('spell-level', '+# to Level of all Spell Skills', { tier: 7, roll: 2 }),
    group('mana-max', '+# to maximum Mana', { tier: 1, roll: 100 })
  ];
  const selected = new Set(selectPoe2PseudoDefaultIds(groups, gloves));
  for (const id of ['added-phys', 'added-cold', 'added-lightning', 'mana-kill', 'mana-regen', 'rarity', 'attack-speed', 'spell-level']) {
    assert.equal(selected.has(id), true, `${id} should be ticked by default`);
  }
  assert.equal(selected.has('mana-max'), false, 'generic maximum Mana remains excluded');
});

test('reference defaults enable only the always-on pseudo totals, not every contributing pseudo', () => {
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
  assert.equal(selected.has('explicit.stat_1509134228'), false, 'non-always-on pseudo is not default-ticked');
  assert.equal(selected.has('pseudo.pseudo_total_life'), true, 'total life is always-on');
  assert.equal(selected.has('pseudo.pseudo_total_mana'), false, 'mana pseudo stays off');
});

test('PoE1/PoE2 defaults tick total Chaos Resistance with crafted/augment exceptions', () => {
  const item = { itemClass: 'Rings', baseType: 'Amethyst Ring', rarity: 'rare', game: 'poe1' };
  const chaos = (mods) => ({
    id: 'pseudo.pseudo_total_chaos_resistance',
    key: 'pseudo.pseudo_total_chaos_resistance',
    text: '+#% total Chaos Resistance',
    pseudo: true,
    mods
  });
  assert.equal(
    selectRareDefaultIds([chaos([{ type: 'explicit' }])], item).includes(
      'pseudo.pseudo_total_chaos_resistance'
    ),
    true
  );
  assert.equal(
    selectRareDefaultIds([chaos([{ type: 'crafted' }])], item).includes(
      'pseudo.pseudo_total_chaos_resistance'
    ),
    false
  );
  assert.equal(
    selectRareDefaultIds([chaos([{ type: 'crafted' }, { type: 'explicit' }])], item).includes(
      'pseudo.pseudo_total_chaos_resistance'
    ),
    true
  );
  const poe2 = { ...item, game: 'poe2' };
  assert.equal(
    selectRareDefaultIds([chaos([{ type: 'explicit' }])], poe2).includes(
      'pseudo.pseudo_total_chaos_resistance'
    ),
    true,
    'EE2 enables total chaos for an ordinary PoE2 source'
  );
  assert.equal(
    selectRareDefaultIds([chaos([{ type: 'rune', label: 'augment' }])], poe2).includes(
      'pseudo.pseudo_total_chaos_resistance'
    ),
    false,
    'EE2 hides a sole augment-sourced total chaos pseudo'
  );
  assert.equal(
    selectRareDefaultIds(
      [chaos([{ type: 'rune', label: 'augment' }, { type: 'explicit' }])],
      poe2
    ).includes('pseudo.pseudo_total_chaos_resistance'),
    true
  );
});

test('APT PoE1 rare defaults tick valuable explicit rolls alongside pseudo totals but not ordinary implicits', () => {
  const item = { itemClass: 'Rings', baseType: 'Amethyst Ring', rarity: 'rare', game: 'poe1' };
  const groups = [
    {
      ...group('explicit.stat_life', '+# to maximum Life', { tier: 1, roll: 78 }),
      mods: [{ type: 'explicit', label: 'prefix', tier: 1 }]
    },
    {
      ...group('implicit.stat_res', '+#% to Cold Resistance', { roll: 12 }),
      mods: [{ type: 'implicit' }]
    },
    {
      id: 'pseudo.pseudo_total_life',
      key: 'pseudo.pseudo_total_life',
      text: '+# total maximum Life',
      pseudo: true,
      mods: [{ type: 'explicit', label: 'prefix' }]
    },
    {
      id: 'pseudo.pseudo_total_elemental_resistance',
      key: 'pseudo.pseudo_total_elemental_resistance',
      text: '+#% total Elemental Resistance',
      pseudo: true,
      mods: [{ type: 'implicit' }]
    }
  ];
  const selected = new Set(selectRareDefaultIds(groups, item));
  assert.equal(selected.has('explicit.stat_life'), true);
  assert.equal(selected.has('implicit.stat_res'), false);
  assert.equal(selected.has('pseudo.pseudo_total_life'), true);
  assert.equal(selected.has('pseudo.pseudo_total_elemental_resistance'), true);
});

test('PoE2 pseudo-preset defaults leave crafted/desecrated rows unticked but tick ordinary valuable explicit rows', () => {
  const item = { itemClass: 'Rings', baseType: 'Iron Ring', rarity: 'rare', game: 'poe2' };
  const crafted = group('crafted.stat_983749596', '#% increased maximum Life', {
    roll: 12,
    mods: [{ type: 'crafted' }]
  });
  const desecrated = group('desecrated.stat_3299347043', '+# to maximum Life', {
    roll: 30,
    mods: [{ type: 'desecrated' }]
  });
  const explicit = group('explicit.stat_3299347043', '+# to maximum Life', {
    tier: 2,
    roll: 50,
    mods: [{ type: 'explicit', tier: 2 }]
  });
  const selected = new Set(selectRareDefaultIds([crafted, desecrated, explicit], item));
  assert.equal(selected.has(crafted.key || crafted.id), false);
  assert.equal(selected.has(desecrated.key || desecrated.id), false);
  assert.equal(selected.has(explicit.key || explicit.id), true);
});

test('metadata-less PoE1 uniques tick all explicit rows when more than three are visible', () => {
  const groups = [
    group('u-a', '+# to maximum Life', { tier: 6, roll: 80 }),
    group('u-b', '+#% to Fire Resistance', { tier: 5, roll: 30 }),
    group('u-c', '+#% to Cold Resistance', { tier: 4, roll: 30 }),
    group('u-d', '+#% to Lightning Resistance', { tier: 3, roll: 30 })
  ];
  const item = {
    game: 'poe1',
    rarity: 'unique',
    name: 'Test Metadata-less Unique',
    itemClass: 'Rings'
  };
  assert.deepEqual(
    new Set(selectUniqueDefaultIds(groups, item)),
    new Set(['u-a', 'u-b', 'u-c', 'u-d'])
  );
});

test('movement speed pseudo defaults on except when its only source is implicit', () => {
  const item = { itemClass: 'Boots', baseType: 'Expert Vaal Greaves', rarity: 'rare', game: 'poe2' };
  const movement = (mods) => ({
    id: 'pseudo.pseudo_increased_movement_speed',
    key: 'pseudo.pseudo_increased_movement_speed',
    text: '#% increased Movement Speed',
    pseudo: true,
    mods
  });
  assert.equal(
    selectRareDefaultIds([movement([{ type: 'explicit' }])], item).includes(
      'pseudo.pseudo_increased_movement_speed'
    ),
    true
  );
  assert.equal(
    selectRareDefaultIds([movement([{ type: 'implicit' }])], item).includes(
      'pseudo.pseudo_increased_movement_speed'
    ),
    false
  );
  assert.equal(
    selectRareDefaultIds(
      [movement([{ type: 'implicit' }, { type: 'explicit' }])],
      item
    ).includes('pseudo.pseudo_increased_movement_speed'),
    true
  );
});

test('PoE2 active pseudo preset keeps pseudo, optionized, valuable explicit and max-level skill rows enabled', () => {
  const item = { itemClass: 'Rings', baseType: 'Iron Ring', rarity: 'rare', game: 'poe2' };
  const groups = [
    group('explicit-tier2', '+# to maximum Life', { tier: 2, roll: 50 }),
    {
      ...group('pseudo.pseudo_total_life', '+# total maximum Life', {
        roll: 50,
        mods: [{ type: 'explicit' }]
      }),
      pseudo: true
    },
    {
      id: 'enchant.stat_option|42',
      key: 'enchant.stat_option|42',
      text: 'Allocates Something',
      roll: 1,
      mods: [{ type: 'enchant', label: 'enchant' }]
    },
    group('skill.chaosbolt', 'Grants Skill: Level 20 Chaos Bolt', {
      roll: 20,
      mods: [{ type: 'skill' }]
    }),
    group('skill.low', 'Grants Skill: Level 12 Chaos Bolt', {
      roll: 12,
      mods: [{ type: 'skill' }]
    })
  ];
  const selected = new Set(selectRareDefaultIds(groups, item));
  assert.equal(selected.has('explicit-tier2'), true);
  assert.equal(selected.has('pseudo.pseudo_total_life'), true);
  assert.equal(selected.has('enchant.stat_option|42'), true);
  assert.equal(selected.has('skill.chaosbolt'), true);
  assert.equal(selected.has('skill.low'), false);
});

test('PoE2 pseudo-preset defaults tick socketed rune and soul-core rows', () => {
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
  const selected = new Set(selectPoe2PseudoDefaultIds(groups, item));
  assert.equal(selected.has('rune-greater'), true);
  assert.equal(selected.has('soul-core'), true);
  assert.equal(selected.has('rune-low'), true);
});

test('PoE2 pseudo-preset defaults leave raw local and global explicit rows unticked', () => {
  const groups = [
    group('inc-es', '#% increased Energy Shield', {
      tier: 2,
      roll: 35,
      bounds: { min: 33, max: 38 }
    }),
    group('flat-es', '# to maximum Energy Shield (Local)', {
      tier: 1,
      roll: 61,
      bounds: { min: 61, max: 73 }
    }),
    group('rune-es', '#% increased Armour, Evasion and Energy Shield', {
      roll: 20,
      runeInfo: { name: 'Greater Xoph Rune', tier: 'greater' },
      mods: [{ type: 'rune', label: 'rune' }]
    }),
    group('life', '# to maximum Life', {
      tier: 2,
      roll: 37,
      bounds: { min: 33, max: 41 }
    }),
    group('chaos', '#% to Chaos Resistance', {
      tier: 1,
      roll: 25,
      bounds: { min: 24, max: 27 }
    })
  ];
  const helmet = {
    itemClass: 'Helmets',
    baseType: 'Ancestral Tiara',
    rarity: 'rare',
    defences: { energyShield: 388 }
  };
  const selected = new Set(selectRareDefaultIds(groups, helmet));
  assert.equal(selected.has('inc-es'), false, 'local increased Energy Shield is covered by the property');
  assert.equal(selected.has('flat-es'), false, 'local flat Energy Shield is covered by the property');
  assert.equal(selected.has('rune-es'), false, 'a local defence rune is covered by the property');
  assert.equal(selected.has('life'), true);
  assert.equal(selected.has('chaos'), true);

  // The same increased Energy Shield roll is a global, price-relevant stat on
  // jewellery (no defence property row), so it stays eligible there.
  const ring = {
    itemClass: 'Rings',
    baseType: 'Sapphire Ring',
    rarity: 'rare',
    defences: {}
  };
  assert.equal(
    new Set(selectRareDefaultIds([groups[0]], ring)).has('inc-es'),
    false
  );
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

const byPropertyId = (rows) => Object.fromEntries(rows.map((row) => [row.id, row]));

test('rare weapon summary properties start 5% below the printed roll, rounded down, with no automatic max', () => {
  const rows = propertyFilterRows({
    rarity: 'rare',
    itemClass: 'Wands',
    weapon: { dps: 117.9, pdps: 223.04, edps: 45.5, aps: 1.8, crit: 10 }
  });
  const byId = byPropertyId(rows);
  assert.equal(byId['weapon.dps'].min, 112, '117.9 * 0.95 floors to 112');
  assert.equal(byId['weapon.pdps'].min, 211, '223.04 * 0.95 floors to 211');
  assert.equal(byId['weapon.edps'].min, 43, '45.5 * 0.95 floors to 43');
  assert.equal(byId['weapon.aps'].min, 1.7, '1.8 * 0.95 floors to one decimal');
  assert.equal(byId['weapon.crit'].min, 9.5, '10 * 0.95 floors to one decimal');
  for (const id of ['weapon.dps', 'weapon.pdps', 'weapon.edps', 'weapon.aps', 'weapon.crit']) {
    assert.equal(byId[id].max, null, `${id} has no automatic maximum`);
    assert.equal(byId[id].step, 0.01, `${id} keeps its 0.01 step`);
  }

  const rates = byPropertyId(
    propertyFilterRows({ rarity: 'rare', itemClass: 'Wands', weapon: { aps: 1.36 } })
  );
  assert.equal(rates['weapon.aps'].min, 1.2, '1.36 * 0.95 floors to one decimal');
});

test('PoE1 rare summary properties use 5% floor while unique weapon rows keep their existing margins', () => {
  const weapon = { dps: 117.9, pdps: 223.04, edps: 45.5, aps: 1.36, crit: 10 };
  const defences = { armour: 112, evasion: 98, energyShield: 40, ward: 20, block: 30 };
  const rare = byPropertyId(
    propertyFilterRows({ rarity: 'rare', game: 'poe1', itemClass: 'Body Armours', weapon, defences })
  );
  const unique = byPropertyId(
    propertyFilterRows({ rarity: 'unique', game: 'poe1', itemClass: 'Body Armours', weapon, defences })
  );
  const weaponIds = ['weapon.dps', 'weapon.pdps', 'weapon.edps', 'weapon.aps', 'weapon.crit'];
  assert.deepEqual(weaponIds.map((id) => rare[id].min), [112, 211, 43, 1.2, 9.5]);
  assert.deepEqual(weaponIds.map((id) => unique[id].min), [110, 207, 42, 1.3, 9.3]);
  for (const id of weaponIds) {
    assert.equal(unique[id].max, null, `${id} unique max stays blank`);
  }
  for (const id of ['armour.ar', 'armour.ev', 'armour.es', 'armour.ward', 'armour.block']) {
    assert.equal(unique[id].min, rare[id].min, `${id} unique 5% margin matches the rare default`);
    assert.equal(unique[id].max, null, `${id} unique max stays blank`);
  }
  assert.deepEqual(
    ['armour.ar', 'armour.ev', 'armour.es', 'armour.ward', 'armour.block'].map((id) => unique[id].min),
    [106, 93, 38, 19, 29],
    '112/98/40/20/30 at 5% headroom'
  );
});

test('corrupted unique property rows stay at the printed value with no headroom', () => {
  const weapon = { dps: 117.9, pdps: 223.04, edps: 45.5, aps: 1.8, crit: 10 };
  const defences = { armour: 112, evasion: 98, energyShield: 40, ward: 20, block: 30 };
  const corrupted = byPropertyId(
    propertyFilterRows({
      rarity: 'unique',
      corrupted: true,
      itemClass: 'Body Armours',
      weapon,
      defences
    })
  );
  assert.deepEqual(
    ['armour.ar', 'armour.ev', 'armour.es', 'armour.ward', 'armour.block'].map((id) => corrupted[id].min),
    [112, 98, 40, 20, 30]
  );
  assert.equal(corrupted['weapon.dps'].min, 117.9);
  assert.equal(corrupted['weapon.pdps'].min, 223.04);
  assert.equal(corrupted['weapon.edps'].min, 45.5);
  assert.equal(corrupted['weapon.aps'].min, 1.8);
  assert.equal(corrupted['weapon.crit'].min, 10);
  for (const id of ['armour.ar', 'armour.ev', 'weapon.dps', 'weapon.aps']) {
    assert.equal(corrupted[id].max, null, `${id} has no automatic max`);
  }
});

test('user property overrides always win over the headroom defaults', () => {
  const byId = byPropertyId(
    propertyFilterRows(
      {
        rarity: 'unique',
        itemClass: 'Body Armours',
        weapon: { dps: 117.9, aps: 1.8 },
        defences: { armour: 112 }
      },
      {
        mins: { 'weapon.dps': 115, 'armour.ar': 100 },
        maxs: { 'weapon.aps': 2.5, 'armour.ar': 130 }
      }
    )
  );
  assert.equal(byId['weapon.dps'].min, 115);
  assert.equal(byId['weapon.aps'].min, 1.7, 'untouched rows keep their default');
  assert.equal(byId['weapon.aps'].max, 2.5);
  assert.equal(byId['armour.ar'].min, 100);
  assert.equal(byId['armour.ar'].max, 130);
});

test('inferred unique property bounds clamp the 5% headroom to [band floor, roll] with no auto max', () => {
  const item = { rarity: 'unique', itemClass: 'Gloves', mods: [] };
  const filter = (roll) => [
    {
      id: 'armour.ev',
      text: 'Evasion Rating',
      property: true,
      roll,
      min: Math.round(roll * 0.95),
      max: null
    }
  ];
  const listings = (values) =>
    values.map((value) => ({
      item: { properties: [{ name: 'Evasion Rating', values: [[String(value), 0]] }] }
    }));

  // Inferred band 97-120: the 5% headroom (95) is clamped up to the band floor (97).
  let filters = filter(100);
  augmentUniquePropertyBounds(filters, listings([97, 120]), {}, {}, 0, item);
  assert.equal(filters[0].min, 97);
  assert.equal(filters[0].max, null);
  assert.deepEqual(filters[0].bounds, { roll: 100, min: 97, max: 120 });

  // Inferred band 90-120: the headroom (95) stays inside [90, 100].
  filters = filter(100);
  augmentUniquePropertyBounds(filters, listings([90, 120]), {}, {}, 0, item);
  assert.equal(filters[0].min, 95);
  assert.equal(filters[0].max, null);

  // User-edited values are never replaced by the inferred band.
  filters = [{ ...filter(100)[0], min: 99, max: 130 }];
  augmentUniquePropertyBounds(
    filters,
    listings([97, 120]),
    { 'armour.ev': 99 },
    { 'armour.ev': 130 },
    0,
    item
  );
  assert.equal(filters[0].min, 99);
  assert.equal(filters[0].max, 130);

  // Rares keep the inferred band floor and maximum.
  filters = filter(100);
  augmentUniquePropertyBounds(filters, listings([97, 120]), {}, {}, 0, {
    rarity: 'rare',
    itemClass: 'Gloves',
    mods: []
  });
  assert.equal(filters[0].min, 97);
  assert.equal(filters[0].max, 120);

  // A corrupted unique's printed defence stays exact even if this path is reached.
  filters = [{ ...filter(112)[0], min: 112 }];
  augmentUniquePropertyBounds(filters, listings([90, 130]), {}, {}, 0, {
    rarity: 'unique',
    corrupted: true,
    itemClass: 'Gloves',
    mods: []
  });
  assert.equal(filters[0].min, 112);
  assert.equal(filters[0].max, null);

  // Mod-range branch: mod band 50-60 on a 90 total infers 90-100; headroom 86 clamps to 90.
  const modItem = {
    rarity: 'unique',
    itemClass: 'Body Armours',
    mods: [{ text: '+50 to maximum Energy Shield', values: [50], bounds: { min: 50, max: 60 } }]
  };
  filters = [
    { id: 'armour.es', text: 'Energy Shield', property: true, roll: 90, min: 87, max: null }
  ];
  augmentUniquePropertyBounds(filters, [], {}, {}, 0, modItem);
  assert.equal(filters[0].min, 90);
  assert.equal(filters[0].max, null);
  assert.deepEqual(filters[0].bounds, { roll: 90, min: 90, max: 100 });
});

test('valuable-roll defaults include Tier 5-or-better DoT rolls and tier-gated flat added damage', () => {
  const ring = { itemClass: 'Rings', baseType: 'Iron Ring', rarity: 'rare', game: 'poe2' };
  const ringGroups = [
    group('dot-multiplier', '#% to Damage over Time Multiplier', { tier: 4, roll: 12 }),
    group('increased-dot', '#% increased Damage over Time', { tier: 5, roll: 10 }),
    group('burning', '#% increased Burning Damage', { tier: 6, roll: 20 }),
    group('poison', '#% increased Poison Damage', { tier: 8, roll: 20 })
  ];
  const selected = new Set(selectPoe2PseudoDefaultIds(ringGroups, ring));
  for (const id of ['dot-multiplier', 'increased-dot']) {
    assert.equal(selected.has(id), true, `${id} is a valuable DoT roll at Tier 5 or better`);
  }
  for (const id of ['burning', 'poison']) {
    assert.equal(selected.has(id), false, `${id} is below the Tier 5 cutoff`);
  }
  const armour = { itemClass: 'Helmets', baseType: 'Ancestral Tiara', rarity: 'rare', game: 'poe2' };
  const added = group('added-fire', 'Adds # to # Fire Damage', { tier: 8, roll: 15 });
  assert.equal(new Set(selectPoe2PseudoDefaultIds([added], armour)).has('added-fire'), false,
    'a Tier 8 added-damage row stays available but is not auto-ticked');
  assert.equal(new Set(selectPoe2PseudoDefaultIds([added], ring)).has('added-fire'), false,
    'the Tier 5-or-better rule applies to added damage on rings too');
  const topAdded = group('added-fire-t5', 'Adds # to # Fire Damage', { tier: 5, roll: 15 });
  assert.equal(new Set(selectPoe2PseudoDefaultIds([topAdded], armour)).has('added-fire-t5'), true,
    'Tier 5 added damage is default-ticked on armour');
});

test('reservation modifiers are always default-ticked, including low tiers and fractured rows', () => {
  const ring = { itemClass: 'Rings', baseType: 'Topaz Ring', rarity: 'rare', game: 'poe2' };
  const reservation = group(
    'reservation.skills',
    '#% increased Reservation Efficiency of Skills',
    { tier: 8, roll: 6, bounds: { min: 5, max: 10 } }
  );
  const spirit = group(
    'reservation.spirit',
    '#% increased Spirit Reservation Efficiency of Skills',
    { tier: 8, roll: 9, bounds: { min: 5, max: 12 } }
  );
  const meta = group(
    'reservation.meta',
    'Meta Skills have #% increased Reservation Efficiency',
    { tier: 8, roll: 12 }
  );
  const fractured = group(
    'fractured.stat_2587176568',
    '#% increased Reservation Efficiency of Skills',
    {
      tier: 1,
      roll: 6,
      bounds: { min: 5, max: 10 },
      mods: [{ type: 'fractured', label: 'fractured' }]
    }
  );
  const selected = new Set(selectPoe2PseudoDefaultIds(
    [reservation, spirit, meta, fractured],
    ring
  ));
  for (const id of ['reservation.skills', 'reservation.spirit', 'reservation.meta']) {
    assert.equal(selected.has(id), true, `${id} is a reservation modifier and must be ticked regardless of tier`);
  }
  assert.equal(selected.has('fractured.stat_2587176568'), true, 'fractured reservation rows are eligible too');

  // The exception is only for reservation modifiers, not free rein for all
  // other low-tier explicit rows.
  const unrelatedLowTier = group('low.armour', '#% increased Armour', { tier: 8, roll: 20 });
  assert.equal(
    new Set(selectPoe2PseudoDefaultIds([unrelatedLowTier], ring)).has('low.armour'),
    false
  );
});
