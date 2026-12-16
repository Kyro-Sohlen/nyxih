import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const dbFile = path.resolve('data/poe2/db/nyxih-poe2.sqlite');
const manifestFile = path.resolve('data/poe2/db/build-manifest.json');
const expectedFile = path.resolve('data/poe2/expected/1.0-uniques.json');
const untradedFile = path.resolve('data/poe2/expected/1.0-untraded.json');
const db = new DatabaseSync(dbFile, { readOnly: true });
const one = (sql, ...params) => db.prepare(sql).get(...params);
const all = (sql, ...params) => db.prepare(sql).all(...params);
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const meta = Object.fromEntries(all('SELECT key, value FROM dataset_meta').map((row) => [row.key, row.value]));
const manifest = readJson(manifestFile);
const expected = readJson(expectedFile);
let untraded = [];
try {
  untraded = readJson(untradedFile);
} catch {
  untraded = [];
}
const knownUniques = new Set(
  all(`
    SELECT DISTINCT u.name
    FROM unique_items u
    JOIN item_bases b ON b.id = u.base_id
  `).map((row) => row.name)
);
const knownUniquesWithMods = new Set(
  all(`
    SELECT DISTINCT u.name
    FROM unique_items u
    WHERE EXISTS (SELECT 1 FROM unique_mods m WHERE m.unique_id = u.id)
  `).map((row) => row.name)
);
const uniqueNamesWithAnyMods = new Set(
  all(`
    SELECT DISTINCT u.name
    FROM unique_items u
    JOIN unique_mods m ON m.unique_id = u.id
  `).map((row) => row.name)
);
const allUniqueNames = new Set(all('SELECT DISTINCT name FROM unique_items').map((row) => row.name));
const missingExpected = expected.filter((name) => !knownUniques.has(name));
const missingLayouts = expected.filter((name) => !knownUniquesWithMods.has(name));

// Playable game identities: the 1.0 client lists 509 unique names. The six
// unreleased untraded additions (expected/1.0-untraded.json) are not mapped to
// a base/trade item yet; every other game name must exist in the matrix.
const gameData = manifest.gameData || null;
const gameDataDir = gameData?.dir ? path.resolve(gameData.dir) : null;
let gameUniqueNames = new Set();
let gameDataVersionFile = null;
const gameDataFiles = [];
if (gameDataDir && fs.existsSync(gameDataDir)) {
  try {
    gameUniqueNames = new Set(
      Object.values(readJson(path.join(gameDataDir, 'uniques.json'))).map((entry) => entry.name).filter(Boolean)
    );
  } catch {
    /* reported below */
  }
  try {
    gameDataVersionFile = fs.readFileSync(path.join(gameDataDir, 'version.txt'), 'utf8').trim();
  } catch {
    /* optional */
  }
  for (const entry of gameData?.files || []) {
    const file = path.join(gameDataDir, entry.file);
    gameDataFiles.push({
      file: entry.file,
      present: fs.existsSync(file),
      sha256: fs.existsSync(file) ? sha256(file) : null,
      expected: entry.sha256
    });
  }
}
const gameUniquesMissing = [...gameUniqueNames].filter((name) => !allUniqueNames.has(name)).sort();
const untradedSet = new Set(untraded);
const untradedMissing = gameUniquesMissing.filter((name) => untradedSet.has(name));
const unexpectedGameUniquesMissing = gameUniquesMissing.filter((name) => !untradedSet.has(name));
const gameDataHashMismatches = gameDataFiles.filter(
  (entry) => !entry.present || entry.sha256 !== entry.expected
);

// Allowed origins are PoB Mod*/BaseImplicit plus the authoritative game-mod
// importer. Anything else (e.g. the carried-over PoE 1 ClusterJewels file) is
// foreign and must not be in the PoE 2 matrix.
const ALLOWED_ORIGIN = /^(?:Mod[A-Za-z0-9]+|BaseImplicit|GameMods)$/;
const origins = all('SELECT origin, COUNT(*) AS n FROM modifiers GROUP BY origin ORDER BY n DESC');
const foreignOrigins = origins.filter((row) => row.origin === 'ClusterJewels' || !ALLOWED_ORIGIN.test(row.origin || ''));
const placeholderUniques = all(
  "SELECT name, COUNT(*) AS n FROM unique_items WHERE upper(trim(name)) = 'INCOMPLETE' GROUP BY name"
);
const clusterRules = one("SELECT COUNT(*) AS n FROM cluster_rules WHERE game_id = 'poe2'").n;
const invertedUniqueRanges = one(
  'SELECT COUNT(*) AS n FROM unique_mods WHERE min_value IS NOT NULL AND max_value IS NOT NULL AND min_value > max_value'
).n;
const missingTradeStatRefs = one(
  'SELECT COUNT(*) AS n FROM modifier_trade_stats t WHERE NOT EXISTS (SELECT 1 FROM trade_stat_texts ts WHERE ts.stat_id = t.stat_id)'
).n;
const untradeableUniqueNames = [...allUniqueNames].filter((name) => !uniqueNamesWithAnyMods.has(name)).sort();

const report = {
  game: meta.game,
  dataEra: meta.data_era,
  schemaVersion: meta.schema_version,
  source: `${meta.source_repository}@${meta.source_commit?.slice(0, 8)}`,
  sourceDate: meta.source_commit_date,
  databaseSha256: sha256(dbFile),
  manifestSha256: manifest.databaseSha256,
  integrity: one('PRAGMA integrity_check').integrity_check,
  gameDataVersion: manifest.gameDataVersion || null,
  gameData: gameData
    ? {
        dir: gameData.dir,
        source: gameData.source,
        version: gameData.version,
        build: gameData.build,
        extractedAt: gameData.extractedAt,
        versionFile: gameDataVersionFile,
        filesVerified: gameDataFiles.length - gameDataHashMismatches.length,
        filesTotal: gameDataFiles.length,
        hashMismatches: gameDataHashMismatches
      }
    : null,
  tradeCaches: manifest.tradeCaches || null,
  items: one('SELECT COUNT(*) AS n FROM item_bases').n,
  gems: one('SELECT COUNT(*) AS n FROM poe2_gems').n,
  uniqueItems: one('SELECT COUNT(*) AS n FROM unique_items').n,
  uniqueNames: allUniqueNames.size,
  uniqueVariants: one('SELECT COUNT(*) AS n FROM unique_variants').n,
  uniqueMods: one('SELECT COUNT(*) AS n FROM unique_mods').n,
  uniqueNamesWithLayouts: uniqueNamesWithAnyMods.size,
  uniqueNamesWithoutLayouts: untradeableUniqueNames.length,
  modifiers: one('SELECT COUNT(*) AS n FROM modifiers').n,
  modifierTexts: one('SELECT COUNT(*) AS n FROM modifier_texts').n,
  tradeMappings: one('SELECT COUNT(*) AS n FROM modifier_trade_stats').n,
  tradeStats: {
    rows: one('SELECT COUNT(*) AS n FROM trade_stat_texts').n,
    statIds: one('SELECT COUNT(DISTINCT stat_id) AS n FROM trade_stat_texts').n
  },
  unmappedMods: one('SELECT COUNT(*) AS n FROM modifiers m WHERE NOT EXISTS (SELECT 1 FROM modifier_trade_stats t WHERE t.modifier_id = m.id)').n,
  unmappedByDomain: all(`
    SELECT d.code, COUNT(*) AS n
    FROM modifiers m JOIN modifier_domains d ON d.id = m.domain_id
    WHERE NOT EXISTS (SELECT 1 FROM modifier_trade_stats t WHERE t.modifier_id = m.id)
    GROUP BY d.code ORDER BY n DESC
  `),
  origins,
  basesWithoutClass: one('SELECT COUNT(*) AS n FROM item_bases WHERE class_id IS NULL').n,
  uniquesWithoutBase: one('SELECT COUNT(*) AS n FROM unique_items u LEFT JOIN item_bases b ON b.id = u.base_id WHERE b.id IS NULL').n,
  modifiersWithoutText: one('SELECT COUNT(*) AS n FROM modifiers m WHERE NOT EXISTS (SELECT 1 FROM modifier_texts t WHERE t.modifier_id = m.id)').n,
  placeholderUniques,
  foreignModifierOrigins: foreignOrigins,
  clusterRules,
  invertedUniqueRanges,
  missingTradeStatRefs,
  gameIds: all('SELECT kind, COUNT(*) AS n FROM poe2_game_ids GROUP BY kind ORDER BY kind'),
  expectedUniques: {
    expected: expected.length,
    found: expected.length - missingExpected.length,
    withMods: expected.length - missingLayouts.length,
    missing: missingExpected,
    missingLayouts
  },
  gameUniques: {
    game: gameUniqueNames.size,
    inDatabase: gameUniqueNames.size - gameUniquesMissing.length,
    missing: gameUniquesMissing,
    untradedMissing,
    unexpectedMissing: unexpectedGameUniquesMissing
  },
  uniqueNamesWithoutLayoutsList: untradeableUniqueNames,
  classes: all('SELECT c.name, COUNT(b.id) AS bases FROM item_classes c LEFT JOIN item_bases b ON b.class_id = c.id GROUP BY c.id ORDER BY bases DESC, c.name'),
  domains: all('SELECT d.code, COUNT(m.id) AS mods FROM modifier_domains d LEFT JOIN modifiers m ON m.domain_id = d.id GROUP BY d.id ORDER BY mods DESC')
};

const failures = [];
if (report.integrity !== 'ok') failures.push(`integrity check: ${report.integrity}`);
if (report.databaseSha256 !== report.manifestSha256) failures.push('manifest databaseSha256 does not match the database');
if (report.basesWithoutClass) failures.push(`${report.basesWithoutClass} bases without a class`);
if (report.uniquesWithoutBase) failures.push(`${report.uniquesWithoutBase} uniques without a base`);
if (report.modifiersWithoutText) failures.push(`${report.modifiersWithoutText} modifiers without text`);
if (report.dataEra === '1.0' && report.expectedUniques.missing.length) {
  failures.push(`missing expected uniques: ${report.expectedUniques.missing.join(', ')}`);
}
if (placeholderUniques.length) failures.push('INCOMPLETE trade placeholders imported as unique items');
if (foreignOrigins.length || clusterRules) {
  failures.push(`foreign/legacy rows present: origins=${foreignOrigins.map((row) => row.origin).join(',') || 'none'} clusterRules=${clusterRules}`);
}
if (invertedUniqueRanges) failures.push(`${invertedUniqueRanges} unique mods have min_value > max_value`);
if (missingTradeStatRefs) failures.push(`${missingTradeStatRefs} trade mappings point to unknown stat ids`);
if (unexpectedGameUniquesMissing.length) {
  failures.push(`game unique identities missing outside the untraded list: ${unexpectedGameUniquesMissing.join(', ')}`);
}
if (gameDataHashMismatches.length) {
  failures.push(`game data files differ from manifest provenance: ${gameDataHashMismatches.map((entry) => entry.file).join(', ')}`);
}
if (gameDataVersionFile && manifest.gameDataVersion && gameDataVersionFile !== manifest.gameDataVersion) {
  failures.push(`game data version mismatch: dir=${gameDataVersionFile} manifest=${manifest.gameDataVersion}`);
}
for (const [key, actual] of [
  ['items', report.items],
  ['gems', report.gems],
  ['mods', report.modifiers],
  ['uniques', report.uniqueItems]
]) {
  if (manifest.counts?.[key] !== actual) {
    failures.push(`manifest count ${key}=${manifest.counts?.[key]} != ${actual}`);
  }
}

// Keep the report shape predictable for older readers while adding the new
// gate fields; failures are printed last and set the process exit code.
report.failures = failures;
console.log(JSON.stringify(report, null, 2));
if (failures.length) process.exitCode = 1;
db.close();
