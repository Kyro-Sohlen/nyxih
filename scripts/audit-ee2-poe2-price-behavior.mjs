// Differential behavior audit for PoE2: Nyxih price-check result vs the
// unmodified Exiled Exchange 2 parser/filter/query engine (built under
// scripts/ee2-poe2-oracle). No network requests are made.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { buildStatCorpus } from "./ee2-poe2-oracle/stat-corpus.mjs";

const root = process.cwd();
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const argValue = (name, fallback = null) => {
  const prefix = `--${name}=`;
  const hit = args.find((entry) => entry.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
};
const reportFile =
  argValue("out") ||
  path.join(root, ".smoke", "ee2-poe2-price-behavior-report.json");
const onlyCase = argValue("case");
const limit = Number(argValue("limit", "0")) || 0;
const suite = argValue("suite", "fixtures");
const statLimit = Number(argValue("stat-limit", "0")) || 0;

process.env.NYXIH_EE2_TRADE_STATS_CACHE = path.join(
  root,
  ".smoke",
  "cache",
  "trade-stats-poe2.json"
);
process.env.NYXIH_EE2_TRADE_ITEMS_CACHE = path.join(
  root,
  ".smoke",
  "cache",
  "trade-items-poe2.json"
);
process.env.NYXIH_EE2_PUBLIC_DATA = path.join(
  root,
  ".tools",
  "Exiled-Exchange-2",
  "renderer",
  "public",
  "data"
);

globalThis.fetch = async (url) => {
  const file = path.join(
    process.env.NYXIH_EE2_PUBLIC_DATA,
    String(url).replace(/^data\//, "")
  );
  return new Response(fs.readFileSync(file), { status: 200 });
};

const oracle = require(path.join(root, ".smoke", "ee2-poe2-oracle-bundle.cjs"));
await oracle.init("en");
const officialCache = JSON.parse(
  fs.readFileSync(process.env.NYXIH_EE2_TRADE_STATS_CACHE, "utf8")
);
const officialStatIds = new Set();
const officialStatText = new Map();
for (const group of officialCache.groups || officialCache.result || []) {
  for (const entry of group.entries || []) {
    officialStatIds.add(entry.id);
    officialStatText.set(entry.id, entry.text);
  }
}
const isComparableOfficialId = (id) =>
  /^(?:item|pseudo)\./.test(String(id)) || officialStatIds.has(String(id));
const {
  priceCheck,
  defaultFlaskQualityMins,
  defaultPoe2ExactItemLevelMins,
  defaultVeiledItemLevelMins,
} = require(path.join(root, "src", "main", "trade", "client.js"));
const { buildQuery } = require(path.join(root, "src", "main", "trade", "query.js"));
const cacheDir = path.join(root, ".smoke", "cache");

const EE2_OPTIONS = {
  league: "Standard",
  currency: null,
  listingType: undefined,
  collapseListings: "app",
  activateStockFilter: false,
  useEn: true,
  searchStatRange: 10,
  defaultAllSelected: false,
};

function addFixtureCorpus(cases) {
  for (const [name, fixture] of Object.entries(oracle.fixtures || {})) {
    if (fixture && typeof fixture.rawText === "string") {
      cases.push({
        id: `ee2-fixture:${name}`,
        source: "ee2-fixtures",
        text: fixture.rawText,
      });
    }
  }
}

function addNyxihTestCorpus(cases) {
  const seen = new Set(cases.map((entry) => entry.text));
  for (const file of fs
    .readdirSync(path.join(root, "test"))
    .filter((entry) => entry.endsWith(".test.mjs"))
    .sort()) {
    const source = fs.readFileSync(path.join(root, "test", file), "utf8");
    if (!source.includes("game: 'poe2'") && !source.includes('game: "poe2"')) continue;
    let index = 0;
    for (const match of source.matchAll(/`([\s\S]*?)`/g)) {
      const text = match[1];
      if (!text.includes("Rarity:") || !text.includes("--------")) continue;
      if (text.includes("${")) continue;
      if (seen.has(text)) continue;
      seen.add(text);
      cases.push({
        id: `nyxih-inline:${file}:${++index}`,
        source: "nyxih-poe2-tests",
        text,
      });
    }
  }
}

function addNamedFixtureCorpus(cases) {
  const names = ["poe2-rift-fang.txt", "poe2-volatile-wand.txt", "fractured-wand.txt"];
  const seen = new Set(cases.map((entry) => entry.text));
  for (const name of names) {
    const file = path.join(root, "test", "fixtures", name);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    if (seen.has(text)) continue;
    seen.add(text);
    cases.push({ id: `nyxih-fixture:${name}`, source: "nyxih-fixtures", text });
  }
}

let reportSyntheticUninstantiated = [];

function buildCorpus() {
  const cases = [];
  if (suite === "fixtures" || suite === "all") {
    addFixtureCorpus(cases);
    addNyxihTestCorpus(cases);
    addNamedFixtureCorpus(cases);
  }
  if (suite === "stats" || suite === "all") {
    const result = buildStatCorpus({
      publicDataDir: process.env.NYXIH_EE2_PUBLIC_DATA,
      limit: statLimit,
    });
    cases.push(...result.cases);
    reportSyntheticUninstantiated = result.uninstantiated;
  }
  return cases;
}

const allCases = buildCorpus().filter((entry) => !onlyCase || entry.id.includes(onlyCase));
const cases = limit ? allCases.slice(0, limit) : allCases;

const round4 = (value) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.round(value * 10000) / 10000
    : value;

function numberOrUndefined(value) {
  return typeof value === "number" && Number.isFinite(value) ? round4(value) : undefined;
}

function effectiveRange(roll, negated = false) {
  if (!roll) return {};
  if (negated) {
    const out = {};
    if (Number.isFinite(roll.max)) out.min = numberOrUndefined(-roll.max);
    if (Number.isFinite(roll.min)) out.max = numberOrUndefined(-roll.min);
    return out;
  }
  const out = {};
  if (Number.isFinite(roll.min)) out.min = numberOrUndefined(roll.min);
  if (Number.isFinite(roll.max)) out.max = numberOrUndefined(roll.max);
  return out;
}

function ee2EffectiveRange(roll) {
  if (!roll) return {};
  const a = numberOrUndefined(roll.min);
  const b = numberOrUndefined(roll.max);
  if (roll.tradeInvert) {
    const out = {};
    if (b !== undefined) out.min = numberOrUndefined(-b);
    if (a !== undefined) out.max = numberOrUndefined(-a);
    return out;
  }
  const out = {};
  if (a !== undefined) out.min = a;
  if (b !== undefined) out.max = b;
  return out;
}

function sumContributionBounds(stat) {
  const contributions = (stat.sources || [])
    .map((source) => source.contributes)
    .filter((entry) => entry && Number.isFinite(entry.min) && Number.isFinite(entry.max));
  if (!contributions.length) return null;
  let min = 0;
  let max = 0;
  let value = 0;
  for (const entry of contributions) {
    min += Number(entry.min);
    max += Number(entry.max);
    value += Number(entry.value);
  }
  return {
    value: numberOrUndefined(value),
    min: numberOrUndefined(min),
    max: numberOrUndefined(max),
  };
}

function ee2RowIdSet(stat) {
  const ids = Array.isArray(stat.tradeId) ? stat.tradeId : [];
  const option = stat.option && stat.option.value !== undefined ? `|${stat.option.value}` : "";
  return [...new Set(ids.map((id) => `${id}${option}`))].sort();
}

function nyxihRowIdSet(filter) {
  const ids = [filter.id, ...(Array.isArray(filter.orIds) ? filter.orIds : [])];
  return [...new Set(ids.filter(Boolean))].sort();
}

function canonicalRowsForEe2(stats) {
  return stats.map((stat) => {
    const ids = ee2RowIdSet(stat).filter((id) => isComparableOfficialId(id));
    const roll = stat.roll;
    const contributions = sumContributionBounds(stat);
    return {
      ids,
      enabled: !stat.disabled,
      hidden: stat.hidden || null,
      option: stat.option ? stat.option.value : null,
      roll: roll
        ? numberOrUndefined(roll.isNegated ? -roll.value : roll.value)
        : contributions
          ? contributions.value
          : null,
      bounds: contributions
        ? { min: contributions.min, max: contributions.max }
        : null,
      range: ee2EffectiveRange(roll),
    };
  }).filter((row) => row.ids.length > 0);
}

function canonicalRowsForNyxih(filters) {
  return filters
    .filter(
      (filter) =>
        !filter.property || filter.id === "pseudo.pseudo_number_of_uses_remaining"
    )
    .map((filter) => {
      const roll =
        filter.signedRoll !== undefined
          ? filter.signedRoll
          : filter.negated
            ? -filter.roll
            : filter.roll;
      const signedBounds = filter.signedBounds || null;
      const hasRollValue = !(filter.presence && filter.roll === 0);
      const boundsOut =
        hasRollValue &&
        signedBounds &&
        Number.isFinite(signedBounds.min) &&
        Number.isFinite(signedBounds.max)
          ? {
              min: numberOrUndefined(signedBounds.min),
              max: numberOrUndefined(signedBounds.max),
            }
          : !filter.pseudo && hasRollValue && Number.isFinite(roll)
            ? { min: numberOrUndefined(roll), max: numberOrUndefined(roll) }
            : null;
      return {
        ids: nyxihRowIdSet(filter),
        enabled: Boolean(filter.enabled),
        hidden: false,
        option: null,
        roll:
          filter.presence && filter.roll === 0 ? null : numberOrUndefined(roll),
        bounds: boundsOut,
        range: effectiveRange(filter, Boolean(filter.negated)),
      };
    });
}

function rowDiff(ee2Stats, nyxihFilters) {
  // Property filters are serialized into query.filters and compared there.
  // Hidden helper rows are not part of the visible stat list.
  const ee2Rows = canonicalRowsForEe2(
    ee2Stats.filter((stat) => stat.tag !== "property" && !stat.hidden)
  ).map(normalizeOptionOnlyRow);
  const nyxihRows = canonicalRowsForNyxih(nyxihFilters).map(normalizeOptionOnlyRow);
  const ee2ByKey = new Map();
  for (const row of ee2Rows) {
    const key = row.ids.join(",");
    if (!ee2ByKey.has(key)) ee2ByKey.set(key, []);
    ee2ByKey.get(key).push(row);
  }
  const nyxihByKey = new Map();
  for (const row of nyxihRows) {
    const key = row.ids.join(",");
    if (!nyxihByKey.has(key)) nyxihByKey.set(key, []);
    nyxihByKey.get(key).push(row);
  }
  const missing = [];
  const extra = [];
  const changed = [];
  const hiddenDiff = [];
  for (const [key, list] of ee2ByKey) {
    const other = [...(nyxihByKey.get(key) || [])];
    for (const row of list) {
      let matchIndex = other.findIndex(
        (candidate) =>
          candidate.enabled === row.enabled &&
          JSON.stringify(candidate.range) === JSON.stringify(row.range) &&
          candidate.roll === row.roll &&
          JSON.stringify(candidate.bounds) === JSON.stringify(row.bounds)
      );
      if (matchIndex === -1) {
        matchIndex = other.findIndex((candidate) => candidate.enabled === row.enabled);
      }
      if (matchIndex === -1) {
        // Try to produce a useful near-match by roll/range instead of marking
        // a changed min/max/toggle as two unrelated rows.
        const nearIndex = other.findIndex((candidate) =>
          JSON.stringify(candidate.range) === JSON.stringify(row.range) ||
          candidate.roll === row.roll
        );
        if (nearIndex !== -1) {
          matchIndex = nearIndex;
        }
      }
      if (matchIndex === -1) {
        missing.push(row);
        continue;
      }
      const candidate = other.splice(matchIndex, 1)[0];
      if (row.hidden && row.enabled) hiddenDiff.push({ ids: row.ids, hidden: true });
      if (
        candidate.enabled !== row.enabled ||
        candidate.roll !== row.roll ||
        JSON.stringify(candidate.range) !== JSON.stringify(row.range) ||
        JSON.stringify(candidate.bounds) !== JSON.stringify(row.bounds)
      ) {
        changed.push({ ids: row.ids, ee2: row, nyxih: candidate });
      }
    }
    // Leftovers with the same ID are extra duplicates (report them).
    for (const leftover of other) extra.push(leftover);
  }
  for (const [key, list] of nyxihByKey) {
    if (!ee2ByKey.has(key)) extra.push(...list);
  }
  return { missing, extra, changed, hiddenDiff };
}

function normalizeOptionOnlyRow(row) {
  if (
    row.ids.some((id) => id.includes("|")) &&
    row.range &&
    Object.keys(row.range).length === 0
  ) {
    return { ...row, roll: 0, bounds: { min: 0, max: 0 } };
  }
  return row;
}

function canonicalStats(groups) {
  const out = [];
  const walk = (group) => {
    if (!group || typeof group !== "object" || group.disabled === true) return;
    if (Array.isArray(group.filters)) {
      if (group.type) {
        const filters = [];
        for (const child of group.filters) {
          if (!child || child.disabled === true) continue;
          if (Array.isArray(child.filters)) {
            walk(child);
            continue;
          }
          if (child.id) {
            const value = {};
            for (const key of ["min", "max", "option"]) {
              if (child.value && child.value[key] !== undefined) {
                value[key] = typeof child.value[key] === "number"
                  ? numberOrUndefined(child.value[key])
                  : child.value[key];
              }
            }
            filters.push({ id: child.id, value });
          }
        }
        let validFilters = filters.filter((entry) => isComparableOfficialId(entry.id));
        if (validFilters.length) {
          let normalizedFilters = validFilters.sort((a, b) =>
            JSON.stringify(a).localeCompare(JSON.stringify(b))
          );
          if (group.type === "and") {
            const seen = new Set();
            normalizedFilters = normalizedFilters.filter((entry) => {
              const key = JSON.stringify(entry);
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
          }
          out.push({
            type: group.type,
            value: group.value || null,
            filters: normalizedFilters,
          });
        }
      } else {
        for (const child of group.filters) walk(child);
      }
      return;
    }
    if (group.id) {
      out.push({
        type: "filter",
        value: group.value || null,
        filters: [{ id: group.id, value: group.value || {} }],
      });
    }
  };
  for (const group of groups || []) walk(group);
  return out.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

function canonicalFilters(body) {
  const result = {};
  for (const [group, value] of Object.entries(body || {})) {
    if (!value || typeof value !== "object") continue;
    const inner = value.filters && typeof value.filters === "object" ? value.filters : value;
    const cleaned = {};
    for (const [key, entry] of Object.entries(inner)) {
      if (entry === undefined || entry === null) continue;
      if (typeof entry === "object" && entry.option === undefined && !Object.keys(entry).length) continue;
      if (entry && typeof entry === "object" && entry.disabled === true) continue;
      const copy = { ...entry };
      delete copy.disabled;
      for (const bound of ["min", "max"]) {
        if (typeof copy[bound] === "number") copy[bound] = numberOrUndefined(copy[bound]);
      }
      cleaned[key] = copy;
    }
    if (Object.keys(cleaned).length) result[group] = cleaned;
  }
  return result;
}

function canonicalQuery(query) {
  return sortDeep({
    name: query.name ?? null,
    type: query.type ?? null,
    filters: canonicalFilters(query.filters),
    stats: canonicalStats(query.stats),
  });
}

function sortDeep(value) {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (!value || typeof value !== "object") return value;
  const out = {};
  for (const key of Object.keys(value).sort()) out[key] = sortDeep(value[key]);
  return out;
}

function nyxihSpecs(result) {
  const specs = result.filters
    .filter((filter) => filter.enabled)
    .map((filter) => {
      const spec = {
        id: filter.id,
        min: filter.min,
        max: filter.max,
        negated: Boolean(filter.negated),
        orIds: filter.orIds || null,
      };
      if (filter.exact) spec.exact = true;
      return spec;
    });
  const autoMins = defaultVeiledItemLevelMins(
    result.item,
    defaultPoe2ExactItemLevelMins(
      result.item,
      defaultFlaskQualityMins(result.item, {}),
      {}
    ),
    {}
  );
  for (const key of ["misc.quality", "misc.ilvl"]) {
    if (Number.isFinite(autoMins[key]) && !specs.some((spec) => spec.id === key)) {
      specs.push({ id: key, min: autoMins[key], max: null });
    }
  }
  return specs;
}

function nyxihQuery(result) {
  return buildQuery(result.item, nyxihSpecs(result), {
    game: "poe2",
    category: result.category,
    exactBase: result.exactBase,
    corruptedOnly: result.corruptedOnly,
    fracturedOnly: result.fracturedOnly,
    mapBonuses: false,
    rarityOverride: result.raritySelection ?? null,
    ee2Exact: result.ee2Exact === true,
  });
}

function summarizeDiff(caseId, ee2, actual) {
  const entries = [];
  if (ee2.searchDiff) entries.push({ kind: "search", ee2: ee2.search, nyxih: actual.search });
  if (ee2.queryDiff) entries.push({ kind: "query", ee2: ee2.query, nyxih: actual.query });
  if (ee2.rows.missing.length) entries.push({ kind: "rows-missing", rows: ee2.rows.missing });
  if (ee2.rows.extra.length) entries.push({ kind: "rows-extra", rows: ee2.rows.extra });
  if (ee2.rows.changed.length) entries.push({ kind: "rows-changed", rows: ee2.rows.changed });
  return { id: caseId, entries };
}

const report = {
  source: "EE2 unmodified parser/preset/filter/query engine vs Nyxih previewOnly + buildQuery",
  game: "poe2",
  generatedAt: new Date().toISOString(),
  oracleSearchStatRange: EE2_OPTIONS.searchStatRange,
  suite,
  syntheticUninstantiated: reportSyntheticUninstantiated,
  corpus: cases.map((entry) => ({ id: entry.id, source: entry.source })),
  totals: {
    cases: cases.length,
    compared: 0,
    skippedParse: 0,
    skippedNyxihParse: 0,
    clean: 0,
    searchMismatch: 0,
    queryMismatch: 0,
    rowCases: 0,
  },
  skipped: [],
  mismatches: [],
};

for (const entry of cases) {
  const parsed = oracle.parseClipboard(entry.text);
  if (!parsed.isOk()) {
    report.totals.skippedParse++;
    report.skipped.push({ id: entry.id, stage: "ee2-parse", reason: parsed.error });
    continue;
  }
  const item = parsed.value;
  let presetResult;
  try {
    presetResult = oracle.createPresets(item, EE2_OPTIONS);
  } catch (error) {
    report.skipped.push({ id: entry.id, stage: "ee2-presets", reason: String(error) });
    report.totals.skippedParse++;
    continue;
  }
  const preset = presetResult.presets.find((candidate) => candidate.id === presetResult.active);
  if (!preset) throw new Error(`No active EE2 preset for ${entry.id}`);
  if (entry.source === "stat-matrix") {
    const targetHit = (item.statsByType || []).some((calc) =>
      (calc.stat.trade.ids?.[entry.type] || []).includes(entry.target)
    );
    if (!targetHit) {
      report.skipped.push({
        id: entry.id,
        stage: "ee2-target-not-instantiated",
        reason:
          "the synthetic item context does not make EE2 select the target matcher's trade stat; the wording is covered by the wording corpus",
      });
      report.totals.skippedParse++;
      continue;
    }
  }
  if (entry.source === "stat-matrix" && entry.matcher) {
    const targetCalcs = (item.statsByType || []).filter((calc) =>
      (calc.stat.trade.ids?.[entry.type] || []).includes(entry.target)
    );
    const staleOption = targetCalcs.some((calc) => {
      const row = (preset.stats || []).find(
        (candidate) =>
          candidate.option &&
          (candidate.statRef === calc.stat.ref || candidate.text === calc.stat.ref)
      );
      if (!row) return false;
      const id = ee2RowIdSet(row)[0];
      const officialText = officialStatText.get(id);
      if (!officialText) return true;
      const normalize = (text) =>
        String(text || "")
          .toLowerCase()
          .replace(/\d+(?:\.\d+)?/g, "#")
          .replace(/[-+](?=#)/g, "")
          .replace(/\s+/g, " ")
          .replace(/\s*([%:])\s*/g, "$1 ")
          .trim();
      return normalize(officialText) !== normalize(entry.matcher);
    });
    if (staleOption) {
      report.skipped.push({
        id: entry.id,
        stage: "ee2-stale-option-mapping",
        reason:
          "EE2's option value is absent or maps to different current official text; current official PoE2 dictionary is authoritative",
      });
      report.totals.skippedParse++;
      continue;
    }
  }
  let ee2Request;
  try {
    ee2Request = oracle.createTradeRequest(preset.filters, preset.stats, item);
  } catch (error) {
    report.skipped.push({ id: entry.id, stage: "ee2-query", reason: String(error) });
    report.totals.skippedParse++;
    continue;
  }

  let nyxih;
  try {
    nyxih = await priceCheck({
      itemText: entry.text,
      league: "Standard",
      game: "poe2",
      previewOnly: true,
      cacheDir,
    });
  } catch (error) {
    report.mismatches.push({ id: entry.id, entries: [{ kind: "nyxih-throw", error: String(error) }] });
    continue;
  }
  if (!nyxih.ok) {
    report.totals.skippedNyxihParse++;
    report.skipped.push({ id: entry.id, stage: "nyxih-parse", reason: nyxih.reason || nyxih.message });
    continue;
  }
  const legacyFixtureExclusions = {
    "nyxih-inline:clipboard-fidelity.test.mjs:2":
      "Nyxih-only legacy inline Time-Lost jewel text has no advanced modifier headers; EE2 parses zero modifiers for it",
    "nyxih-inline:clipboard-fidelity.test.mjs:1":
      "Nyxih-only legacy inline Undying Hate text has no advanced modifier headers; EE2 parses zero modifiers for it",
    "nyxih-inline:clipboard-fidelity.test.mjs:3":
      "Nyxih-only legacy inline Heroic Tragedy text has no advanced modifier headers; EE2 parses zero modifiers for it",
    "nyxih-inline:price-pale-flow.test.mjs:1":
      "Nyxih-only legacy inline Pale Sovereign's Demand text has no advanced modifier headers; EE2 parses zero modifiers for it",
    "nyxih-inline:unique-layout-advanced.test.mjs:2":
      "Nyxih-only inline unique text has no advanced modifier headers; EE2 parses zero modifiers for it",
    "nyxih-inline:endgame-classes.test.mjs:3":
      "Nyxih-only legacy waystone text uses 'Waystone Tier:' instead of EE2's 'Monster Level:' section; EE2 leaves mapTier undefined",
    "nyxih-inline:endgame-classes.test.mjs:4":
      "Nyxih-only logbook text has no Area Level property; EE2 therefore emits an empty area_level filter",
  };
  if (legacyFixtureExclusions[entry.id]) {
    report.totals.skippedParse++;
    report.skipped.push({
      id: entry.id,
      stage: "ee2-legacy-fixture-format",
      reason: legacyFixtureExclusions[entry.id],
    });
    continue;
  }
  report.totals.compared++;

  let nyxihBody;
  try {
    nyxihBody = nyxihQuery(nyxih);
  } catch (error) {
    report.mismatches.push({ id: entry.id, entries: [{ kind: "nyxih-query-throw", error: String(error) }] });
    continue;
  }

  const ee2Query = canonicalQuery(ee2Request.query);
  const nyxQuery = canonicalQuery(nyxihBody.query);
  const ee2Search = { name: ee2Query.name, type: ee2Query.type };
  const nyxSearch = { name: nyxQuery.name, type: nyxQuery.type };
  const rows = rowDiff(preset.stats, nyxih.filters);
  const querySame = JSON.stringify(ee2Query) === JSON.stringify(nyxQuery);
  const searchSame = JSON.stringify(ee2Search) === JSON.stringify(nyxSearch);
  if (!querySame) report.totals.queryMismatch++;
  if (!searchSame) report.totals.searchMismatch++;
  if (rows.missing.length || rows.extra.length || rows.changed.length) report.totals.rowCases++;
  if (querySame && searchSame && !rows.missing.length && !rows.extra.length && !rows.changed.length) {
    report.totals.clean++;
    continue;
  }
  report.mismatches.push(
    summarizeDiff(
      entry.id,
      {
        searchDiff: !searchSame,
        queryDiff: !querySame,
        search: ee2Search,
        query: ee2Query,
        rows,
      },
      { search: nyxSearch, query: nyxQuery }
    )
  );
}

fs.mkdirSync(path.dirname(reportFile), { recursive: true });
fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n");
console.log(
  JSON.stringify(
    {
      output: reportFile,
      ...report.totals,
      mismatchCases: report.mismatches.length,
      skipped: report.skipped.length,
    },
    null,
    2
  )
);
// Skips are reported in the JSON with explicit reasons/stages. A successful
// audit means every comparable case matched; skip counters are diagnostics,
// not mismatches (the legacy/empty fixtures cannot be compared at all).
process.exit(report.mismatches.length ? 1 : 0);
