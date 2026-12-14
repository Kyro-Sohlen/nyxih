/**
 * Offline audit of trade stat handling against the local data we already have:
 *   - cached GGG trade stat table (%APPDATA%/Nyxih/cache/trade-stats-*.json)
 *   - the PoE1/PoE2 crafting matrix SQLite databases
 *
 * Checks:
 *   1. Every "(Local)" trade stat resolves from its printed text to the same
 *      type + id (implicit stays implicit, rune stays rune, fractured stays
 *      fractured, …).
 *   2. Every global stat row that has a local twin switches to that twin when
 *      local preference is on.
 *   3. PoE1 matrix DB local stats only exist on classes where our class rule
 *      prefers local (weapons; armour/shields for defences/block).
 *   4. PoE1 matrix DB trade mapping parity with the trade stat table.
 *
 * Usage: npm run audit:stats   (needs the app's cached trade stats + local DBs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildIndex, resolveMod, normalizeText } = require('../src/main/trade/stats.js');
const { preferLocalStat } = require('../src/main/trade/client.js');
const { getEngine } = require('../src/main/data/matrix/engine.js');
const { DatabaseSync } = require('node:sqlite');

const cacheDir = path.join(process.env.APPDATA || '', 'Nyxih', 'cache');
let failures = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

function note(text) {
  console.log(`      ${text}`);
}

function loadEntries(game) {
  const file = path.join(cacheDir, `trade-stats-${game}.json`);
  if (!fs.existsSync(file)) return null;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const groups = data.groups || [];
  const index = buildIndex(groups).byText;
  const entries = [];
  for (const group of groups) {
    for (const entry of group.entries || []) entries.push({ ...entry, type: group.id });
  }
  return { groups, index, entries };
}

function auditTradeStats(game) {
  const data = loadEntries(game);
  if (!data) {
    console.log(`SKIP  ${game}: no trade stat cache at ${cacheDir}`);
    return;
  }
  const { index, entries } = data;
  const local = entries.filter((entry) => /\(Local\)/i.test(entry.text || ''));
  const numberless = entries.filter((entry) => !/#/.test(entry.text || ''));
  const multi = entries.filter((entry) => ((entry.text || '').match(/#/g) || []).length >= 2);
  const options = entries.filter((entry) => /\|/.test(String(entry.id || '')));

  console.log(`\n== ${game} trade stats ==`);
  note(`entries ${entries.length} · local twins ${local.length} · numberless ${numberless.length} · multi-# ${multi.length} · option ${options.length}`);

  let localOk = 0;
  const localBad = [];
  for (const entry of local) {
    const printed = String(entry.text).replace(/\s*\(Local\)\s*$/i, '').trim();
    const resolved = resolveMod({ text: printed, type: entry.type, values: [] }, index, entry.type, {
      preferLocal: true,
      game
    });
    if (resolved && resolved.id === entry.id) localOk += 1;
    else localBad.push(`${entry.type} "${printed}" -> ${resolved ? `${resolved.id} (${resolved.type})` : 'null'} (want ${entry.id})`);
  }
  check(`${game}: printed roll resolves to its exact local stat`, localBad.length === 0, `${localOk}/${local.length}`);
  for (const line of localBad.slice(0, 8)) note(line);

  let pairs = 0;
  let pairsOk = 0;
  const pairBad = [];
  for (const entry of local) {
    const printed = String(entry.text).replace(/\s*\(Local\)\s*$/i, '').trim();
    const globals = (index.get(normalizeText(printed)) || []).filter((item) => item.type === entry.type);
    for (const global of globals) {
      pairs += 1;
      const resolved = resolveMod({ text: global.text, type: entry.type, values: [] }, index, entry.type, {
        preferLocal: true,
        game
      });
      if (resolved && resolved.id === entry.id) pairsOk += 1;
      else pairBad.push(`${global.text} -> ${resolved ? resolved.id : 'null'} (want ${entry.id})`);
    }
  }
  check(`${game}: global twin rows switch to the local twin`, pairBad.length === 0, `${pairsOk}/${pairs} rows`);
  for (const line of pairBad.slice(0, 8)) note(line);
}

function auditMatrixDb() {
  console.log('\n== PoE1 matrix DB ==');
  const dbFile = path.join(process.cwd(), 'data', 'poe1', 'db', 'nyxih-poe1.sqlite');
  if (!fs.existsSync(dbFile)) {
    console.log('SKIP  no PoE1 matrix database');
    return;
  }
  const db = new DatabaseSync(dbFile, { readOnly: true });
  const statTexts = new Set(db.prepare('SELECT stat_id FROM trade_stat_texts').all().map((row) => row.stat_id));
  const mapped = db.prepare('SELECT COUNT(*) c FROM modifier_trade_stats').get().c;
  const mappedIds = db.prepare('SELECT DISTINCT stat_id FROM modifier_trade_stats').all().map((row) => row.stat_id);
  const missing = mappedIds.filter((id) => !statTexts.has(id));
  check(
    'every modifier→trade mapping points at a known trade stat',
    missing.length === 0,
    `${mapped} rows · ${mappedIds.length} stat ids · ${statTexts.size} trade texts`
  );

  const cache = loadEntries('poe1');
  if (cache) {
    const cacheIds = new Set(cache.entries.map((entry) => entry.id));
    const dbOnly = [...statTexts].filter((id) => !cacheIds.has(id));
    const cacheOnly = [...cacheIds].filter((id) => !statTexts.has(id));
    const nonPseudoCacheOnly = cacheOnly.filter((id) => !/^pseudo\./.test(id));
    note(`DB-only stats ${dbOnly.length} · cache-only ${cacheOnly.length} (${nonPseudoCacheOnly.length} non-pseudo)`);
    // The cached GGG table comes from the live server and can be a few hotfixes
    // ahead of the local matrix build; a handful of added/removed stats is
    // expected. Every modifier→trade mapping still has to exist (checked above).
    check(
      'cache/DB stat drift is small (live table may be newer)',
      dbOnly.length <= 20 && nonPseudoCacheOnly.length <= 20,
      `DB-only ${dbOnly.length} · cache-only non-pseudo ${nonPseudoCacheOnly.length}`
    );
  }

  // Local stats can only be printed on weapon or armour/shield classes. Verify
  // our class rule against the actual base pools in the crafting database.
  const classes = new Map(db.prepare('SELECT id, name FROM item_classes').all().map((row) => [row.id, row.name]));
  const tagClasses = new Map();
  for (const base of db.prepare('SELECT class_id, tags_json FROM item_bases').all()) {
    let tags = {};
    try {
      tags = JSON.parse(base.tags_json || '{}');
    } catch {
      tags = {};
    }
    const cls = classes.get(base.class_id) || '?';
    for (const tag of Object.keys(tags)) {
      if (!tagClasses.has(tag)) tagClasses.set(tag, new Set());
      tagClasses.get(tag).add(cls);
    }
  }
  const modsByText = new Map();
  for (const row of db.prepare('SELECT modifier_id, stat_text FROM modifier_trade_stats').all()) {
    if (!modsByText.has(row.stat_text)) modsByText.set(row.stat_text, new Set());
    modsByText.get(row.stat_text).add(row.modifier_id);
  }
  const tagsByMod = new Map();
  for (const row of db.prepare('SELECT modifier_id, tag, weight FROM modifier_weight_tags').all()) {
    if (row.weight > 0) {
      if (!tagsByMod.has(row.modifier_id)) tagsByMod.set(row.modifier_id, new Set());
      tagsByMod.get(row.modifier_id).add(row.tag);
    }
  }
  const localTrade = new Set(
    (cache?.entries || []).filter((entry) => /\(Local\)/i.test(entry.text || '')).map((entry) => entry.text)
  );
  let pairs = 0;
  const missed = [];
  for (const entry of localTrade) {
    const stripped = entry.replace(/\s*\(Local\)\s*$/i, '');
    const modClasses = new Set();
    for (const modifierId of modsByText.get(entry) || []) {
      for (const tag of tagsByMod.get(modifierId) || []) {
        for (const cls of tagClasses.get(tag) || []) modClasses.add(cls);
      }
    }
    for (const cls of modClasses) {
      if (cls === 'Hidden Items') continue; // synthetic/internal class, not an item
      pairs += 1;
      if (!preferLocalStat(cls, stripped, 'explicit', 'poe1')) missed.push(`${cls} · ${entry}`);
    }
  }
  check('local preference matches every real local stat × class', missed.length === 0, `${pairs - missed.length}/${pairs} pairs`);
  for (const line of missed.slice(0, 8)) note(line);

  db.close();

  console.log('\n== PoE2 matrix DB ==');
  const db2File = path.join(process.cwd(), 'data', 'poe2', 'db', 'nyxih-poe2.sqlite');
  if (fs.existsSync(db2File)) {
    const db2 = new DatabaseSync(db2File, { readOnly: true });
    const tradeRows = db2.prepare('SELECT COUNT(*) c FROM modifier_trade_stats').get().c;
    note(`modifier→trade mappings in PoE2 DB: ${tradeRows} (trade classification comes from the cached GGG table)`);
    db2.close();
  }
}

function auditUniqueVariants() {
  console.log('\n== PoE1 unique variant metadata ==');
  const dbFile = path.join(process.cwd(), 'data', 'poe1', 'db', 'nyxih-poe1.sqlite');
  if (!fs.existsSync(dbFile)) {
    console.log('SKIP  no PoE1 matrix database');
    return;
  }
  const db = new DatabaseSync(dbFile, { readOnly: true });
  const ids = db.prepare('SELECT id FROM unique_items ORDER BY id').all().map((row) => row.id);
  db.close();
  const engine = getEngine('poe1');
  let choiceRows = 0;
  let variableRows = 0;
  let fixedRows = 0;
  let multiVariant = 0;
  let choiceUniques = 0;
  const bad = [];
  for (const id of ids) {
    const details = engine.uniqueDetails(id);
    if (!details || !details.rows.length) continue;
    if ((details.rows[0]?.variantCount || 1) > 1) multiVariant += 1;
    let hasChoice = false;
    for (const row of details.rows) {
      if (!Number.isFinite(row.variantCount) || typeof row.choice !== 'boolean' || typeof row.alwaysFixed !== 'boolean') {
        bad.push(`${details.name}: missing metadata on ${row.text}`);
        continue;
      }
      if (!row.appearsInAll && !row.choice) bad.push(`${details.name}: partial row not marked choice`);
      if (row.choice) {
        choiceRows += 1;
        hasChoice = true;
      } else if (row.variable) variableRows += 1;
      else if (row.alwaysFixed) fixedRows += 1;
    }
    if (hasChoice) choiceUniques += 1;
  }
  check(
    'every multi-variant unique row is classified as choice vs always-present',
    bad.length === 0,
    `${ids.length} uniques · ${multiVariant} multi-variant · ${choiceUniques} with choice rows · ${choiceRows} choice rows · ${variableRows} variable rows · ${fixedRows} fixed rows`
  );
  for (const line of bad.slice(0, 8)) note(line);
  const zana = engine.uniqueDetails(1087);
  const choiceTexts = new Set((zana?.rows || []).filter((row) => row.choice).map((row) => row.text));
  check(
    "Zana's Ingenuity random pool lines are marked as choices",
    choiceTexts.has('Elemental Resistances cannot be Penetrated') &&
      choiceTexts.has('Unaffected by Burning Ground') &&
      choiceTexts.has('20% increased maximum Energy Shield'),
    `${choiceTexts.size} distinct choice lines`
  );
}

auditTradeStats('poe1');
auditTradeStats('poe2');
auditMatrixDb();
auditUniqueVariants();

console.log(`\n${failures ? 'FAIL' : 'PASS'}  stat-handling audit (${failures} failed check${failures === 1 ? '' : 's'})`);
process.exit(failures ? 1 : 0);
