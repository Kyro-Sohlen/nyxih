// Deterministic synthetic item corpus for every EE2 PoE2 stat × printable
// matcher × trade family. Used by the behavioral differential only.
import fs from "node:fs";
import path from "node:path";

const ITEM_CLASS_BY_CATEGORY = {
  Ring: "Rings", Amulet: "Amulets", Belt: "Belts", "Body Armour": "Body Armours",
  Helmet: "Helmets", Gloves: "Gloves", Boots: "Boots", Shield: "Shields", Focus: "Foci",
  Bow: "Bows", Crossbow: "Crossbows", Wand: "Wands", Sceptre: "Sceptres", Staff: "Staves",
  Warstaff: "Quarterstaves", Spear: "Spears", Flail: "Flails", TrapTool: "Traps",
  Talisman: "Talismans", "Two Hand Mace": "Two Hand Maces", "One Hand Mace": "One Hand Maces",
  "One Hand Axe": "One Hand Axes", "Two Hand Axe": "Two Hand Axes",
  "One Hand Sword": "One Hand Swords", "Two Hand Sword": "Two Hand Swords",
  Dagger: "Daggers", Claw: "Claws", Quiver: "Quivers", Jewel: "Jewels", Charm: "Charms",
  Flask: "Life Flasks", TowerAugment: "Tablets", Map: "Waystones", Relic: "Relics",
};

const TYPES = new Set([
  "explicit", "implicit", "fractured", "rune", "desecrated", "enchant", "crafted",
  "sanctum", "skill",
]);

function concreteMatcher(text) {
  const values = ["12", "27", "34", "45", "56"];
  const bands = ["9-15", "20-32", "30-40", "38-50", "50-60"];
  let index = 0;
  return String(text)
    .replace(/#/g, () => `${values[index] ?? "12"}(${bands[index] ?? "9-15"})`)
    .replace(/^\+?/, "");
}

function readNdjson(file) {
  return fs.readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line));
}

export function buildStatCorpus({ publicDataDir, limit = 0, filter = null }) {
  const itemRecords = readNdjson(path.join(publicDataDir, "en", "items.ndjson"));
  const statRecords = readNdjson(path.join(publicDataDir, "en", "stats.ndjson"));
  const bases = {};
  for (const category of Object.keys(ITEM_CLASS_BY_CATEGORY)) {
    const candidate = itemRecords.find(
      (entry) => entry.namespace === "ITEM" && entry.craftable?.category === category
    );
    if (candidate) bases[category] = candidate.name;
  }

  function contextHeader(context) {
    if (context === "WEAPON") context = "Bow";
    if (context === "ARMOUR") context = "Body Armour";
    if (context === "Sanctum Relic" || context === "SanctumRelic") context = "Relic";
    if (context.startsWith("Tablet:")) {
      return { itemClass: "Tablets", baseName: context.slice("Tablet:".length) };
    }
    if (context === "Overseer Tablet") {
      return { itemClass: "Tablets", baseName: "Overseer Tablet" };
    }
    const itemClass = ITEM_CLASS_BY_CATEGORY[context];
    const baseName = bases[context];
    return itemClass && baseName ? { itemClass, baseName } : null;
  }

  function resolveContext(record, statIndex, type) {
    if (type === "sanctum") return "Relic";
    const resolve = record.resolve;
    if (!resolve) {
      // Tower augmentation implicits are tablet-only stats with no resolve
      // metadata in the EE2 table; the generic explicit fallback would create
      // an impossible rare Ring instead.
      if (String(record.id || "").startsWith("tower_")) {
        const tabletBases = {
          tower_add_abyss_to_X_maps: "Abyss Tablet",
          tower_add_irradiated_to_X_maps: "Irradiated Tablet",
          tower_add_ritual_to_X_maps: "Ritual Tablet",
          tower_add_incursion_to_X_maps: "Temple Tablet",
          tower_add_expedition_to_X_maps: "Expedition Tablet",
          tower_add_delirium_to_X_maps: "Delirium Tablet",
          tower_add_breach_to_X_maps: "Breach Tablet",
          tower_add_map_bosses_to_X_maps: "Overseer Tablet",
        };
        const base = tabletBases[record.id];
        return base ? `Tablet:${base}` : "TowerAugment";
      }
      return "Ring";
    }
    if (resolve.strat === "select" || resolve.strat === "filter" || resolve.strat === "with-ref") {
      const expected = (resolve.test || [])[statIndex];
      if (typeof expected === "string") {
        if (expected === "Unique") return { unique: true };
        if (expected === "ARMOUR") return "Body Armour";
        if (expected === "WEAPON") return "Bow";
        if (resolve.strat === "with-ref") return { unique: expected };
        return expected;
      }
      if (expected && typeof expected === "object") return expected[type] || "Ring";
      return "Ring";
    }
    if (resolve.strat === "only-type") {
      const expected = resolve.test?.[statIndex];
      if (expected && typeof expected === "object" && expected[type]) {
        const value = expected[type];
        if (value === "ARMOUR") return "Body Armour";
        if (value === "WEAPON") return "Bow";
        return value;
      }
      return "Ring";
    }
    return "Ring";
  }

  function buildText(context, type, matcher) {
    const line = concreteMatcher(matcher);
    let body;
    if (type === "explicit" || type === "sanctum") {
      body = `{ Prefix Modifier "Test" (Tier: 3) }\n${line}`;
    } else if (type === "implicit") {
      body = `{ Implicit Modifier }\n${line}`;
    } else if (type === "enchant") {
      body = `${line} (enchant)`;
    } else if (type === "skill") {
      body = line;
    } else {
      body = `{ Prefix Modifier "Test" (Tier: 3) }\n${line} (${type})`;
    }
    let header;
    if (context.unique) {
      const item = itemRecords.find(
        (entry) =>
          entry.namespace === "UNIQUE" &&
          (entry.name === context.unique || entry.refName === context.unique)
      );
      const base = item?.unique?.base || "Chain Tiara";
      const itemClass = /Tiara|Crown|Mask|Helmet|Visage/i.test(base) ? "Helmets" : "Helmets";
      header = `Item Class: ${itemClass}\nRarity: Unique\n${context.unique}\n${base}\n`;
    } else {
      header = `Item Class: ${context.itemClass}\nRarity: Rare\nTest Item\n${context.baseName}\n`;
    }
    return `${header}--------\nItem Level: 80\n--------\n${body}\n`;
  }

  const cases = [];
  const uninstantiated = [];
  let number = 0;
  for (const record of statRecords) {
    const stats = record.stats || [record];
    for (let statIndex = 0; statIndex < stats.length; statIndex++) {
      const stat = stats[statIndex];
      for (const type of Object.keys(stat.trade.ids || {})) {
        if (!TYPES.has(type)) continue;
        for (let matcherIndex = 0; matcherIndex < (stat.matchers || []).length; matcherIndex++) {
          const matcher = stat.matchers[matcherIndex];
          if (!matcher.string) continue;
          number++;
          const context = resolveContext(record, statIndex, type);
          const resolvedContext =
            typeof context === "string"
              ? contextHeader(context)
              : context.unique
                ? context
                : contextHeader("Ring");
          if (!resolvedContext || (!resolvedContext.unique && !resolvedContext.baseName)) {
            uninstantiated.push({
              statId: stat.id,
              ref: stat.ref,
              type,
              matcher: matcher.string,
              reason: "no representative item context",
            });
            continue;
          }
          const text = buildText(resolvedContext, type, matcher.string);
          const caseId = `stat:${type}:${stat.id}:${matcherIndex}`;
          if (filter && !caseId.includes(filter) && !stat.ref.includes(filter)) continue;
          if (limit && cases.length >= limit) break;
          cases.push({
            id: caseId,
            source: "stat-matrix",
            text,
            target: stat.trade.ids[type][0],
            statId: stat.id,
            statRef: stat.ref,
            type,
            matcher: matcher.string,
          });
        }
      }
    }
  }
  return { cases, uninstantiated, bases };
}
