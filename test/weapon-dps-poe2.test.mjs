import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseItem } = require('../src/main/trade/item-parser.js');
const { applyPoe2TradeQualityDps, priceCheck } = require('../src/main/trade/client.js');

const DUSK_HORN = `Item Class: Bows
Rarity: Rare
Dusk Horn
Warmonger Bow
--------
Physical Damage: 171-257 (augmented)
Lightning Damage: 7-193 (lightning)
Critical Hit Chance: 7.30% (augmented)
Attacks per Second: 1.35 (augmented)
--------
Requires: Level 77 (unmet), 163 (unmet) Dex
--------
Sockets: S S 
--------
Item Level: 80
--------
36% increased Physical Damage (rune)
--------
{ Prefix Modifier "Electrocuting" (Tier: 2) — Damage, Elemental, Lightning, Attack }
Adds 7(1-10) to 193(157-196) Lightning Damage
{ Prefix Modifier "Flaring" (Tier: 1) — Damage, Physical, Attack }
Adds 33(26-39) to 50(44-66) Physical Damage
{ Prefix Modifier "Conqueror's" (Tier: 3) — Damage, Physical, Attack }
56(55-64)% increased Physical Damage
+127(124-149) to Accuracy Rating
{ Suffix Modifier "of the Marksman" (Tier: 2) }
+3 to Level of all Projectile Skills
{ Desecrated Suffix Modifier "of Ulaman" (Tier: 1) }
12(8-13)% increased Attack Speed
12(8-13)% increased Attack Speed while your Companion is in your Presence
{ Crafted Suffix Modifier "of Calamity" (Tier: 3) — Attack, Critical }
46(37-46)% increased Critical Hit Chance
--------
Note: ~b/o 23 divine`;

test("PoE2 weapon DPS matches GGG's trade2 summary for Dusk Horn", () => {
  const parsed = parseItem(DUSK_HORN, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.weapon.aps, 1.35);
  assert.equal(parsed.item.weapon.crit, 7.3);
  // The parser keeps the current-quality range; the trade filter uses Q20.
  assert.equal(parsed.item.weapon.pdps, 288.9);
  applyPoe2TradeQualityDps(parsed.item, { damage_min: 56, damage_max: 84 });
  // GGG's trade2 extended values for this listing: 346.95 / 135 / 481.95.
  assert.equal(parsed.item.weapon.pdps, 346.95);
  assert.equal(parsed.item.weapon.edps, 135);
  assert.equal(parsed.item.weapon.dps, 481.95);
});

test('a 20% quality PoE2 weapon is not quality-normalised twice', () => {
  const parsed = parseItem(
    `Item Class: Bows
Rarity: Rare
Hate Siege
Warmonger Bow
--------
Quality: +20%
Physical Damage: 111-170
Fire Damage: 24-35
Critical Hit Chance: 5.00%
Attacks per Second: 1.20
--------
Item Level: 70
--------
49% increased Physical Damage
Adds 6 to 11 Physical Damage
Adds 24 to 35 Fire Damage`,
    { game: 'poe2' }
  );
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.quality, 20);
  assert.equal(parsed.item.weapon.pdps, 168.6);
  assert.equal(parsed.item.weapon.edps, 35.4);
  assert.equal(parsed.item.weapon.dps, 204);
  applyPoe2TradeQualityDps(parsed.item, { damage_min: 56, damage_max: 84 });
  assert.equal(parsed.item.weapon.pdps, 168.6);
  assert.equal(parsed.item.weapon.dps, 204);
});

test('unticking a rare weapon rune rebuilds physical and total DPS without its 36% increased Physical Damage', async () => {
  const check = (enabledIds) => priceCheck({
    itemText: DUSK_HORN,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    ...(enabledIds ? { enabledIds } : {}),
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  const result = await check();
  const byId = (filters) => Object.fromEntries(filters.map((filter) => [filter.id, filter]));
  const rune = result.filters.find((filter) => filter.runeName === 'Perfect Iron Rune');
  assert.ok(rune, 'the socketed rune must stay visible beside the weapon DPS property rows');
  assert.equal(rune.label, 'rune');
  assert.equal(rune.display, '36% increased Physical Damage');
  assert.equal(rune.enabled, true, 'a contributing socketed rune starts ticked');
  const withRune = byId(result.filters);
  assert.equal(Math.round(withRune['weapon.pdps'].roll * 100) / 100, 346.68);
  assert.equal(Math.round(withRune['weapon.dps'].roll * 100) / 100, 481.68);
  assert.equal(withRune['weapon.edps'].roll, 135);

  const withoutRune = await check(
    result.filters
      .filter((filter) => filter.enabled && filter !== rune)
      .map((filter) => filter.key || filter.id)
  );
  const off = byId(withoutRune.filters);
  assert.equal(off[rune.id].enabled, false);
  assert.equal(Math.round(off['weapon.pdps'].roll * 100) / 100, 281.68);
  assert.equal(Math.round(off['weapon.dps'].roll * 100) / 100, 416.68);
  assert.equal(off['weapon.edps'].roll, 135, 'the elemental part of the weapon is untouched');
});
