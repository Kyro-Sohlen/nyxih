import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const require = createRequire(import.meta.url);
const { buildIndex, resolveMod } = require('../src/main/trade/stats.js');
const { getEngine, POE2_DB } = require('../src/main/data/matrix/engine.js');
const { parseItem } = require('../src/main/trade/item-parser.js');
const { buildQuery } = require('../src/main/trade/query.js');
const { categoryFor } = require('../src/main/trade/categories.js');

function fixture(name) {
  return fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
}

test('the Volatile Wand fixture maps only the wand stat, never the staff or focus twin', () => {
  const wand = fixture('poe2-volatile-wand.txt');
  const item = parseItem(wand, { game: 'poe2' }).item;
  const engine = getEngine('poe2');
  const recognition = engine.recognize(item);
  const spell = recognition.stats.find((stat) => /more spell damage/i.test(stat.text));
  assert.ok(spell, 'the wand has a more Spell Damage row');
  assert.equal(spell.classification?.tradeStat?.stat_id, 'explicit.stat_586295982');
});

test('PoE2 trade hashes choose the right duplicate "#% more Spell Damage" stat', () => {
  const engine = getEngine('poe2');
  const wand = engine.classify('(27-31)% more Spell Damage', {
    type: 'explicit',
    itemTags: ['wand', 'default']
  });
  const staff = engine.classify('(44-50)% more Spell Damage', {
    type: 'explicit',
    itemTags: ['staff', 'default']
  });
  const focus = engine.classify('(16-17)% more Spell Damage', {
    type: 'explicit',
    itemTags: ['focus', 'default']
  });
  assert.equal(wand.tradeStat?.stat_id, 'explicit.stat_586295982');
  assert.equal(staff.tradeStat?.stat_id, 'explicit.stat_2886964002');
  assert.equal(focus.tradeStat?.stat_id, 'explicit.stat_3217704906');
});

test('trade stat resolution is context-aware and understands legacy wording', () => {
  const db = new DatabaseSync(POE2_DB, { readOnly: true });
  const groups = new Map();
  for (const row of db.prepare('SELECT stat_id, stat_text, stat_type FROM trade_stat_texts').all()) {
    if (!groups.has(row.stat_type)) groups.set(row.stat_type, []);
    groups.get(row.stat_type).push({ id: row.stat_id, text: row.stat_text });
  }
  db.close();
  const index = buildIndex([...groups.entries()].map(([id, entries]) => ({ id, entries }))).byText;

  assert.equal(
    resolveMod({ text: '(27-31)% more Spell Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      itemClass: 'Wands',
      baseType: 'Volatile Wand'
    })?.id,
    'explicit.stat_586295982'
  );
  assert.equal(
    resolveMod({ text: '(44-50)% more Spell Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      baseType: 'Judgement Staff'
    })?.id,
    'explicit.stat_2886964002'
  );
  assert.equal(
    resolveMod({ text: '(16-17)% more Spell Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      itemClass: 'Foci'
    })?.id,
    'explicit.stat_3217704906'
  );
  assert.equal(
    resolveMod(
      { text: '17% increased Elemental Damage with Attack Skills', type: 'explicit' },
      index,
      'explicit',
      { game: 'poe2' }
    )?.id,
    'explicit.stat_387439868'
  );
  // Unique exceptions: Dusk Vigil is a staff that uses the wand "more Spell
  // Damage" hash; the two "more Spell Fire Damage" uniques split by item.
  assert.equal(
    resolveMod({ text: '(52-59)% more Spell Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      itemClass: 'Staves',
      itemName: 'Dusk Vigil'
    })?.id,
    'explicit.stat_586295982'
  );
  assert.equal(
    resolveMod({ text: '(49-59)% more Spell Fire Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      itemName: 'Ashcaller'
    })?.id,
    'explicit.stat_1727490735'
  );
  assert.equal(
    resolveMod({ text: '(51-62)% more Spell Fire Damage', type: 'explicit' }, index, 'explicit', {
      game: 'poe2',
      itemName: 'The Searing Touch'
    })?.id,
    'explicit.stat_2819922232'
  );
});

test('the rebuilt PoE2 1.0 database keeps trade hashes, unique coverage and no .min duplicates', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../data/poe2/db/build-manifest.json', import.meta.url)));
  assert.equal(manifest.dataEra, '1.0');
  assert.match(manifest.gameDataVersion, /^1\.0\.0[a-z]?$/);
  assert.equal(manifest.gameData?.version, manifest.gameDataVersion);
  assert.ok(manifest.gameData?.build, 'manifest records the game data build');
  assert.ok(manifest.counts.mods >= 10000);
  assert.equal(manifest.expectedUniques.found, manifest.expectedUniques.expected);
  assert.ok(manifest.expectedUniques.withMods >= 66);
  assert.deepEqual(manifest.expectedUniques.missingLayouts, ["Pale Sovereign's Demand"]);

  const db = new DatabaseSync(POE2_DB, { readOnly: true });
  const minOrigins = db
    .prepare("SELECT COUNT(*) AS n FROM modifiers WHERE origin LIKE '%.min'")
    .get().n;
  assert.equal(minOrigins, 0, 'no .min.json mod files are ingested');
  const wandText = '(27-31)% more Spell Damage';
  const wandIds = db
    .prepare(
      `SELECT mts.stat_id
       FROM modifier_texts mt
       JOIN modifier_trade_stats mts ON mts.modifier_id = mt.modifier_id
       WHERE mt.text = ? AND mts.stat_type = 'explicit'`
    )
    .all(wandText)
    .map((row) => row.stat_id);
  assert.ok(wandIds.length >= 1);
  assert.ok(wandIds.every((id) => id === 'explicit.stat_586295982'), wandIds.join(','));

  const aegis = db
    .prepare(
      `SELECT COUNT(*) AS n
       FROM unique_mods m JOIN unique_items u ON u.id = m.unique_id
       WHERE u.name = 'Aegis Aurora'`
    )
    .get().n;
  assert.ok(aegis >= 4, 'Aegis Aurora has its 1.0 PoE2 unique mods');
  db.close();
});

test('the current PoE2 refresh removes placeholders and PoE1 cluster rows, fixes ranges and records provenance', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../data/poe2/db/build-manifest.json', import.meta.url)));
  const db = new DatabaseSync(POE2_DB, { readOnly: true });
  const one = (sql) => db.prepare(sql).get().n;
  // 29 trade "INCOMPLETE" placeholders were imported as unique items before.
  assert.equal(one("SELECT COUNT(*) AS n FROM unique_items WHERE upper(trim(name)) = 'INCOMPLETE'"), 0);
  // PoE2 1.0 has no Cluster Jewels; PoB's carried-over PoE 1 file must not leak in.
  assert.equal(one("SELECT COUNT(*) AS n FROM modifiers WHERE origin = 'ClusterJewels' OR key LIKE 'ClusterJewels:%'"), 0);
  assert.equal(one("SELECT COUNT(*) AS n FROM cluster_rules WHERE game_id = 'poe2'"), 0);
  // Negative ranges like -(12-6) are stored as -12..-6; no inverted bounds remain.
  assert.equal(
    one('SELECT COUNT(*) AS n FROM unique_mods WHERE min_value IS NOT NULL AND max_value IS NOT NULL AND min_value > max_value'),
    0
  );
  const negative = db
    .prepare(
      `SELECT m.text, m.min_value, m.max_value
       FROM unique_mods m JOIN unique_items u ON u.id = m.unique_id
       WHERE u.name = ? AND m.text LIKE '%Damage Prevented by Deflection%'`
    )
    .get("Atziri's Step");
  assert.ok(negative, "Atziri's Step has a negative Deflection modifier");
  assert.ok(negative.min_value < 0 && negative.max_value < 0 && negative.min_value <= negative.max_value, negative.text);
  // Every trade mapping references a stat id in the current trade cache.
  assert.equal(
    one('SELECT COUNT(*) AS n FROM modifier_trade_stats t WHERE NOT EXISTS (SELECT 1 FROM trade_stat_texts ts WHERE ts.stat_id = t.stat_id)'),
    0
  );
  // The 16 Dec trade cache is recorded with hashes and its stats count matches.
  assert.ok(manifest.tradeCaches?.stats?.sha256);
  assert.ok(manifest.tradeCaches?.items?.sha256);
  assert.equal(manifest.tradeCaches.stats.entries, one('SELECT COUNT(*) AS n FROM trade_stat_texts'));
  assert.equal(manifest.counts.uniques, one('SELECT COUNT(*) AS n FROM unique_items'));
  assert.equal(manifest.expectedUniques.missingLayouts.length, manifest.expectedUniques.expected - manifest.expectedUniques.withMods);
  db.close();
});

test('1.0.0c unique layouts cover the missing uniques and changed item text', () => {
  const db = new DatabaseSync(POE2_DB, { readOnly: true });
  const one = (sql, ...params) => db.prepare(sql).get(...params);
  const mods = (name, base) =>
    db
      .prepare(
        `SELECT m.text, m.implicit, m.min_value, m.max_value
         FROM unique_mods m JOIN unique_items u ON u.id = m.unique_id
         LEFT JOIN item_bases b ON b.id = u.base_id
         WHERE u.name = ? AND (? IS NULL OR b.name = ?) ORDER BY m.id`
      )
      .all(name, base ?? null, base ?? null);
  try {
    // All 11 missing expected uniques are covered except Pale Sovereign's Demand,
    // whose printed lines are random affinity grants resolved from the live
    // trade layout (or the item tooltip) instead of a fixed local layout.
    for (const [name, minMods] of [
      ["Belmund's Bane", 7],
      ["Belmund's Bandolier", 7],
      ['Reins of the Lord', 7],
      ['Cradle of Blood', 5],
      ['Penance', 7],
      ['Sable Edge', 8],
      ['Makoto', 8],
      ['Greentusk', 8],
      ['The Watcher in the Dark', 7],
      ['Vile Communion', 6]
    ]) {
      const rows = db
        .prepare(
          `SELECT COUNT(*) AS n FROM unique_mods m JOIN unique_items u ON u.id = m.unique_id WHERE u.name = ?`
        )
        .get(name).n;
      assert.ok(rows >= minMods, `${name} has a local layout (${rows} mods)`);
    }
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM unique_mods m JOIN unique_items u ON u.id = m.unique_id WHERE u.name = 'Pale Sovereign''s Demand'").get().n,
      0,
      "Pale Sovereign's Demand stays runtime-only"
    );

    // 1.0.0c item-text changes: Atsak's Sight and Igniferis.
    const atsak = mods("Atsak's Sight", 'Veiled Mask').map((row) => row.text);
    assert.ok(atsak.includes('Ambushing Hits inflict Poison'));
    assert.ok(!atsak.some((text) => /Critical Hits Poison/.test(text)));
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM unique_variants v JOIN unique_items u ON u.id = v.unique_id WHERE u.name = 'Atsak''s Sight' AND v.label = 'Current'").get().n,
      1
    );
    assert.ok(mods("Atsak's Sight", 'Runemastered Veiled Mask').length >= 5);
    const igniferis = mods('Igniferis', 'Crimson Amulet').map((row) => row.text);
    assert.ok(igniferis.includes('Every 4 seconds, Recover 4 Life for every 0.5 Life Recovery per second from Regeneration'));
    assert.ok(!igniferis.some((text) => /Recover 1 Life/.test(text)));
    assert.ok(igniferis.includes('Grants Skill: Level 15 Warmth'));

    // Real unique modifiers that begin with "Requires" must not be dropped as headers.
    assert.ok(mods('Cradle of Blood', 'Anemic Flask').map((row) => row.text).includes('Requires no charge to use'));

    // Stale local layouts corrected: Thunderstep (1.0 rework), Agnar, Solerai's Radiance, Grip of Kulemak.
    assert.ok(mods('Thunderstep', 'Studded Boots').some((row) => /Thunderous Impact/.test(row.text)));
    assert.ok(mods('Thunderstep', 'Steeltoe Boots').length >= 8);
    assert.ok(mods('Agnar', 'Vampiric Longsword').some((row) => /Fangs of Agnar/.test(row.text)));
    assert.ok(mods('Agnar', 'Runemastered Vampiric Longsword').some((row) => /Fangs of Agnar/.test(row.text)));
    assert.ok(mods("Solerai's Radiance", 'Plate Belt').some((row) => /Blazing Glare/.test(row.text)));
    assert.equal(mods('Grip of Kulemak', 'Abyssal Signet').length, 3);
    assert.equal(
      one("SELECT COUNT(*) AS n FROM item_bases b JOIN item_classes c ON c.id = b.class_id WHERE c.name = 'Other' AND b.name = 'Steeltoe Boots'").n,
      0,
      'legacy Steeltoe Boots keeps the Boots class'
    );
  } finally {
    db.close();
  }
});

test('1.0.0c modifier overrides keep the general mod table and trade mapping current', () => {
  const db = new DatabaseSync(POE2_DB, { readOnly: true });
  const row = (key) =>
    db
      .prepare(
        `SELECT m.key, d.code AS domain, mt.text,
                (SELECT GROUP_CONCAT(ts.stat_id) FROM modifier_trade_stats ts WHERE ts.modifier_id = m.id) AS statIds
         FROM modifiers m JOIN modifier_domains d ON d.id = m.domain_id
         JOIN modifier_texts mt ON mt.modifier_id = m.id
         WHERE m.game_id = 'poe2' AND m.key = ?`
      )
      .get(key);
  try {
    const atsak = row('ModItemExclusive:UniquePoisonOnCrit1');
    assert.equal(atsak.text, 'Ambushing Hits inflict Poison');
    assert.equal(atsak.statIds, 'explicit.stat_2540310085');
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM modifier_texts WHERE text = 'Critical Hits Poison the enemy' AND modifier_id = (SELECT id FROM modifiers WHERE key = 'ModItemExclusive:UniquePoisonOnCrit1')").get().n,
      0,
      'the stale Atsak unique modifier text is replaced, not duplicated'
    );

    const igniferis = row('ModItemExclusive:UniqueRecoverLifeBasedOnRegen1');
    assert.equal(
      igniferis.text,
      'Every 4 seconds, Recover 4 Life for every 0.5 Life Recovery per second from Regeneration'
    );
    assert.equal(igniferis.statIds, 'explicit.stat_2262081212');
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM modifier_texts WHERE text LIKE 'Every 4 seconds, Recover 1 Life for every 0.2%'").get().n,
      0
    );

    const bloodMarked = row('GameMods:ConquerorsAmuletOpeningStrikeLeech1');
    assert.equal(bloodMarked.text, 'Opening Blows Leech 30% of Physical Attack Damage as Life');
    assert.equal(bloodMarked.domain, 'explicit_suffix');
    assert.equal(bloodMarked.statIds, 'explicit.stat_2352969338');
    // The unknown-owner 1.0.0c unique-generation mod is deliberately not
    // attached to a made-up item.
    assert.equal(row('GameMods:UniqueColdDamageOnWeapon1'), undefined);
  } finally {
    db.close();
  }
});

test('Prospero Coins parse, resolve AssassinCoin hashes and query by base type', () => {
  // The trade site has no Coin category (only accessory/amulet/belt/ring), so
  // the base type is the correct filter. categoryFor('Coin') stays null.
  assert.equal(categoryFor('Coin', null, 'poe2'), null);
  const raw = [
    'Item Class: Coin',
    'Rarity: Rare',
    'Doom Charm',
    "Prospero's Coin",
    '--------',
    'Requirements:',
    'Level: 60',
    '--------',
    'Item Level: 80',
    '--------',
    '12% increased Global Armour, Evasion and Energy Shield',
    '21% increased Damage with Ambushing Skills',
    '--------'
  ].join('\n');
  const parsed = parseItem(raw, { game: 'poe2' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.item.itemClass, 'Coin');
  assert.equal(parsed.item.baseType, "Prospero's Coin");
  const engine = getEngine('poe2');
  const recognition = engine.recognize(parsed.item);
  const ids = recognition.stats.map((stat) => stat.classification?.tradeStat?.stat_id);
  assert.deepEqual(ids, ['explicit.stat_1177404658', 'explicit.stat_4245807640']);
  const query = buildQuery(
    parsed.item,
    recognition.stats.map((stat) => ({ id: stat.classification.tradeStat.stat_id, min: null })),
    { game: 'poe2', category: categoryFor(parsed.item.itemClass, null, 'poe2') }
  );
  assert.equal(query.query.type, "Prospero's Coin");
  assert.equal(query.query.filters?.type_filters?.filters?.category, undefined);
});

test('the refreshed PoB v0.26.0 data restores base implicit skills and coin mods', () => {
  const db = new DatabaseSync(POE2_DB, { readOnly: true });
  const one = (sql) => db.prepare(sql).get().n;
  assert.equal(one("SELECT COUNT(*) AS n FROM modifiers WHERE origin = 'ModAssassinCoin'"), 319);
  assert.equal(
    one("SELECT COUNT(DISTINCT m.id) AS n FROM modifiers m JOIN modifier_trade_stats t ON t.modifier_id = m.id WHERE m.origin = 'ModAssassinCoin'"),
    318,
    'all coin mods except the disabled Blackened Heart hash are trade-mapped'
  );
  const coinBase = db
    .prepare("SELECT c.name AS class FROM item_bases b JOIN item_classes c ON c.id = b.class_id WHERE b.name = ?")
    .get("Prospero's Coin");
  assert.equal(coinBase.class, 'Coin');
  for (const [text, minimum] of [
    ['Grants Skill: Parry', 100],
    ['Grants Skill: Raise Shield', 90],
    ['Grants Skill: Shrapnel Trap', 20]
  ]) {
    const count = db
      .prepare('SELECT COUNT(*) AS n FROM modifier_texts WHERE text = ?')
      .get(text).n;
    assert.ok(count >= minimum, `${text} has ${count} modifier rows`);
    const bases = db
      .prepare('SELECT COUNT(*) AS n FROM item_bases WHERE implicit LIKE ?')
      .get(`%${text}%`).n;
    assert.ok(bases >= minimum, `${text} is present on ${bases} bases`);
  }
  db.close();
});

test('gem refresh removes the PoB Catharsis entry and adds Soul Crystal', () => {
  const db = new DatabaseSync(POE2_DB, { readOnly: true });
  const keys = db.prepare('SELECT gem_key, name FROM poe2_gems').all();
  assert.ok(keys.some((row) => row.gem_key === 'Metadata/Items/Gems/SkillGemSoulCrystal'));
  assert.ok(keys.some((row) => /Soul Crystal/.test(row.name)));
  // The old PoB support-gem key is gone; the 1.0.0 game base row that the
  // authoritative base pass still adds is reported as a remaining gap.
  assert.ok(!keys.some((row) => row.gem_key === 'Metadata/Items/Gems/SkillGemCatharsisSupport'));
  assert.equal(keys.length, JSON.parse(fs.readFileSync(new URL('../data/poe2/db/build-manifest.json', import.meta.url))).counts.gems);
  db.close();
});
