#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = new DatabaseSync(path.join(root, 'data', 'poe2', 'db', 'nyxih-poe2.sqlite'), { readOnly: true });
const localUniques = db.prepare('select name from unique_items order by name').all().map((row) => row.name);
db.close();
const poolDir = path.join(root, 'data', 'poe2', 'unique-mod-pools');
const poolNames = new Set(
  fs.readdirSync(poolDir).filter((file) => file.endsWith('.json'))
    .map((file) => JSON.parse(fs.readFileSync(path.join(poolDir, file), 'utf8')).unique)
);
const unstored = localUniques.filter((name) => !poolNames.has(name));
const report = { localUniqueIdentities: localUniques.length, storedModifierPools: poolNames.size, missingModifierKnowledge: unstored.length, unstored };
fs.mkdirSync(path.join(root, '.tools'), { recursive: true });
fs.writeFileSync(path.join(root, '.tools', 'unique-knowledge-coverage.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ localUniqueIdentities: report.localUniqueIdentities, storedModifierPools: report.storedModifierPools, missingModifierKnowledge: report.missingModifierKnowledge }));
