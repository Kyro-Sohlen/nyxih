// Builds the small PoE2-only range-sign metadata used by Nyxih's EE2 parity
// layer from Exiled Exchange 2's renderer stats table. The full wording table
// is not copied: only non-default `better`, decimal, and trade-inversion flags
// keyed by official GGG trade stat id are retained.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const root = process.cwd();
const require = createRequire(import.meta.url);
const { normalizeText, normalizeLiteralText } = require(
  path.join(root, "src", "main", "trade", "stats.js")
);
const sourceFile = path.join(
  root,
  ".tools",
  "Exiled-Exchange-2",
  "renderer",
  "public",
  "data",
  "en",
  "stats.ndjson"
);
const itemsSourceFile = path.join(
  root,
  ".tools",
  "Exiled-Exchange-2",
  "renderer",
  "public",
  "data",
  "en",
  "items.ndjson"
);
const outputFile = path.join(
  root,
  "src",
  "main",
  "trade",
  "ee2-poe2-stat-metadata.json"
);

const source = fs.readFileSync(sourceFile, "utf8");
const itemsSource = fs.readFileSync(itemsSourceFile, "utf8");
const records = source
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));
const stats = records.flatMap((record) => record.stats || [record]);
const uniqueFixedStats = {};
for (const line of itemsSource.trim().split("\n")) {
  const item = JSON.parse(line);
  if (!item.unique || !Array.isArray(item.unique.fixedStats)) continue;
  if (uniqueFixedStats[item.name]) continue;
  uniqueFixedStats[item.name] = item.unique.fixedStats;
}

const exceptions = {};
const negatedWordings = {};
const fixedMatcherCandidates = new Map();
const fixedMatcherValuesByStat = {};
// These four EE2 leaf stats expose "an additional <X>" matchers with
// matcher.value=1, but the EE2 preset keeps their roll undefined (no numeric
// threshold) — do not turn them into fixed-value rows.
const ignoreFixedValueStats = new Set([
  "explicit.stat_775597083",
  "explicit.stat_2162684861",
  "explicit.stat_3042527515",
  "explicit.stat_3040603554",
]);
const fixedMatcherConflicts = new Set();
const highValueAnointmentWordings = new Set();
const nonNegatedPolarityWordings = new Set();
const tradeOptionStatIds = new Set();
const staticWordings = new Set();
const nonPseudoStatIds = new Set();
const tradeIdAlternatives = {};
const POLARITY_PAIRS = [
  ["increased", "reduced"],
  ["more", "less"],
  ["faster", "slower"],
  ["gain", "lose"],
];
function polarityOpposed(printed, reference) {
  const a = String(printed || "");
  const b = String(reference || "");
  return POLARITY_PAIRS.some(([left, right]) => {
    const l = new RegExp(`\\b${left}\\b`, "i");
    const r = new RegExp(`\\b${right}\\b`, "i");
    return (l.test(a) && r.test(b)) || (r.test(a) && l.test(b));
  });
}
let mapped = 0;
for (const stat of stats) {
  if (stat.trade?.option) {
    for (const ids of Object.values(stat.trade.ids || {})) {
      for (const id of ids || []) tradeOptionStatIds.add(id);
    }
  }
  for (const ids of Object.values(stat.trade?.ids || {})) {
    for (const id of ids || []) {
      mapped++;
      if (/^Bonded:/i.test(String(stat.ref || ""))) nonPseudoStatIds.add(id);
      const entry = {};
      if (stat.better !== undefined && stat.better !== 1) entry.better = stat.better;
      if (stat.dp) entry.dp = stat.dp;
      if (stat.trade?.inverted) entry.inverted = true;
      if (Object.keys(entry).length) {
        const previous = exceptions[id];
        if (previous && JSON.stringify(previous) !== JSON.stringify(entry)) {
          throw new Error(`Conflicting EE2 metadata for ${id}: ${JSON.stringify(previous)} vs ${JSON.stringify(entry)}`);
        }
        exceptions[id] = entry;
      }
      const positiveNormalizedPatterns = new Set(
        (stat.matchers || [])
          .filter((matcher) => matcher.string && !matcher.negate)
          .map((matcher) => normalizeText(matcher.string))
      );
      const negatedPatterns = (stat.matchers || [])
        .filter(
          (matcher) =>
            matcher.negate &&
            matcher.string &&
            !positiveNormalizedPatterns.has(normalizeText(matcher.string))
        )
        .map((matcher) => normalizeText(matcher.string));
      if (negatedPatterns.length) {
        const current = negatedWordings[id] || [];
        for (const pattern of negatedPatterns) {
          if (!current.includes(pattern)) current.push(pattern);
        }
        negatedWordings[id] = current;
      }
      for (const matcher of stat.matchers || []) {
        if (
          matcher.string &&
          matcher.value !== undefined &&
          !String(matcher.string).includes("#")
        ) {
          if (ignoreFixedValueStats.has(String(id).replace(/\|.*$/, ""))) {
            continue;
          }
          const key = normalizeText(matcher.string);
          if (fixedMatcherCandidates.has(key) && fixedMatcherCandidates.get(key) !== matcher.value) {
            fixedMatcherConflicts.add(key);
          } else {
            fixedMatcherCandidates.set(key, matcher.value);
          }
          const statKey = String(id).replace(/\|.*$/, "");
          const bucket = (fixedMatcherValuesByStat[statKey] ||= {});
          if (bucket[key] === undefined) bucket[key] = matcher.value;
        }
        if (matcher.string && matcher.oils) {
          const oils = String(matcher.oils).split(",").map(Number);
          if (oils.some((oil) => oil === 9 || oil === 11 || oil === 12)) {
            highValueAnointmentWordings.add(normalizeText(matcher.string));
          }
        }
        if (
          matcher.string &&
          !matcher.negate &&
          polarityOpposed(matcher.string, stat.ref)
        ) {
          nonNegatedPolarityWordings.add(normalizeText(matcher.string));
        }
        if (
          matcher.string &&
          !String(matcher.string).includes("#") &&
          matcher.value === undefined
        ) {
          staticWordings.add(normalizeLiteralText(matcher.string));
        }
      }
    }
  }
  for (const [type, ids] of Object.entries(stat.trade?.ids || {})) {
    if (Array.isArray(ids) && ids.length > 1) {
      for (const id of ids) {
        const key = `${type}:${id}`;
        tradeIdAlternatives[key] = [
          ...new Set([...(tradeIdAlternatives[key] || []), ...ids]),
        ];
      }
    }
  }
}

for (const record of records) {
  if (record.resolve?.strat !== "trivial-merge") continue;
  const recordStats = record.stats || [record];
  for (const type of Object.keys(recordStats[0]?.trade?.ids || {})) {
    const ids = [
      ...new Set(
        recordStats.flatMap((stat) => stat.trade?.ids?.[type] || [])
      ),
    ];
    if (ids.length < 2) continue;
    for (const id of ids) {
      const key = `${type}:${id}`;
      tradeIdAlternatives[key] = [
        ...new Set([...(tradeIdAlternatives[key] || []), ...ids]),
      ];
    }
  }
}

// EE2's matcher index is keyed by the literal wording. On a Jewel, a keystone
// name such as "Vaal Pact" collides with the optionized random-keystone stat
// record and EE2 resolves that record as an enabled Variant row. The names
// with no standalone keystone stat record already resolve that way; keep the
// collision-only wordings explicit.
const jewelKeystoneOptionWordings = {};
const enabledJewelKeystoneOptionIds = [];
const ambiguousNegationStatIds = [];
const vivisection = stats.find(
  (stat) => stat.id === "local_vivisection_random_keystone_index"
);
if (vivisection) {
  const keystoneMatcherStrings = new Set(
    stats
      .filter((stat) => String(stat.id || "").startsWith("keystone_"))
      .flatMap((stat) => (stat.matchers || []).map((matcher) => normalizeText(matcher.string)))
  );
  const baseId = vivisection.trade?.ids?.explicit?.[0];
  for (const matcher of vivisection.matchers || []) {
    if (!matcher.string || matcher.value === undefined) continue;
    const wording = normalizeText(matcher.string);
    if (!keystoneMatcherStrings.has(wording)) continue;
    const id = `${baseId}|${matcher.value}`;
    jewelKeystoneOptionWordings[wording] = { id, enabled: true };
    if (!enabledJewelKeystoneOptionIds.includes(id)) {
      enabledJewelKeystoneOptionIds.push(id);
    }
  }
}

for (const stat of stats) {
  const positiveWordings = new Set(
    (stat.matchers || [])
      .filter((matcher) => matcher.string && !matcher.negate)
      .map((matcher) => normalizeText(matcher.string))
  );
  if (
    (stat.matchers || []).some(
      (matcher) =>
        matcher.string &&
        matcher.negate &&
        positiveWordings.has(normalizeText(matcher.string))
    )
  ) {
    for (const ids of Object.values(stat.trade?.ids || {})) {
      for (const id of ids || []) ambiguousNegationStatIds.push(id);
    }
  }
}

const document = {
  source: "Exiled Exchange 2 PoE2 renderer/public/data/en/stats.ndjson",
  sourceSha256: crypto.createHash("sha256").update(source).digest("hex"),
  itemsSourceSha256: crypto.createHash("sha256").update(itemsSource).digest("hex"),
  game: "poe2",
  defaults: { better: 1, dp: false, inverted: false },
  mappedTradeIds: mapped,
  exceptions,
  negatedWordings,
  fixedMatcherValues: Object.fromEntries(
    [...fixedMatcherCandidates].filter(([key]) => !fixedMatcherConflicts.has(key))
  ),
  fixedMatcherValuesByStat,
  highValueAnointmentWordings: [...highValueAnointmentWordings].sort(),
  nonNegatedPolarityWordings: [...nonNegatedPolarityWordings].sort(),
  tradeOptionStatIds: [...tradeOptionStatIds].sort(),
  staticWordings: [...staticWordings].sort(),
  nonPseudoStatIds: [...nonPseudoStatIds].sort(),
  tradeIdAlternatives,
  jewelKeystoneOptionWordings,
  enabledJewelKeystoneOptionIds,
  ambiguousNegationStatIds: [...new Set(ambiguousNegationStatIds)].sort(),
  uniqueFixedStats,
};
fs.writeFileSync(outputFile, JSON.stringify(document, null, 2) + "\n");
console.log(
  JSON.stringify({
    output: outputFile,
    sourceStats: stats.length,
    mappedTradeIds: mapped,
    exceptionIds: Object.keys(exceptions).length,
    bytes: fs.statSync(outputFile).size,
  })
);
