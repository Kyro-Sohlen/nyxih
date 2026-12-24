import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { normalizeText } = require('../src/main/trade/stats.js');
const aptStats =
  process.argv[2] ||
  path.resolve(root, '..', 'awakened-poe-trade', 'renderer', 'public', 'data', 'en', 'stats.ndjson');

const entries = new Map();
let skippedConflicts = 0;
for (const line of fs.readFileSync(aptStats, 'utf8').trim().split('\n')) {
  const stat = JSON.parse(line);
  if (stat.resolve) continue;
  for (const matcher of stat.matchers || []) {
    if (matcher.negate || !matcher.string) continue;
    const key = normalizeText(matcher.string);
    if (!entries.has(key)) entries.set(key, { text: matcher.string, ids: {} });
    const entry = entries.get(key);
    for (const [type, ids] of Object.entries(stat.trade?.ids || {})) {
      entry.ids[type] = entry.ids[type] || new Set();
      for (const id of ids) entry.ids[type].add(id);
    }
  }
}

const out = {};
for (const [key, entry] of [...entries].sort(([a], [b]) => a.localeCompare(b))) {
  const conflicting = Object.values(entry.ids).some(
    (ids) => new Set([...ids].map((id) => String(id).split('_').pop())).size > 1
  );
  if (conflicting) {
    skippedConflicts++;
    continue;
  }
  out[key] = {
    ids: Object.fromEntries(
      Object.entries(entry.ids)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([type, ids]) => [type, [...ids].sort()])
    )
  };
}

const target = path.join(root, 'src', 'main', 'trade', 'apt-matcher-wordings.json');
fs.writeFileSync(
  target,
  JSON.stringify({
    source: 'Awakened PoE Trade renderer/public/data/en/stats.ndjson matcher strings',
    entries: out
  }) + '\n'
);
console.log(`wrote ${Object.keys(out).length} APT matcher wordings; skipped ${skippedConflicts} conflicting entries`);
