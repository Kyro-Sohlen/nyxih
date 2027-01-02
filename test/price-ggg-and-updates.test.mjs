import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { priceCheck } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');
const { getEngine } = require('../src/main/data/matrix/engine.js');
const {
  render: renderPrice,
  listingsChipText
} = await import('../src/renderer/js/views/price.js');

const OBSIDIAN_DAGGER = `Item Class: Daggers
Rarity: Rare
Test Dagger
Obsidian Dagger
--------
Physical Damage: 20-44
Critical Hit Chance: 18.24%
Attacks per Second: 1.80
--------
Requires: Level 33, 39 Dex, 29 Int
--------
Item Level: 42
--------
Ambushing Hits with this weapon inflict Bleeding
--------
Adds 10 to 15 Physical Damage
`;

test('Obsidian Dagger base implicit is treated as base-guaranteed, not unfilterable', async () => {
  const result = await priceCheck({
    itemText: OBSIDIAN_DAGGER,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(result.ok, true);
  assert.equal(result.previewOnly, true);
  assert.equal(result.exactBase, false);
  assert.equal(result.category, 'weapon.dagger');
  assert.equal(result.raritySelection, 'nonunique');
  assert.equal(result.baseImplicit, 'Ambushing Hits with this weapon inflict Bleeding');
  assert.equal(result.baseImplicitBase, 'Obsidian Dagger');
  assert.deepEqual(result.unmatched, []);
  assert.equal(result.item?.specialBase, true);
  assert.equal(result.item?.baseImplicit, 'Ambushing Hits with this weapon inflict Bleeding');
});

test('magic affixed weapon resolves its base before base implicit and local/global crit twins', async () => {
  // Real magic-item copy shape: the name line is "Wicked Obsidian Dagger of
  // Menace" with NO separate base-type line. The base must be resolved before
  // base implicits and identical stat twins are classified.
  const result = await priceCheck({
    itemText: `Item Class: Daggers
Rarity: Magic
Wicked Obsidian Dagger of Menace
--------
Physical Damage: 17-49
Critical Hit Chance: 18.40%
Attacks per Second: 1.80
--------
Requires: Level 33, 39 Dex, 29 Int
--------
Item Level: 37
--------
{ Implicit Modifier — Damage, Physical, Attack }
Ambushing Hits with this Weapon inflict Bleeding
--------
{ Prefix Modifier "Wicked" (Tier: 6) — Damage, Physical, Attack }
69(65-84)% increased Physical Damage
{ Suffix Modifier "of Menace" (Tier: 6) — Critical }
15(10-16)% increased Critical Hit Chance
`,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(result.ok, true);
  assert.equal(result.item?.baseType, 'Obsidian Dagger');
  assert.equal(result.exactBase, false);
  assert.equal(result.category, 'weapon.dagger');
  assert.equal(result.raritySelection, 'nonunique');
  assert.equal(result.baseImplicit, 'Ambushing Hits with this weapon inflict Bleeding');
  assert.deepEqual(result.unmatched, []);
  const crit = result.filters.find((filter) =>
    /increased Critical Hit Chance/i.test(filter.display || '')
  );
  assert.ok(crit, 'the 15% increased Critical Hit Chance suffix resolves');
  assert.equal(crit.id, 'explicit.stat_2375316951', 'local weapon crit stat, not the global twin');
  assert.equal(crit.min, 13, 'EE2 pseudo preset: floor(15 * 0.9)');
  assert.equal(crit.enabled, true, 'attack-weapon crit summary is checked and its contributing local crit affix is included');
  // Attack weapons now start with every offensive property ticked. The actual
  // increased Physical Damage roll remains visible and is included as a
  // contributor to the checked Phys. DPS summary.
  const rawPhysical = result.filters.find((filter) => filter.id === 'explicit.stat_1509134228');
  assert.ok(rawPhysical, 'the actual physical-damage affix is not consumed by the DPS property');
  assert.equal(rawPhysical.enabled, true, 'the raw physical affix is checked because it feeds the checked Phys. DPS');
  assert.equal(rawPhysical.min, 65);
  const pdps = result.filters.find((filter) => filter.id === 'weapon.pdps');
  assert.equal(pdps?.enabled, true, 'attack daggers tick Phys. DPS even though the old category allow-list omitted them');
  assert.equal(pdps?.roll, 71.28, 'physical DPS with EE2 20% quality scaling');
  assert.equal(pdps?.min, 69);
  assert.equal(
    result.filters.find((filter) => filter.id === 'weapon.dps'),
    undefined,
    'a pure-physical dagger has no Total DPS row'
  );
  for (const id of ['weapon.aps', 'weapon.crit']) {
    assert.equal(result.filters.find((filter) => filter.id === id)?.enabled, true, id);
  }
});

test('multi-line Vaal base implicit stays reported and out of unmatched under the EE2 pseudo preset', async () => {
  const result = await priceCheck({
    itemText: `Item Class: Daggers
Rarity: Rare
Test Dagger
Bloodletting Dagger
--------
Physical Damage: 20-44
Critical Hit Chance: 18.24%
Attacks per Second: 1.80
--------
Requires: Level 33, 39 Dex, 29 Int
--------
Item Level: 42
--------
Ambushing Hits with this Weapon inflict Corrupted Blood on Hit equal to 30% of Damage dealt
--------
Adds 10 to 15 Physical Damage
`,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(result.ok, true);
  assert.equal(result.exactBase, false);
  assert.equal(result.category, 'weapon.dagger');
  assert.match(result.baseImplicit, /Corrupted Blood/);
  assert.equal(result.baseImplicitBase, 'Bloodletting Dagger');
  assert.deepEqual(result.unmatched, []);
});

const RARE_TRAP = (name, implicits = 'Grants Skill: Shrapnel Trap') => `Item Class: Traps
Rarity: Rare
${name}
--------
Physical Damage: 6-9
Critical Hit Chance: 10.00%
Attacks per Second: 1.56
--------
Requires: Level 1
--------
Item Level: 20
--------
${implicits}
--------
Adds 6(5-8) to 14(9-14) Physical Damage
+2 to Level of all Trap Skills
`;

const RARE_WEAPON = (cls, name, implicits) => `Item Class: ${cls}
Rarity: Rare
${name}
--------
Physical Damage: 10-20
Critical Hit Chance: 5.00%
Attacks per Second: 1.20
--------
Requires: Level 1
--------
Item Level: 20
--------
${implicits}
--------
+10 to maximum Life
`;

test('base grants (shared and base-specific) stay on the category under the EE2 pseudo preset', async () => {
  const cacheDir = process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined;
  const preview = (itemText) =>
    priceCheck({
      itemText,
      league: 'Conquerors of Wraeclast',
      game: 'poe2',
      previewOnly: true,
      cacheDir
    });

  // All 22 Trap bases share "Grants Skill: Shrapnel Trap", so Basket Trap must
  // search the Trap category and keep the granted skill visible.
  const basket = await preview(RARE_TRAP('Basket Trap'));
  assert.equal(basket.ok, true);
  assert.equal(basket.exactBase, false);
  assert.equal(basket.category, 'weapon.trap');
  assert.equal(basket.baseImplicit, '');
  assert.deepEqual(basket.item.grantedSkills, [{ name: 'Shrapnel Trap', level: null }]);
  assert.deepEqual(basket.unmatched, []);
  const body = buildQuery(basket.item, basket.filters, {
    category: basket.category,
    exactBase: false,
    game: 'poe2'
  });
  assert.equal(body.query.type, undefined);
  assert.equal(body.query.filters.type_filters.filters.category.option, 'weapon.trap');

  // The same base still can be pinned explicitly.
  const pinned = await priceCheck({
    itemText: RARE_TRAP('Basket Trap'),
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    exactBase: true,
    cacheDir
  });
  assert.equal(pinned.exactBase, true);
  assert.equal(pinned.category, 'weapon.trap');

  // Other class-wide grants (every shield grants Raise Shield, spears grant
  // Spear Throw, most one-hand swords grant Parry) behave the same way.
  const shield = await preview(
    RARE_WEAPON('Tower Shields', 'Splintered Tower Shield', 'Grants Skill: Raise Shield')
  );
  assert.equal(shield.exactBase, false);
  const spear = await preview(RARE_WEAPON('Spears', 'Hunting Spear', 'Grants Skill: Spear Throw'));
  assert.equal(spear.exactBase, false);
  const shortsword = await preview(
    RARE_WEAPON('One Hand Swords', 'Sanctuary Sword', 'Grants Skill: Parry')
  );
  assert.equal(shortsword.exactBase, false);

  // The EE2 pseudo preset leaves even base-specific grants on the category
  // (Parrying Dagger is the only dagger granting Parry; Withered Wand grants
  // Chaos Bolt). Exact base stays available as the explicit option exercised
  // above.
  const parrying = await preview(RARE_WEAPON('Daggers', 'Parrying Dagger', 'Grants Skill: Parry'));
  assert.equal(parrying.exactBase, false);
  assert.equal(parrying.category, 'weapon.dagger');
  const wand = await preview(
    RARE_WEAPON('Wands', 'Withered Wand', 'Grants Skill: Level 20 Chaos Bolt')
  );
  assert.equal(wand.exactBase, false);
  assert.equal(wand.category, 'weapon.wand');

  // Engine data behind the decision: 22/22 traps share the Shrapnel Trap grant.
  const engine = getEngine('poe2');
  assert.deepEqual(engine.baseImplicitShare('Basket Trap', 'Grants Skill: Shrapnel Trap'), {
    total: 22,
    matching: 22
  });
  const wandGrant = engine.baseImplicitShare('Withered Wand', 'Grants Skill: Level (1-20) Chaos Bolt');
  assert.equal(wandGrant.total, 17);
  assert.ok(wandGrant.matching > 0 && wandGrant.matching / wandGrant.total < 0.75);
});

test('price body stays compact with one base-implicit row after the rune mod', () => {
  const html = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    trade: {
      ok: true,
      game: 'poe2',
      league: 'Conquerors of Wraeclast',
      total: 3,
      listings: [],
      unmatched: [],
      baseImplicit: 'Ambushing Hits with this weapon inflict Bleeding',
      baseImplicitBase: 'Obsidian Dagger',
      exactBase: true,
      importantBase: true,
      rarityFilterable: true,
      maxIlvlFilterable: true,
      item: {
        game: 'poe2',
        itemClass: 'Daggers',
        rarity: 'rare',
        name: 'Doom Bite',
        baseType: 'Obsidian Dagger',
        typeLine: 'Obsidian Dagger',
        itemLevel: 33,
        weapon: { physical: [[34, 53]], elemental: [[9, 14]], chaos: [], aps: 2.09, crit: 16 },
        rawText: `Item Class: Daggers
Rarity: Rare
Doom Bite
Obsidian Dagger
--------
Physical Damage: 34-53
Cold Damage: 9-14
Critical Hit Chance: 16.00%
Attacks per Second: 2.09
--------
Requires: Level 33, 39 Dex, 29 Int
--------
Item Level: 33
`
      },
      filters: [
        {
          id: 'rune.stat_1509134228',
          label: 'rune',
          type: 'rune',
          property: false,
          display: '16% increased Physical Damage',
          text: '#% increased Physical Damage',
          min: 14,
          tier: 1,
          bounds: { roll: 16, min: 14, max: 16 },
          enabled: true
        },
        {
          id: 'explicit.stat_1509134228',
          label: 'explicit',
          type: 'explicit',
          property: false,
          display: '19% increased Physical Damage',
          text: '#% increased Physical Damage',
          min: 17,
          enabled: true
        },
        {
          id: 'desecrated.stat_fire',
          label: 'desecrated',
          type: 'desecrated',
          property: false,
          display: 'Adds 39 to 68 Fire Damage',
          text: 'Adds # to # Fire Damage',
          min: 39,
          enabled: true
        },
        {
          id: 'pseudo.pseudo_total_elemental_resistance',
          label: 'implicit',
          type: 'implicit',
          implicit: true,
          pseudo: true,
          pseudoCount: 1,
          pseudoAggregated: false,
          property: false,
          display: '+22% to Cold Resistance',
          text: '+#% total Elemental Resistance',
          min: 19,
          enabled: true
        }
      ]
    }
  });

  // One base implicit row, no duplicate callout boxes.
  assert.equal((html.match(/price-base-implicit-row/g) || []).length, 1);
  assert.doesNotMatch(html, /base-implicit-block|class="base-implicit"/);
  // The main body keeps the compact Nyxih item header + filter controls; it is
  // NOT a GGG card (only the expanded listing uses the GGG item tooltip).
  assert.doesNotMatch(html, /price-item-ggg|price-item-head|price-ggg-list|price-ggg-card/);
  // The item name lives in the window header; the card header carries the
  // rarity and maximum-item-level controls instead of repeating the name.
  assert.match(html, /class="inline-ilvl inline-rarity /);
  assert.match(html, /data-action="rarity-filter"/);
  assert.match(html, /data-action="max-ilvl-filter"/);
  assert.match(html, /class="[^"]*item-subtitle[^"]*"/);
  assert.match(html, /price-exact-base-row/);
  assert.match(html, /Exact base only: Obsidian Dagger/);
  assert.equal((html.match(/data-action="exact-base" aria-pressed="true"/g) || []).length, 2);
  assert.match(html, /data-filter="rune\.stat_1509134228"/);
  // The base implicit row is a normal checkbox tied to Exact base, grey (not
  // implicit purple), and no longer a locked static check.
  assert.match(html, /class="check" data-action="exact-base" aria-pressed="true" aria-label="Toggle exact base \(base implicit\)"/);
  assert.doesNotMatch(html, /check-static/);
  // Rune rows are light blue R1 and never get the perfect-roll "!" marker.
  assert.match(html, /tier-rune[^>]*>R1</);
  const runeRow = html.slice(html.indexOf('stat-row-rune'), html.indexOf('price-base-implicit-sep'));
  assert.doesNotMatch(runeRow, /stat-perfect/);
  // A single cold-resistance implicit searches the pseudo trade family but is
  // shown as its real printed modifier, not as a pseudo total.
  const singleResRow = html.split('<div class="stat-row').find((part) =>
    part.includes('data-filter="pseudo.pseudo_total_elemental_resistance"')
  ) || '';
  assert.match(singleResRow, /stat-row-implicit/);
  assert.match(singleResRow, /\+22% to Cold Resistance/);
  assert.doesNotMatch(singleResRow, /stat-row-pseudo/);
  assert.doesNotMatch(singleResRow, />pseudo<\/span>/);
  assert.doesNotMatch(singleResRow, /total Elemental Resistance/);
  assert.match(html, /data-filter="pseudo\.pseudo_total_elemental_resistance" aria-pressed="true"/);

  // Base implicit sits in the mod list after the rune mod, before explicit mods,
  // with a divider; desecrated mods carry the Abyss gradient class.
  const runeIndex = html.indexOf('16% increased Physical Damage');
  const baseIndex = html.indexOf('Ambushing Hits with this weapon inflict Bleeding');
  const explicitIndex = html.indexOf('19% increased Physical Damage');
  assert.ok(runeIndex >= 0 && baseIndex > runeIndex && explicitIndex > baseIndex);
  assert.match(html, /price-base-implicit-sep[\s\S]*?price-base-implicit-row/);
  assert.match(html, /stat-row-desecrated/);
});

test('normal listings keep a fixed 10-row list with 20 rows and no Load more control', () => {
  const fixtures = JSON.parse(
    fs.readFileSync(new URL('./fixtures/price-result-basket-trap.json', import.meta.url), 'utf8')
  );
  const item = {
    game: 'poe2',
    itemClass: 'Traps',
    rarity: 'rare',
    name: 'Basket Trap',
    baseType: 'Basket Trap',
    typeLine: 'Basket Trap',
    itemLevel: 20
  };
  const trade = {
    ok: true,
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    item,
    filters: [],
    unmatched: [],
    listings: [],
    total: null,
    canLoadMore: false,
    previewOnly: false
  };
  const ctx = {
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: true,
    openListings: new Set(),
    tradeStatus: 'idle',
    fetchingPrices: true
  };

  // Before prices: the LISTINGS card reserves the fixed ten-row area and the
  // commerce row, with the loading row at the top and no Load more row.
  const previewHtml = renderPrice({ ...ctx, trade });
  assert.match(previewHtml, /class="card listings-card"/);
  assert.match(previewHtml, /class="listing-list"><div class="loading-row">/);
  assert.match(previewHtml, /Fetching live listings…/);
  assert.match(previewHtml, /commerce-row-reserve/);
  assert.doesNotMatch(previewHtml, /listing-more-row/);
  assert.doesNotMatch(previewHtml, /data-action="load-more"/);

  // Two listings: same fixed card; rows sit at the top and empty space remains
  // below.
  const twoHtml = renderPrice({
    ...ctx,
    fetchingPrices: false,
    trade: {
      ...trade,
      total: 2,
      listings: fixtures.listings.slice(0, 2),
      canLoadMore: false,
      cached: true
    }
  });
  assert.match(twoHtml, /class="card listings-card"/);
  assert.doesNotMatch(twoHtml, /listing-more-row/);
  assert.doesNotMatch(twoHtml, /data-action="load-more"/);
  assert.match(twoHtml, /2 buyable now · cached/);
  assert.equal((twoHtml.match(/<article class="listing /g) || []).length, 2);

  // Twenty listings are fetched up front (Awakened-style first page). Even if
  // an older backend result still carries canLoadMore, the UI never renders a
  // Load more button or row; the fixed ten-row list scrolls through all 20.
  const twenty = Array.from({ length: 20 }, (_, index) => ({
    ...fixtures.listings[index % fixtures.listings.length],
    id: `twenty-${index}`
  }));
  const twentyHtml = renderPrice({
    ...ctx,
    fetchingPrices: false,
    trade: {
      ...trade,
      total: 40,
      listings: twenty,
      canLoadMore: true,
      nextListingCount: 10
    }
  });
  assert.match(twentyHtml, /class="card listings-card"/);
  assert.equal((twentyHtml.match(/<article class="listing /g) || []).length, 20);
  assert.doesNotMatch(twentyHtml, /data-action="load-more"|listing-more-row|Load more/);
  assert.match(twentyHtml, /class="chip" title="Official trade-site order">20 shown<\/span>/);
  assert.equal(listingsChipText(10, 'official'), '10 shown');
  assert.equal(listingsChipText(20, 'chaos-value'), '20 shown · chaos value');

  // Manual preview-only results stay auto-height (out of scope).
  const manualHtml = renderPrice({
    ...ctx,
    fetchingPrices: false,
    trade: { ...trade, previewOnly: true }
  });
  assert.doesNotMatch(manualHtml, /listings-card/);
  assert.doesNotMatch(manualHtml, /listing-more-row|data-action="load-more"/);
});

test('a cold-resist ring defaults to a checked pseudo total elemental resistance', async () => {
  const cacheDir = process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined;
  const ring = (base, implicit) => `Item Class: Rings
Rarity: Rare
Test Loop
${base}
--------
Requirements:
Level: 12
--------
Item Level: 12
--------
${implicit}
--------
Adds 1 to 13 Lightning Damage to Attacks
+8 to Strength
Gain 6 Life per Enemy Killed
+8 to Dexterity
`;
  const cold = await priceCheck({
    itemText: ring('Sapphire Ring', '+22% to Cold Resistance'),
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(cold.ok, true);
  const pseudo = cold.filters.find((filter) => filter.id === 'pseudo.pseudo_total_elemental_resistance');
  assert.ok(pseudo, 'cold-resist ring gets a pseudo total elemental resistance row');
  assert.equal(pseudo.pseudo, true);
  assert.equal(pseudo.pseudoAggregated, false, 'one printed resistance is not a pseudo aggregate');
  assert.equal(pseudo.enabled, true, 'pseudo resist is checked by default');
  assert.equal(pseudo.roll, 22);
  assert.equal(pseudo.display, '+22% to Cold Resistance');
  assert.equal(pseudo.min, 20, 'rare pseudo defaults use floor(22 × 0.95) = 20, without clamping up to the tier floor');
  assert.equal(pseudo.max, null);
  assert.equal(pseudo.pseudoCount, 1);
  for (const id of [
    'pseudo.pseudo_total_fire_resistance',
    'pseudo.pseudo_total_cold_resistance',
    'pseudo.pseudo_total_lightning_resistance',
    'pseudo.pseudo_total_all_elemental_resistances'
  ]) {
    assert.equal(
      cold.filters.some((filter) => filter.id === id),
      false,
      `EE2 hides the secondary resistance pseudo ${id}`
    );
  }
  assert.equal(
    cold.filters.some(
      (filter) => filter.id.startsWith('implicit.') && /Cold Resistance/i.test(filter.text || '')
    ),
    false,
    'the single cold implicit is folded into pseudos, not left as a raw stat'
  );
  // Flat added elemental damage is type-defining for attack builds, so this
  // low-tier explicit roll is also ticked in the active pseudo preset.
  assert.equal(
    cold.filters.some((filter) => filter.enabled && /Lightning Damage to Attacks/i.test(filter.display || '')),
    true
  );

  const chaos = await priceCheck({
    itemText: ring('Amethyst Ring', '+22% to Chaos Resistance'),
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(
    chaos.filters.some((filter) => filter.id === 'pseudo.pseudo_total_elemental_resistance'),
    false,
    'chaos resistance is not elemental resistance'
  );
});

test('single printed stats using pseudo search IDs look normal; only truly combined totals get a trailing pseudo word', async () => {
  const jade = await priceCheck({
    itemText: `Item Class: Amulets
Rarity: Rare
Doom Beads
Jade Amulet
--------
Requirements:
Level: 36
--------
Item Level: 61
--------
+10 to Dexterity
--------
10% increased maximum Energy Shield
+8 to maximum Energy Shield
+45 to Spirit
+21 to Strength
3.1(3.1-4) Life Regeneration per second`,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(jade.ok, true);
  const printedSingles = {
    'pseudo.pseudo_total_dexterity': '+10 to Dexterity',
    'pseudo.pseudo_increased_energy_shield': '10% increased maximum Energy Shield',
    'pseudo.pseudo_total_energy_shield': '+8 to maximum Energy Shield',
    'pseudo.pseudo_total_strength': '+21 to Strength'
  };
  for (const [id, printed] of Object.entries(printedSingles)) {
    const filter = jade.filters.find((entry) => entry.id === id);
    assert.equal(filter?.pseudo, true, 'the trade query still uses its pseudo stat family');
    assert.equal(filter.pseudoAggregated, false, 'one printed modifier is not an aggregate');
    assert.equal(filter.pseudoCount, 1);
    assert.equal(filter.display, printed, 'the user sees the original modifier wording');
    assert.doesNotMatch(filter.display, /^\+?\d+%? total/i);
  }
  const jadeHtml = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    trade: jade
  });
  for (const [id, printed] of Object.entries(printedSingles)) {
    const row = jadeHtml.split('<div class="stat-row').find((part) => part.includes(`data-filter="${id}"`)) || '';
    assert.ok(row.includes(printed), `${id} renders its printed modifier text`);
    assert.doesNotMatch(row, /stat-row-pseudo/, `${id} is not styled as pseudo`);
    assert.doesNotMatch(row, />pseudo<\/span>/, `${id} has no pseudo word in the window`);
  }

  // Two real resistance modifiers combine into a genuine pseudo total. Only
  // this row gets the suffix; it appears after the text, not before it.
  const combined = await priceCheck({
    itemText: `Item Class: Rings
Rarity: Rare
Test Loop
Sapphire Ring
--------
Item Level: 12
--------
+22% to Cold Resistance
+30% to Fire Resistance
--------
+8 to Strength
`,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  const total = combined.filters.find((filter) => filter.id === 'pseudo.pseudo_total_elemental_resistance');
  assert.ok(total);
  assert.equal(total.pseudo, true);
  assert.equal(total.pseudoCount, 2);
  assert.equal(total.pseudoAggregated, true);
  assert.equal(total.display, '+52% total Elemental Resistance');
  const combinedHtml = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    trade: combined
  });
  const row = combinedHtml.split('<div class="stat-row').find((part) =>
    part.includes('data-filter="pseudo.pseudo_total_elemental_resistance"')
  ) || '';
  assert.match(row, /stat-row-pseudo/);
  const textIndex = row.indexOf('+52% total Elemental Resistance');
  const pseudoWordIndex = row.indexOf('>pseudo</span>');
  assert.ok(textIndex >= 0);
  assert.ok(pseudoWordIndex > textIndex, 'the pseudo word follows the modifier text, not the front');
  assert.match(row, /stat-tier-badge tier-pseudo stat-pseudo-suffix/);
});

test('rune sockets render only in the header for every PoE2 item class; the lower property row is never duplicated', async () => {
  const result = await priceCheck({
    itemText: fs.readFileSync(new URL('./fixtures/items/greentusk.txt', import.meta.url), 'utf8'),
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(result.ok, true);
  const socketRow = result.filters.find((filter) => filter.id === 'socket.count');
  assert.ok(socketRow, 'backend still produces the socket default state');
  assert.equal(socketRow.property, true);
  assert.equal(socketRow.enabled, true, 'the corrupted unique default still activates its socket filter');
  const enabledIds = result.filters.filter((filter) => filter.enabled).map((filter) => filter.key || filter.id);
  for (const itemClass of ['Bows', 'Body Armours', 'Helmets', 'Gloves', 'Boots', 'Rings']) {
    const html = renderPrice({
      state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
      compact: false,
      openListings: new Set(),
      tradeStatus: 'idle',
      enabledIds,
      socketEnabled: true,
      mins: {},
      trade: { ...result, item: { ...result.item, itemClass } }
    });
    assert.equal(
      (html.match(/data-filter="socket\.count"/g) || []).length,
      0,
      `${itemClass}: no second socket row among the stats`
    );
    assert.equal(
      (html.match(/data-action="socket-filter"/g) || []).length,
      1,
      `${itemClass}: the small header socket control is the only socket control`
    );
    assert.match(html, /data-action="socket-filter" aria-pressed="true"/);
    assert.match(html, /data-min="socket\.count"/);
    assert.doesNotMatch(html, /Rune Sockets/, `${itemClass}: the large lower label is gone`);
  }
  const priceWindowSource = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  assert.match(priceWindowSource, /result\.filters\.find\(\(filter\) => filter\.id === 'socket\.count'\)\?\.enabled/);
  assert.match(
    priceWindowSource,
    /function toggleSocketFilter\(\) \{[\s\S]*?const enabled = enabledFilterIds\(\);[\s\S]*?enabled\.add\('socket\.count'\);[\s\S]*?enabled\.delete\('socket\.count'\);[\s\S]*?ctx\.enabledIds = \[\.\.\.enabled\];/
  );
});

test('clicking stats or base immediately starts a fresh search instead of only marking filters dirty', () => {
  const source = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  const start = source.indexOf('function switchToBase() {');
  const end = source.indexOf('function toggleCorrupted() {', start);
  assert.ok(start >= 0 && end > start);
  const makeSwitches = new Function(
    'ctx',
    'runCheck',
    `${source.slice(start, end)}\nreturn { switchToBase, switchToStats };`
  );
  const ctx = {
    mode: 'stats',
    trade: {
      item: { itemLevel: 80 },
      filters: [{ id: 'fractured.stat_1', fractured: true, label: 'fractured', key: 'fractured.stat_1' }]
    },
    enabledIds: ['explicit.stat_1'],
    socketEnabled: true,
    savedStats: null,
    savedSocketEnabled: false,
    exactBase: false,
    mins: {},
    maxs: {},
    parts: {}
  };
  const calls = [];
  const switches = makeSwitches(ctx, (options) => {
    calls.push({ ...options, mode: ctx.mode, exactBase: ctx.exactBase, enabledIds: [...ctx.enabledIds] });
  });

  switches.switchToBase();
  assert.equal(calls.length, 1, 'mode switch starts the search without a second Search click');
  assert.deepEqual(calls[0], {
    exactSelection: true,
    force: true,
    mode: 'base',
    exactBase: true,
    enabledIds: ['fractured.stat_1']
  });
  switches.switchToBase();
  assert.equal(calls.length, 1, 'clicking the already-active base mode does not spend another search');

  switches.switchToStats();
  assert.equal(calls.length, 2, 'switching back to stats also searches immediately');
  assert.equal(calls[1].mode, 'stats');
  assert.equal(calls[1].force, true);
  assert.equal(calls[1].exactSelection, true);
  assert.deepEqual(calls[1].enabledIds, ['explicit.stat_1']);
  switches.switchToStats();
  assert.equal(calls.length, 2, 'clicking the already-active stats mode is a no-op');
});

test('a desecrated added-physical mod searches the explicit stat family in the PoE2 pseudo preset', async () => {
  const result = await priceCheck({
    itemText: `Item Class: Daggers
Rarity: Rare
Test Dagger
Obsidian Dagger
--------
Item Level: 33
--------
{ Implicit Modifier — Damage, Physical }
Ambushing Hits with this weapon inflict Bleeding
--------
{ Desecrated Prefix Modifier "Abyssal" (Tier: 9) — Damage, Physical, Attack }
Adds 2(1-2) to 5(4-5) Physical Damage
`,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(result.ok, true);
  const row = result.filters.find(
    (filter) => filter.label === 'desecrated' && /Adds .* Physical Damage/i.test(filter.display || '')
  );
  assert.ok(row, 'desecrated added physical row is present');
  assert.equal(row.id, 'explicit.stat_1940865751');
  assert.equal(row.label, 'desecrated');
  assert.equal(row.orIds, null);
  assert.equal(
    result.filters.some((filter) => String(filter.id).startsWith('desecrated.')),
    false
  );
});

test('price listing rows stay compact and expand into the GGG item description', () => {
  const previousWindow = globalThis.window;
  globalThis.window = { NyxihSearchCard: require('../src/renderer/js/search-card.js') };
  try {
  const listing = {
    id: 'listing-1',
    account: 'Seller#1234',
    price: { amount: 2, currency: 'chaos' },
    indexed: new Date().toISOString(),
    rarity: 'rare',
    name: 'Golem Razor',
    typeLine: 'Obsidian Dagger',
    baseType: 'Obsidian Dagger',
    ilvl: 42,
    corrupted: false,
    quality: 18,
    sockets: 1,
    stats: { dps: 125.1, pdps: 103.9, edps: 21.2 },
    preview: {
      itemClass: 'Daggers',
      properties: [
        { name: 'Quality', values: ['+18%'] },
        { name: 'Physical Damage', values: ['26-71'] },
        { name: 'Cold Damage', values: ['9-11'] },
        { name: 'Critical Hit Chance', values: ['16.00%'] },
        { name: 'Attacks per Second', values: ['2.12'] }
      ],
      requirements: [
        { name: 'Level', values: ['33'] },
        { name: 'Dex', values: ['39'] },
        { name: 'Int', values: ['29'] }
      ]
    },
    mods: [{ type: 'implicit', text: 'Ambushing Hits with this weapon inflict Bleeding' }],
    displayMods: [
      {
        type: 'implicit',
        label: 'implicit',
        text: 'Ambushing Hits with this weapon inflict Bleeding',
        affixes: []
      },
      {
        type: 'desecrated',
        label: 'desecrated',
        text: 'Adds 2 to 4 Physical Damage',
        affixes: [{ name: 'Abyssal', tier: 'D9', level: 8, magnitudes: [{ min: '2', max: '4' }] }]
      },
      {
        type: 'explicit',
        label: 'explicit',
        text: '82% increased Physical Damage',
        affixes: [{ name: 'Heavy', tier: 'P6', level: 8, magnitudes: [{ min: '70', max: '82' }] }]
      }
    ]
  };
  const baseTrade = {
    ok: true,
    game: 'poe2',
    league: 'Conquerors of Wraeclast',
    total: 3,
    listings: [listing],
    unmatched: [],
    filters: [],
    item: {
      game: 'poe2',
      itemClass: 'Daggers',
      rarity: 'rare',
      name: 'Doom Bite',
      baseType: 'Obsidian Dagger',
      typeLine: 'Obsidian Dagger',
      itemLevel: 33
    }
  };
  const renderWith = (openListings) =>
    renderPrice({
      state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
      compact: false,
      openListings,
      tradeStatus: 'idle',
      trade: baseTrade
    });

  // Collapsed: compact row with toggle, no always-open GGG card, no detail.
  const closed = renderWith(new Set());
  assert.match(closed, /class="listing\s/);
  assert.match(closed, /data-listing-toggle="listing-1"/);
  assert.match(closed, /class="listing-detail[^"]*"\s+hidden/);
  assert.doesNotMatch(closed, /price-detail-ggg|price-ggg-list|price-ggg-card|gggListingHtml/);

  // Clicked open: the row expands downward into the GGG item description.
  const open = renderWith(new Set(['listing-1']));
  assert.match(open, /class="listing-detail[^"]*listing-detail-ggg"/);
  assert.doesNotMatch(open, /class="listing-detail[^"]*"\s+hidden/);
  assert.match(open, /price-detail-ggg rarity-frame-rare/);
  assert.match(open, /ggg-title[^>]*>Golem Razor</);
  assert.match(open, /ggg-subtitle[^>]*>Obsidian Dagger</);
  assert.match(open, /Quality:<\/span><strong class="ggg-val">\+18%<\/strong>/);
  assert.match(open, /Physical Damage:<\/span><strong class="ggg-val">26-71<\/strong>/);
  assert.match(open, /Cold Damage:<\/span><strong class="ggg-val-cold">9-11<\/strong>/);
  assert.match(open, /Item Level: <strong>42<\/strong>/);
  assert.match(open, /Requires: <strong>Level: 33, 39 Dex, 29 Int<\/strong>/);
  assert.match(open, /Ambushing Hits with this weapon inflict Bleeding/);
  assert.match(open, /ggg-tier-prefix[^>]*>P6</);
  assert.match(open, /ggg-mod-desecrated/);
  assert.match(open, /ggg-tier-other[^>]*>D9</);
  assert.match(open, /-B\/O 2 Chaos/);
  assert.match(open, /DPS:<\/span><strong>125\.1<\/strong>/);
  assert.match(open, /Physical DPS:<\/span><strong>103\.9<\/strong>/);
  assert.match(open, /Elemental DPS:<\/span><strong>21\.2<\/strong>/);
  assert.match(open, /data-listing-open-trade="listing-1"/);
  assert.match(open, /data-listing-trade="listing-1"/);
  // Base implicit comes before explicit mods inside the GGG tooltip too.
  assert.ok(
    open.indexOf('Ambushing Hits with this weapon inflict Bleeding') <
      open.indexOf('82% increased Physical Damage')
  );
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test('price listings expand into GGG tooltips while the main body stays compact', () => {
  const clientSrc = fs.readFileSync(new URL('../src/main/trade/client.js', import.meta.url), 'utf8');
  const serviceSrc = fs.readFileSync(new URL('../src/main/trade/search-service.js', import.meta.url), 'utf8');
  const priceView = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  const priceWindow = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  const priceHtml = fs.readFileSync(new URL('../src/renderer/price.html', import.meta.url), 'utf8');
  const viewsCss = fs.readFileSync(new URL('../src/renderer/styles/views.css', import.meta.url), 'utf8');
  const gggCss = fs.readFileSync(new URL('../src/renderer/styles/search-ggg.css', import.meta.url), 'utf8');
  const ipcSrc = fs.readFileSync(new URL('../src/main/ipc.js', import.meta.url), 'utf8');
  const preloadSrc = fs.readFileSync(new URL('../src/preload/preload.js', import.meta.url), 'utf8');

  // Base implicit handling: matrix base for PoE2, special Vaal base pinning,
  // unresolved base implicits removed from unmatched and surfaced separately.
  assert.match(clientSrc, /matrixBase = getMatrixEngine\('poe2'\)\.base\(lookupBase\)/);
  assert.match(clientSrc, /matrixBase\?\.tags\?\.vaal_basetype/);
  assert.match(clientSrc, /unresolvedBaseImplicit/);
  assert.match(clientSrc, /baseImplicit: item\.specialBase \? item\.baseImplicit/);
  assert.match(clientSrc, /async function attachGggCardExtras/);
  // Both price paths start the rich card extras in parallel with icons and
  // chaos ordering (instead of adding another serial wait after the fetch).
  assert.equal((clientSrc.match(/const extrasPromise = attachGggCardExtras\(mappedListings, fetched\.entries/g) || []).length, 2);
  assert.equal((clientSrc.match(/await Promise\.all\(\[iconsPromise, extrasPromise\]\)/g) || []).length, 2);
  assert.match(clientSrc, /const \{ mapFetchedListings \} = require\('\.\/search-service'\)/);
  assert.match(clientSrc, /listing\.displayMods = card\.mods/);
  assert.match(serviceSrc, /mapFetchedListings,/);

  // Price view: compact main body; listing rows expand into a GGG tooltip;
  // base implicit is a single mod row instead of callout boxes.
  assert.match(priceView, /function gggListingDetailHtml/);
  assert.match(priceView, /price-detail-ggg/);
  assert.match(priceView, /class="listing-detail/);
  assert.match(priceView, /data-listing-toggle/);
  assert.match(priceView, /data-listing-open-trade/);
  assert.match(priceView, /ggg-mod-desecrated/);
  assert.match(priceView, /function baseImplicitRowHtml/);
  assert.match(priceView, /price-base-implicit-row/);
  assert.match(priceView, /function priceExactBaseRowHtml/);
  assert.match(priceView, /price-exact-base-row/);
  assert.match(priceView, /tier-pseudo/);
  assert.match(priceView, />pseudo<\/span>/);
  assert.doesNotMatch(priceView, /matches normal or desecrated stats/);
  assert.match(priceView, /data-action="exact-base"/);
  assert.doesNotMatch(priceView, /fitStatLabel|restoreStatLabel/);
  assert.doesNotMatch(
    priceView,
    /baseImplicitHtml|base-implicit-block|class="base-implicit"|price-item-ggg|price-ggg-list|price-ggg-card|gggListingHtml|priceItemGggHeadHtml|isGggPriceItem|data-price-travel|data-price-whisper|check-static/
  );
  assert.match(priceHtml, /styles\/search-ggg\.css/);
  assert.match(priceHtml, /js\/search-card\.js/);
  assert.match(priceHtml, /id="i-trade"/);
  assert.match(viewsCss, /:not\(\.ggg-card\):not\(\.ggg-card \*\)/);
  assert.match(viewsCss, /:not\(\.price-detail-ggg\):not\(\.price-detail-ggg \*\)/);
  assert.match(viewsCss, /\.price-exact-base-row\s*\{/);
  assert.match(viewsCss, /\.tier-rune\s*\{\s*--tier-color:\s*var\(--poe-tier-rune/);
  assert.match(viewsCss, /\.tier-pseudo\s*\{\s*--tier-color:\s*var\(--muted/);
  assert.match(
    viewsCss,
    /\.stat-tier-badge\.stat-pseudo-suffix\s*\{[^}]*margin-left:\s*6px;[^}]*color:\s*var\(--muted/
  );
  assert.doesNotMatch(viewsCss, /\.stat-row-pseudo \.stat-name\s*\{/);
  assert.match(viewsCss, /\.price-base-implicit-row \.stat-name\s*\{\s*color:\s*var\(--poe-tier-implicit/);
  // Special rows must not add horizontal padding, otherwise their checkboxes
  // sit off the column shared by every other stat row.
  assert.doesNotMatch(viewsCss, /\.stat-row\.price-base-implicit-row\s*\{[^}]*padding-left/);
  assert.doesNotMatch(viewsCss, /\.price-exact-base-row\s*\{[^}]*padding-left/);
  assert.doesNotMatch(viewsCss, /\.stat-row-desecrated\s*\{[^}]*padding-left/);
  // Hover must not reveal badges or trim labels (that was what nudged rows).
  assert.match(viewsCss, /\.stat-overlay\s*\{[\s\S]*?display:\s*inline;/);
  assert.doesNotMatch(viewsCss, /\.stat-row:hover \.stat-overlay/);
  assert.match(gggCss, /\.price-detail-ggg\s*\{[\s\S]*?--ggg-sc-font:/);
  assert.match(gggCss, /\.ggg-mod\.ggg-mod-desecrated\s*\{/);
  assert.match(viewsCss, /\.stat-row-desecrated\s*\{[\s\S]*?color-mix\(in srgb, var\(--poe-mod-desecrated/);
  assert.match(viewsCss, /\.stat-row-desecrated \.stat-name\s*\{\s*color:\s*var\(--poe-mod-explicit/);
  assert.match(viewsCss, /\.mod-row \.mod-text\.mod-color-desecrated\s*\{\s*color:\s*var\(--poe-mod-explicit/);
  assert.doesNotMatch(gggCss, /\.price-ggg-list|\.price-item-ggg/);

  // The popup keeps its compact width; only the expanded row carries the GGG
  // detail, so width/height fitting stays on the old compact path.
  assert.match(priceWindow, /fitPrice\(height, false\)/);
  assert.doesNotMatch(priceWindow, /price-ggg-list|gggCards|gggItem|price-item-ggg/);
  assert.match(preloadSrc, /fitPrice: \(height, compact = false\)/);
  assert.doesNotMatch(preloadSrc, /fitPrice:.*width/);
  assert.doesNotMatch(ipcSrc, /requestedWidth|widthArg|1040/);

  // Results-row buttons stay on the far right, away from the found text.
  assert.match(gggCss, /\.results-head \{[^}]*max-width:\s*none/);
  assert.match(gggCss, /\.results-actions \{[^}]*margin-left:\s*auto/);
});

test('update check runs automatically on startup behind a small progress window', () => {
  const updaterSrc = fs.readFileSync(new URL('../src/main/updater.js', import.meta.url), 'utf8');
  const mainSrc = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../src/renderer/update.html', import.meta.url), 'utf8');

  assert.match(updaterSrc, /async function autoUpdateOnStartup/);
  assert.match(updaterSrc, /function createUpdateSplash/);
  assert.match(updaterSrc, /Math\.max\(0, 5000 - elapsed\)/);
  assert.match(updaterSrc, /updater\.quitAndInstall\(true, true\)/);
  assert.equal(
    [...updaterSrc.matchAll(/updater\.quitAndInstall\((true|false), true\)/g)].length,
    2,
    'both the Update button and automatic startup install use quitAndInstall'
  );
  assert.doesNotMatch(updaterSrc, /updater\.quitAndInstall\(false, true\)/, 'assisted NSIS must never be launched interactively after Nyxih exits');
  assert.match(updaterSrc, /update\.html/);
  assert.match(updaterSrc, /module\.exports = \{[\s\S]*?autoUpdateOnStartup/);
  assert.match(mainSrc, /const \{[\s\S]*?autoUpdateOnStartup[\s\S]*?\} = require\('\.\/updater'\)/);
  assert.match(mainSrc, /initUpdater\(\);\s*\n[\s\S]*?void autoUpdateOnStartup\(\);/);
  assert.doesNotMatch(mainSrc, /await autoUpdateOnStartup\(\)/);
  // Startup must not pay for a full cache clear or the update network check on
  // every launch; both are now conditional/background work.
  assert.match(mainSrc, /renderer-cache-version/);
  assert.match(mainSrc, /schedulePriceWarmup\(600\)/);
  assert.match(mainSrc, /Promise\.all\(\[painted, ownershipReady\]\)/);
  assert.match(html, /Updating Nyxih/);
  assert.match(html, /Nyxih will start shortly after the update/i);
  assert.match(html, /id="headline"/);
  assert.match(html, /id="hint"/);
  assert.match(html, /window\.__updateSplash/);
});

test('update relaunch shows a starting splash and a game-focus ready toast', () => {
  const updaterSrc = fs.readFileSync(new URL('../src/main/updater.js', import.meta.url), 'utf8');
  const mainSrc = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const windowSrc = fs.readFileSync(new URL('../src/main/window.js', import.meta.url), 'utf8');
  const readyHtml = fs.readFileSync(new URL('../src/renderer/ready-toast.html', import.meta.url), 'utf8');

  assert.match(updaterSrc, /pending-update-restart\.json/);
  assert.match(updaterSrc, /function markUpdateRestart/);
  assert.match(updaterSrc, /function showStartupSplashIfNeeded/);
  assert.match(updaterSrc, /function closeStartupSplash/);
  assert.match(updaterSrc, /Starting Nyxih/);
  assert.match(updaterSrc, /Nyxih will start shortly/);
  assert.match(updaterSrc, /markUpdateRestart\(info\?\.version \|\| ''\)/);
  assert.match(updaterSrc, /markUpdateRestart\(version\)/);
  assert.match(updaterSrc, /showInactive\(\)/);
  assert.match(updaterSrc, /module\.exports = \{[\s\S]*?showStartupSplashIfNeeded/);

  assert.match(mainSrc, /showStartupSplashIfNeeded\(\)/);
  assert.match(mainSrc, /closeStartupSplash\(\)/);
  assert.match(mainSrc, /createReadyToastWindow/);
  assert.match(mainSrc, /function maybeShowReadyToast/);
  assert.match(mainSrc, /maybeShowReadyToast\(\);/);
  assert.match(mainSrc, /readyToastShown = true/);
  assert.match(mainSrc, /clickthrough\.windowRect\(nativeGameOwnerHwnd\)/);
  assert.match(mainSrc, /positionReadyToast\(win, screen\.getDisplayMatching\(dip\)\)/);

  assert.match(windowSrc, /function createReadyToastWindow/);
  assert.match(windowSrc, /function positionReadyToast/);
  assert.match(windowSrc, /focusable: false/);
  assert.match(windowSrc, /setIgnoreMouseEvents\(true\)/);
  assert.match(windowSrc, /ready-toast\.html/);
  assert.match(readyHtml, /Nyxih is ready/);
  assert.match(readyHtml, /id="ready-toast-sub"/);
  assert.match(readyHtml, /styles\/tokens\.css/);
  assert.match(readyHtml, /font-family: var\(--font-currency/);
  assert.match(readyHtml, /justify-content: center/);
  assert.match(readyHtml, /text-align: center/);
});

test('the ready toast is armed on every launch, not only after an update', () => {
  const mainSrc = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const showStart = mainSrc.indexOf('function showReadyToast()');
  const maybeStart = mainSrc.indexOf('function maybeShowReadyToast()');
  const ownershipStart = mainSrc.indexOf('function startNativeOwnershipWatch()');
  assert.ok(showStart > 0 && maybeStart > showStart && ownershipStart > maybeStart);
  const showBlock = mainSrc.slice(showStart, maybeStart);
  const maybeBlock = mainSrc.slice(maybeStart, ownershipStart);

  // The update version is only a subtitle, never a condition for showing.
  assert.match(showBlock, /startupUpdateVersion \? `Updated to \$\{startupUpdateVersion\}` : ''/);
  assert.doesNotMatch(showBlock, /if \(!startupUpdateVersion\)|startupUpdateVersion\)\s*return/);
  assert.doesNotMatch(maybeBlock, /startupUpdateVersion/);
  // Startup always arms the toast once the app is ready; a fresh game run
  // (after the game exits) re-arms it while Nyxih stays in the tray.
  assert.match(mainSrc, /appReadyForToast = true;\s*\n\s*maybeShowReadyToast\(\);/);
  assert.match(mainSrc, /const wasRunning = gameRunning;[\s\S]{0,160}gameRunning = status\.running;/);
  assert.match(mainSrc, /if \(wasRunning && !gameRunning\) readyToastShown = false;/);
});

test('the updater accepts the controlled return from 1.1.x to the 1.0.x patch line', () => {
  const updaterSrc = fs.readFileSync(new URL('../src/main/updater.js', import.meta.url), 'utf8');
  assert.match(updaterSrc, /updater\.autoDownload = false/);
  assert.match(updaterSrc, /updater\.allowDowngrade = true/);
  assert.match(updaterSrc, /Versioning returns to the 1\.0\.x patch line/);
});

test('Silvertongue-style unique bow defaults every visible row enabled, including fixed presence modifiers', async () => {
  const result = await priceCheck({
    itemText: `Item Class: Bows
Rarity: Unique
Silvertongue
Runeforged Zealot Bow
--------
Quality: +20%
Physical Damage: 166-260
Chaos Damage: 7-19
Critical Hit Chance: 15.55%
Attacks per Second: 1.20
--------
Requires: Level 55, 97 Dex
--------
Item Level: 80
--------
21(15-25)% increased Physical Damage
36% increased Physical Damage
Adds 44(40-48) to 71(65-72) Physical Damage
+5.55(4-6)% to Critical Hit Chance
Leeches 5.06(5-8)% of Physical Damage as Life
Leeches 5.22(4-7)% of Physical Damage as Mana
--------
Corrupted
--------
Arrows Fork
--------
Arrows Pierce all Targets after Forking`,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(result.ok, true);
  assert.equal(result.item.rarity, 'unique');
  assert.equal(result.item.itemClass, 'Bows');
  const byId = Object.fromEntries(result.filters.map((filter) => [filter.id, filter]));
  for (const id of ['weapon.pdps', 'weapon.aps', 'weapon.crit']) {
    assert.equal(byId[id]?.property, true, `${id} is a normal base-stat property row on a unique`);
  }
  assert.equal(Number(byId['weapon.pdps'].roll.toFixed(1)), 255.6);
  assert.equal(byId['weapon.pdps'].min, 255.6);
  assert.equal(byId['weapon.pdps'].enabled, true);
  assert.equal(byId['weapon.pdps'].uniqueExact, true);
  assert.equal(byId['weapon.aps'].roll, 1.2);
  assert.equal(byId['weapon.aps'].min, 1.2);
  assert.equal(byId['weapon.aps'].enabled, true, 'unique attack speed starts enabled at its exact roll');
  assert.equal(byId['weapon.crit'].roll, 15.55);
  assert.equal(byId['weapon.crit'].min, 15.55);
  assert.equal(byId['weapon.crit'].enabled, true);
  // Variable unique rolls stay visible and checked at the precise printed
  // value. Fixed actual modifiers are shown and ticked too.
  const physicalDamageRows = result.filters.filter((filter) => filter.id === 'enchant.stat_1509134228');
  assert.deepEqual(
    physicalDamageRows.map((filter) => ({ display: filter.display, enabled: filter.enabled, min: filter.min })),
    [
      { display: '21(15-25)% increased Physical Damage', enabled: true, min: 21 },
      { display: '36% increased Physical Damage', enabled: true, min: 36 }
    ]
  );
  assert.equal(byId['implicit.stat_55876295']?.enabled, true);
  assert.equal(byId['implicit.stat_55876295'].min, 5.06);
  const arrowsPierce = result.filters.find((filter) => filter.id === 'explicit.stat_2138799639');
  assert.equal(arrowsPierce?.enabled, true, 'fixed presence modifier is visible and ticked');
  assert.deepEqual(
    result.filters.filter((filter) => !filter.enabled).map((filter) => filter.display).sort(),
    []
  );
});

const AGNAR_VAMPIRIC_LONGSWORD = `Item Class: Two Hand Swords
Rarity: Unique
Agnar
Vampiric Longsword
--------
Quality: +20% (augmented)
Physical Damage: 18-30 (augmented)
Cold Damage: 18-30 (cold)
Critical Hit Chance: 13.33% (augmented)
Attacks per Second: 1.25
--------
Requires: Level 30, 14 Str, 11 Dex
--------
Sockets: S S
--------
Item Level: 79
--------
Adds 18 to 30 Cold Damage (rune)
--------
{ Implicit Modifier — Life, Physical, Attack }
Leeches 9.23(8-12)% of Physical Damage as Life
--------
Grants Skill: Level 10 Fangs of Agnar (Max Level 18)
--------
{ Unique Modifier — Damage, Elemental, Cold, Attack }
Hits with this Weapon have 3(2-4) to 4(5-7) Added Cold Damage per Player Level
{ Unique Modifier — Attack, Critical }
+8.33(5-8)% to Critical Hit Chance
{ Unique Modifier — Damage, Attack, Critical }
+19(10-20)% to Critical Damage Bonus
{ Unique Modifier — Damage, Elemental, Cold, Attack }
Hits with this Weapon Penetrate 60(50)% Cold Resistance against Frozen Enemies
{ Unique Modifier }
73(50-100)% increased Immobilisation Buildup
{ Unique Modifier — Elemental, Cold }
Life Leech recovers based on your Cold damage as well as Physical damage — Unscalable Value
--------
"We unite under magicks older than man! Those of the First Ones,
and those of the Stars. With the Greatwolf's strength, blessed by
Agnar's runes, we will rend man's Corruption from the very earth!"
- Varric, the First Thane
--------
Corrupted`;

test('PoE2 unique rune rows start ticked, and unticking removes their contribution from DPS and query', async () => {
  const result = await priceCheck({
    itemText: AGNAR_VAMPIRIC_LONGSWORD,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  assert.equal(result.ok, true);
  const byId = Object.fromEntries(result.filters.map((filter) => [filter.id, filter]));
  const rune = byId['rune.stat_1037193709'];
  assert.ok(rune, 'the socketed rune modifier is exposed as a trade-filter row');
  assert.equal(rune.label, 'rune');
  assert.equal(rune.display, 'Adds 18 to 30 Cold Damage');
  assert.equal(rune.runeName, 'Perfect Glacial Rune');
  assert.equal(rune.enabled, true, 'socketed rune rows start ticked because the item DPS includes them');
  assert.equal(byId['weapon.dps']?.roll, 60, 'Total DPS still includes the rune damage');
  assert.equal(byId['weapon.edps']?.roll, 30);
  assert.equal(byId['weapon.dps']?.enabled, true);
  assert.deepEqual(
    result.filters.filter((filter) => !filter.enabled).map((filter) => filter.id).sort(),
    [],
    'every modifier row, including the fixed presence line, starts enabled on this corrupted unique'
  );
  for (const [id, min] of [
    ['weapon.pdps', 30],
    ['weapon.aps', 1.25],
    ['weapon.crit', 13.33],
    ['rune.stat_1037193709', 24],
    ['implicit.stat_55876295', 9.23],
    ['explicit.stat_1893592604', 3.5],
    ['explicit.stat_518292764', 8.33],
    ['explicit.stat_2694482655', 19],
    ['explicit.stat_4154621190', 60],
    ['explicit.stat_330530785', 73]
  ]) {
    assert.equal(byId[id]?.min, min, `${id} starts at its exact roll`);
  }

  const baseSpecs = result.filters
    .filter((filter) => filter.enabled)
    .map((filter) => ({ id: filter.id, key: filter.key, min: filter.min, max: filter.max }));
  const body = buildQuery(
    result.item,
    [...baseSpecs, { id: rune.id, key: rune.key, min: rune.min, max: rune.max }],
    { category: result.category, exactBase: result.exactBase, game: 'poe2' }
  );
  const runeQuery = body.query.stats
    .flatMap((group) => group.filters || [])
    .find((filter) => filter.id === 'rune.stat_1037193709');
  assert.ok(runeQuery, 'checking the rune row adds its Rune-family trade filter');
  assert.equal(runeQuery.value.min, 24);

  const rendered = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    enabledIds: [rune.key],
    mins: { [rune.key]: rune.min },
    trade: {
      ...result,
      previewOnly: false,
      noComparableListings: true,
      total: 0,
      listings: []
    }
  });
  const runeRow =
    rendered
      .split('<div class="stat-row')
      .find((part) => part.includes(`data-filter="${rune.key}"`)) || '';
  assert.match(runeRow, /stat-row-rune/);
  assert.match(runeRow, /aria-pressed="true"/);
  assert.doesNotMatch(runeRow, /is-off/);
  assert.match(runeRow, /Adds 18 to 30 Cold Damage/);
  assert.match(runeRow, /class="stat-rune-name"[^>]*>Perfect Glacial Rune<\/span>/);
  assert.match(rendered, /Total DPS \(60\)/);
  assert.match(rendered, /No priced listings came back\./);
  assert.doesNotMatch(rendered, /no matching listings\s*—\s*not priced/i);
  assert.doesNotMatch(rendered, /No listing matched all checked modifiers/);

  const enabledWithoutRune = result.filters
    .filter((filter) => filter.enabled && filter !== rune)
    .map((filter) => filter.key || filter.id);
  const withoutRune = await priceCheck({
    itemText: AGNAR_VAMPIRIC_LONGSWORD,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    enabledIds: enabledWithoutRune,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  const offById = Object.fromEntries(withoutRune.filters.map((filter) => [filter.id, filter]));
  assert.equal(offById['rune.stat_1037193709']?.enabled, false);
  assert.equal(offById['weapon.dps']?.roll, 30, 'unticking the rune removes its cold damage from Total DPS');
  assert.equal(offById['weapon.edps']?.roll, 0, 'Ele. DPS is recalculated with an empty rune socket');
  assert.equal(offById['weapon.pdps']?.roll, 30);
  assert.equal(offById['weapon.dps']?.enabled, true);
  const offQuery = buildQuery(
    withoutRune.item,
    withoutRune.filters
      .filter((filter) => filter.enabled)
      .map((filter) => ({ id: filter.id, key: filter.key, min: filter.min, max: filter.max })),
    { category: withoutRune.category, exactBase: withoutRune.exactBase, game: 'poe2' }
  );
  const offStats = offQuery.query.stats.flatMap((group) => group.filters || []);
  assert.equal(
    offStats.some((filter) => filter.id === 'rune.stat_1037193709'),
    false,
    'the unchecked rune is not sent in the search'
  );
  const offDpsQuery =
    offQuery.query.filters?.equipment_filters?.filters?.dps;
  assert.ok(offDpsQuery, 'the recalculated Total DPS row still drives the search');
  assert.equal(offDpsQuery.min, 30, 'the search uses the lower empty-socket DPS');
  const offRendered = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    enabledIds: enabledWithoutRune,
    trade: {
      ...withoutRune,
      previewOnly: false,
      noComparableListings: true,
      total: 0,
      listings: []
    }
  });
  const offRuneRow =
    offRendered
      .split('<div class="stat-row')
      .find((part) => part.includes(`data-filter="${rune.key}"`)) || '';
  assert.match(offRuneRow, /aria-pressed="false"/);
  assert.match(offRuneRow, /stat-rune-name[^>]*>Perfect Glacial Rune</);
  assert.match(offRendered, /Total DPS \(30\)/);
  assert.match(offRendered, /Ele\. DPS \(0\)/);

  const backOn = await priceCheck({
    itemText: AGNAR_VAMPIRIC_LONGSWORD,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    enabledIds: [...enabledWithoutRune, rune.key],
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  const backById = Object.fromEntries(backOn.filters.map((filter) => [filter.id, filter]));
  assert.equal(backById['rune.stat_1037193709']?.enabled, true);
  assert.equal(backById['weapon.dps']?.roll, 60);
  assert.equal(backById['weapon.edps']?.roll, 30);

  const soulCoreText = AGNAR_VAMPIRIC_LONGSWORD.replace(
    'Adds 18 to 30 Cold Damage (rune)',
    "50% chance when you gain a Frenzy Charge to gain an additional Frenzy Charge (soul core)"
  );
  const soulCoreResult = await priceCheck({
    itemText: soulCoreText,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/cache` : undefined
  });
  const soulCore = soulCoreResult.filters.find(
    (filter) => filter.runeName === "Opiloti's Soul Core of Assault"
  );
  assert.ok(soulCore, 'a socketed soul core is also exposed as a checkable rune-family row');
  assert.equal(soulCore.id, 'rune.stat_2916861134');
  assert.equal(soulCore.label, 'rune');
  assert.equal(soulCore.enabled, true);
  const soulCoreHtml = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    trade: {
      ...soulCoreResult,
      previewOnly: false,
      noComparableListings: true,
      total: 0,
      listings: []
    }
  });
  assert.match(soulCoreHtml, /class="stat-rune-name"[^>]*>Opiloti&#39;s Soul Core of Assault<\/span>/);
});
