import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';

// One-time/local seed builder for the PoE2 unique names that have no modifier
// rows in the bundled database. It reads identified GGG listings through the
// normal trade limiter; it does not bypass rate limits. Run only when refreshing
// the local unique-layout snapshot.
//
// Usage: node scripts/fetch-poe2-unique-layout-seed.mjs

const require = createRequire(import.meta.url);
const { fetchLayout } = require('../src/main/trade/unique-layouts.js');

const DB = path.resolve('data/poe2/db/nyxih-poe2.sqlite');
const OUTPUT = path.resolve('data/poe2/unique-layouts-seed.json');
const MANUAL = path.resolve('data/poe2/unique-layouts-manual.json');
const CACHE_DIR = path.resolve('.tools/unique-seed-cache');
const PROGRESS = path.resolve('.tools/unique-seed-progress.json');
const LEAGUE = process.env.NYXIH_UNIQUE_SEED_LEAGUE || 'Conquerors of Wraeclast';
const FALLBACK_LEAGUE = process.env.NYXIH_UNIQUE_SEED_FALLBACK_LEAGUE || 'Standard';
const RUNTIME_ONLY = new Set([
  'against the darkness',
  'flesh crucible',
  'from nothing',
  'heart of the well',
  'megalomaniac',
  "pale sovereign's demand",
  'prism of belief'
]);
const NO_MOD_UNIQUES = new Set(['tabula rasa']);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function nameKey(name) {
  return String(name || '').trim().toLowerCase();
}

async function fetchWithRetry(name, baseType, league) {
  let last = null;
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      return await fetchLayout(
        { rarity: 'unique', name, baseType },
        { league, cacheDir: CACHE_DIR, game: 'poe2' }
      );
    } catch (error) {
      last = error;
      if (error?.code !== 'rate-limited') {
        console.log(`  ${name}: ${error?.message || error}`);
        return null;
      }
      const wait = Math.min(300, Number(error.retryAfter) || 30) + 5;
      console.log(`  ${name}: rate-limited, waiting ${wait}s (attempt ${attempt}/6)`);
      await sleep(wait * 1000);
    }
  }
  if (last) console.log(`  ${name}: gave up: ${last.message}`);
  return null;
}

const db = new DatabaseSync(DB, { readOnly: true });
let rows = db
  .prepare(
    `SELECT u.name, b.name AS base_name
     FROM unique_items u
     LEFT JOIN item_bases b ON b.id = u.base_id
     WHERE NOT EXISTS (SELECT 1 FROM unique_mods m WHERE m.unique_id = u.id)
       AND NOT EXISTS (
         SELECT 1
         FROM unique_items u2
         JOIN unique_mods m2 ON m2.unique_id = u2.id
         WHERE u2.name = u.name
       )
     ORDER BY u.name, u.id`
  )
  .all();
db.close();

const chosen = new Map();
for (const row of rows) {
  const key = nameKey(row.name);
  if (!key || RUNTIME_ONLY.has(key) || NO_MOD_UNIQUES.has(key)) continue;
  if (!chosen.has(key)) chosen.set(key, row);
  else {
    // Prefer a normal base over Runemastered/Runeforged-looking variants.
    const current = chosen.get(key);
    if (/^(?:runemastered|runeforged)\b/i.test(current.base_name || '') &&
        !/^(?:runemastered|runeforged)\b/i.test(row.base_name || '')) {
      chosen.set(key, row);
    }
  }
}

const existing = fs.existsSync(OUTPUT)
  ? JSON.parse(fs.readFileSync(OUTPUT, 'utf8'))
  : { schema: 2, game: 'poe2', layouts: {}, failures: [] };
const manual = fs.existsSync(MANUAL) ? JSON.parse(fs.readFileSync(MANUAL, 'utf8')) : {};
const manualKeys = new Set(Object.keys(manual));
const layouts = { ...(existing.layouts || {}) };
const failures = new Map((existing.failures || []).map((f) => [nameKey(f.name), f]));
const progress = { startedAt: new Date().toISOString(), league: LEAGUE, done: [], failed: [] };

console.log(`Fetching ${chosen.size} unique layouts for ${LEAGUE} (${rows.length} missing rows)`);
for (const [key, row] of chosen) {
  if (manualKeys.has(key)) {
    console.log(`= ${row.name} (manual override)`);
    failures.delete(key);
    progress.done.push(row.name);
    continue;
  }
  if (layouts[key]) {
    console.log(`= ${row.name} (seed exists)`);
    progress.done.push(row.name);
    continue;
  }
  console.log(`+ ${row.name} — ${row.base_name}`);
  let layout = await fetchWithRetry(row.name, row.base_name, LEAGUE);
  let usedLeague = LEAGUE;
  if (!layout) {
    layout = await fetchWithRetry(row.name, row.base_name, FALLBACK_LEAGUE);
    usedLeague = FALLBACK_LEAGUE;
  }
  if (layout) {
    layouts[key] = { ...layout, seedLeague: usedLeague, seededAt: new Date().toISOString() };
    failures.delete(key);
    progress.done.push(row.name);
    console.log(`  ok ${layout.mods?.length || 0} mods (${usedLeague})`);
  } else {
    failures.set(key, { name: row.name, base: row.base_name, at: new Date().toISOString() });
    progress.failed.push(row.name);
    console.log('  no identified layout');
  }
  fs.mkdirSync(path.dirname(PROGRESS), { recursive: true });
  fs.writeFileSync(PROGRESS, JSON.stringify(progress, null, 2) + '\n', 'utf8');
}

const seed = {
  schema: 2,
  game: 'poe2',
  source: 'GGG trade2 identified listings',
  league: LEAGUE,
  generatedAt: new Date().toISOString(),
  layouts,
  failures: [...failures.values()]
};
fs.writeFileSync(OUTPUT, JSON.stringify(seed, null, 2) + '\n', 'utf8');
console.log(`wrote ${Object.keys(layouts).length} layouts to ${OUTPUT}`);
console.log(`failures: ${seed.failures.length}`);
