// Differential wording probe: EE2 PoE2 matcher/type pairs vs Nyxih's PoE2
// resolver on the real official PoE2 stat cache. APT is not used here.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildIndex, resolveMod } = require('../src/main/trade/stats.js');
const root = process.cwd();
const ee2File =
  process.env.EE2_STATS_FILE ||
  path.join(root, '.tools', 'Exiled-Exchange-2', 'dataParser', 'output', 'en', 'stats.ndjson');
const cacheFile = path.join(root, '.smoke', 'cache', 'trade-stats-poe2.json');
const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
const index = buildIndex(cached.groups || cached.result || []).byText;
const lines = fs.readFileSync(ee2File, 'utf8').trim().split('\n').map(JSON.parse);
const dispositionFile = path.join(root, 'docs', 'EE2_POE2_OFFICIAL_SELECTION_DISPOSITIONS.json');
const dispositions = JSON.parse(fs.readFileSync(dispositionFile, 'utf8')).dispositions || [];
const dispositionKeys = new Set(
  dispositions.map((entry) => `${entry.type}\u0000${entry.text}\u0000${entry.ee2Target}\u0000${entry.officialSelection}`)
);
let acceptedOfficialSelection = 0;
const num = (id) => String(id).replace(/^.*?\./, '').split('|')[0];
const officialText = new Map();
for (const group of cached.groups || cached.result || []) {
  for (const entry of group.entries || []) officialText.set(entry.id, entry.text);
}

const mismatches = [];
const excluded = [];
let total = 0;
let equivalentText = 0;
for (const stat of lines) {
  for (const matcher of stat.matchers || []) {
    if (!matcher.string) continue;
    const text = matcher.string.replace(/#/g, '3');
    for (const type of Object.keys(stat.trade?.ids || {})) {
      if (type === 'pseudo') continue;
      for (const expected of (stat.trade.ids[type] || []).slice(0, 1)) {
        total++;
        const expectedText = officialText.get(expected);
        let result = resolveMod({ text, type }, index, type, { game: 'poe2' });
        if (expectedText && /\(Local\)/i.test(expectedText)) {
          // EE2's expected target names the local defence/weapon stat; supply
          // the same item context the pricing path uses for such an item.
          result = resolveMod({ text, type }, index, type, {
            game: 'poe2',
            preferLocal: true,
            itemClass: 'Body Armours'
          });
        }
        const textMatches = (id) => officialText.get(id) === expectedText;
        if (
          result &&
          (num(result.id) === num(expected) ||
            textMatches(result.id) ||
            (result.alternatives || []).some(
              (id) => num(id) === num(expected) || textMatches(id)
            ))
        ) {
          if (num(result.id) !== num(expected)) equivalentText++;
        } else if (
          result &&
          dispositionKeys.has(`${type}\u0000${matcher.string}\u0000${expected}\u0000${result.id}`)
        ) {
          acceptedOfficialSelection++;
        } else if (!expectedText) {
          excluded.push({
            text: matcher.string,
            expected,
            reason: 'EE2 target id is absent from current official PoE2 cache'
          });
        } else if (!expectedText.includes('#') && matcher.string.includes('#')) {
          excluded.push({ text: matcher.string, reason: 'synthetic # for fixed-text official stat' });
        } else {
          mismatches.push({
            text: matcher.string,
            type,
            expected,
            actual: result?.id || null
          });
        }
      }
    }
  }
}

const report = {
  source: 'Exiled Exchange 2 en/stats.ndjson matchers vs official PoE2 cache',
  game: 'poe2',
  reference: 'Exiled Exchange 2 only (not APT)',
  total,
  equivalentText,
  acceptedOfficialSelection,
  excluded,
  matched: total - mismatches.length - excluded.length,
  mismatches
};
const output = process.argv[2] || path.join(root, '.smoke', 'ee2-poe2-wording-parity-report.json');
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(
  JSON.stringify(
    {
      total,
      matched: report.matched,
      equivalentText,
      excluded: excluded.length,
      mismatches: mismatches.length,
      output
    },
    null,
    2
  )
);
