#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = process.env.NYXIH_CACHE_DIR || path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Nyxih', 'cache');
const offline = process.argv.includes('--offline');
const DATA = {
  poe1: 'https://www.pathofexile.com/api/trade/data/stats',
  poe2: 'https://www.pathofexile.com/api/trade2/data/stats'
};

async function officialGroups(game) {
  const cached = path.join(cacheDir, `trade-stats-${game}.json`);
  if (fs.existsSync(cached)) {
    const parsed = JSON.parse(fs.readFileSync(cached, 'utf8'));
    // Release-gate audit: always compare against the live official dictionary
    // by default. Cache is used only when the operator explicitly passes
    // --offline; a time-based shortcut can miss newly published stat IDs.
    if (offline && Array.isArray(parsed.groups) && parsed.groups.length) return parsed.groups;
  }
  const response = await fetch(DATA[game], {
    headers: { 'User-Agent': 'Nyxih trade-stat coverage audit (+https://github.com/Kyro-Sohlen/nyxih)' }
  });
  if (!response.ok) throw new Error(`${game}: official trade stats returned ${response.status}`);
  const payload = await response.json();
  const groups = payload.result || [];
  if (!groups.length) throw new Error(`${game}: official trade stats came back empty`);
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(cached, JSON.stringify({ fetchedAt: Date.now(), groups }), 'utf8');
  return groups;
}

function localStatIds(game) {
  const file = path.join(root, 'data', game, 'db', `nyxih-${game}.sqlite`);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return new Set(db.prepare('select distinct stat_id from trade_stat_texts').all().map((row) => row.stat_id));
  } finally {
    db.close();
  }
}

const report = { generatedAt: new Date().toISOString(), games: {} };
for (const game of ['poe1', 'poe2']) {
  const groups = await officialGroups(game);
  const official = new Map();
  for (const group of groups) {
    for (const entry of group.entries || []) {
      if (!entry?.id) continue;
      official.set(entry.id, { type: group.id, text: entry.text || '' });
    }
  }
  const local = localStatIds(game);
  const missing = [...official.entries()]
    .filter(([id]) => !local.has(id))
    .map(([id, entry]) => ({ id, type: entry.type, text: entry.text }))
    .sort((a, b) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id));
  const stale = [...local].filter((id) => !official.has(id)).sort();
  const byType = {};
  for (const entry of missing) byType[entry.type] = (byType[entry.type] || 0) + 1;
  report.games[game] = {
    officialIds: official.size,
    localIds: local.size,
    covered: official.size - missing.length,
    missingCount: missing.length,
    staleCount: stale.length,
    missingByType: byType,
    missing,
    stale
  };
}

fs.mkdirSync(path.join(root, '.tools'), { recursive: true });
fs.writeFileSync(path.join(root, '.tools', 'trade-stat-coverage.json'), JSON.stringify(report, null, 2), 'utf8');

const lines = [
  '# Official trade-stat coverage',
  '',
  `Generated: ${report.generatedAt}`,
  '',
  'Source: official GGG trade stat dictionaries compared against each local',
  '`trade_stat_texts` SQLite table. This is an audit report — gaps are listed,',
  'never automatically guessed or filled.',
  ''
];
for (const [game, data] of Object.entries(report.games)) {
  lines.push(`## ${game.toUpperCase()}`, '', `- Official IDs: **${data.officialIds}**`, `- Local IDs: **${data.localIds}**`, `- Missing official IDs: **${data.missingCount}**`, `- Stale local IDs: **${data.staleCount}**`, '');
  if (data.missingCount) {
    lines.push('| Type | ID | Official text |', '| --- | --- | --- |');
    for (const entry of data.missing) lines.push(`| ${entry.type} | \`${entry.id}\` | ${entry.text.replace(/\|/g, '\\|').replace(/\n/g, ' ')} |`);
    lines.push('');
  }
  if (data.staleCount) {
    lines.push('### Stale local IDs', '', ...data.stale.map((id) => `- \`${id}\``), '');
  }
}
fs.writeFileSync(path.join(root, 'docs', 'TRADE_STAT_COVERAGE.md'), lines.join('\n'), 'utf8');
console.log(JSON.stringify(Object.fromEntries(Object.entries(report.games).map(([game, data]) => [game, { official: data.officialIds, local: data.localIds, missing: data.missingCount, stale: data.staleCount, byType: data.missingByType }])), null, 2));
