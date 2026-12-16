import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Default to the tracked-in-repo local export (data/poe2/game). Earlier versions
// defaulted to .tools/poe2-data-current, which is a pre-1.0 snapshot; running
// `npm run compare:poe2-game` without arguments therefore compared the 1.0
// database against 0.5.5 data and reported noisy, misleading gaps.
const gameDir = path.resolve(process.argv[2] || 'data/poe2/game');
const db = new DatabaseSync(path.resolve('data/poe2/db/nyxih-poe2.sqlite'), { readOnly: true });
const read = (name) => JSON.parse(fs.readFileSync(path.join(gameDir, name), 'utf8'));
const readData = (name) => {
  const min = path.join(gameDir, `${name}.min.json`);
  const full = path.join(gameDir, `${name}.json`);
  return JSON.parse(fs.readFileSync(fs.existsSync(min) ? min : full, 'utf8'));
};
const readOptional = (name) => {
  try {
    return fs.readFileSync(path.join(gameDir, name), 'utf8');
  } catch {
    return null;
  }
};

const baseItems = readData('base_items');
const itemClasses = readData('item_classes');
const mods = readData('mods');
const uniques = readData('uniques');
let gameMeta = {};
try {
  gameMeta = read('meta.json');
} catch {
  /* optional */
}
const gameVersion = readOptional('version.txt')?.trim() || gameMeta.version || null;

const dbBases = new Set(db.prepare('SELECT name FROM item_bases').all().map((row) => row.name));
const dbGems = db.prepare('SELECT gem_key, game_item_id, name FROM poe2_gems').all();
const dbGemKeys = new Set();
for (const row of dbGems) {
  if (row.gem_key) dbGemKeys.add(row.gem_key);
  if (row.game_item_id) dbGemKeys.add(row.game_item_id);
}
const dbUniques = new Set(db.prepare('SELECT name FROM unique_items').all().map((row) => row.name));

const className = (id) => itemClasses[id]?.name || id;
const missingByClass = new Map();
const missingGems = [];
let released = 0;
let missing = 0;
let gems = 0;
for (const [metadataId, base] of Object.entries(baseItems)) {
  if (base.release_state === 'unreleased') continue;
  released += 1;
  const cls = className(base.item_class);
  const isGem = /gem/i.test(cls);
  if (isGem) {
    gems += 1;
    // Gem rows are keyed by the game metadata id; display names vary between
    // the gem (e.g. "Toxic Pustules") and its base type ("Poison Pustule").
    if (!dbGemKeys.has(metadataId)) {
      missingGems.push({ metadataId, name: base.name || null, class: cls });
    }
  }
  if (!base.name || dbBases.has(base.name)) continue;
  missing += 1;
  missingByClass.set(cls, (missingByClass.get(cls) || 0) + 1);
}

const expected = JSON.parse(fs.readFileSync('data/poe2/expected/1.0-uniques.json', 'utf8'));
let untraded = [];
try {
  untraded = JSON.parse(fs.readFileSync('data/poe2/expected/1.0-untraded.json', 'utf8'));
} catch {
  untraded = [];
}
const untradedSet = new Set(untraded);
const gameUniqueNames = new Set(Object.values(uniques).map((entry) => entry.name).filter(Boolean));
const gameUniquesMissingFromDb = [...gameUniqueNames].filter((name) => !dbUniques.has(name)).sort();
const unexpectedMissingUniques = gameUniquesMissingFromDb.filter((name) => !untradedSet.has(name));

const report = {
  gameDir,
  gameDataVersion: gameVersion,
  gameBuild: gameMeta.build || null,
  database: {
    bases: dbBases.size,
    gems: dbGems.length,
    gemKeys: dbGemKeys.size,
    uniqueItems: db.prepare('SELECT COUNT(*) AS n FROM unique_items').get().n,
    uniqueNames: dbUniques.size,
    modifiers: db.prepare('SELECT COUNT(*) AS n FROM modifiers').get().n
  },
  game: {
    releasedBases: released,
    gemBaseItems: gems,
    uniqueDefinitions: Object.keys(uniques).length,
    uniqueNames: gameUniqueNames.size,
    modifiers: Object.keys(mods).length
  },
  missing: {
    bases: missing,
    gems: missingGems.length,
    gemsList: missingGems,
    byClass: [...missingByClass.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30)
  },
  uniqueIdentities: {
    missingFromDb: gameUniquesMissingFromDb,
    untradedMissing: gameUniquesMissingFromDb.filter((name) => untradedSet.has(name)),
    unexpectedMissing: unexpectedMissingUniques
  },
  expectedUniques: {
    expected: expected.length,
    inGameData: expected.filter((name) => gameUniqueNames.has(name)).length,
    inDatabase: expected.filter((name) => dbUniques.has(name)).length,
    missingFromGameData: expected.filter((name) => !gameUniqueNames.has(name)),
    missingFromDatabase: expected.filter((name) => !dbUniques.has(name))
  }
};
console.log(JSON.stringify(report, null, 2));
if (missing || missingGems.length || unexpectedMissingUniques.length) process.exitCode = 1;
db.close();
