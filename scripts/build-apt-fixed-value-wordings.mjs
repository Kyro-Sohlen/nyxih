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
    const text = matcher.string;
    if (matcher.value === undefined || matcher.negate || !text || text.includes('#') || text.includes('\n')) {
      continue;
    }
    const key = normalizeText(text);
    if (!entries.has(key)) entries.set(key, { values: new Set(), ids: {} });
    const entry = entries.get(key);
    entry.values.add(matcher.value);
    for (const [type, ids] of Object.entries(stat.trade?.ids || {})) {
      entry.ids[type] = entry.ids[type] || new Set();
      for (const id of ids) entry.ids[type].add(id);
    }
  }
}

const out = {};
for (const [key, entry] of [...entries].sort(([a], [b]) => a.localeCompare(b))) {
  if (entry.values.size !== 1) {
    skippedConflicts++;
    continue;
  }
  out[key] = {
    value: [...entry.values][0],
    ids: Object.fromEntries(
      Object.entries(entry.ids)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([type, ids]) => [type, [...ids].sort()])
    )
  };
}

const target = path.join(root, 'src', 'main', 'trade', 'apt-fixed-value-wordings.json');
fs.writeFileSync(
  target,
  JSON.stringify({
    source: 'Awakened PoE Trade renderer/public/data/en/stats.ndjson fixed-value matcher strings',
    entries: out
  }) + '\n'
);
console.log(`wrote ${Object.keys(out).length} fixed-value wordings; skipped ${skippedConflicts} conflicting-value entries`);
