'use strict';

/**
 * Local Item & Modifier Matrix engine.
 *
 * Reads the SQLite matrix and answers three questions without any network call:
 *   1. what base is this?
 *   2. which unique candidates match its complete stat set?
 *   3. what domain/slot role does each stat belong to?
 *
 * Enrichment never changes parsed text, values, bounds or the mod list.
 */

const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { normalizeStat } = require('./normalize');

const PACKED_DB = path.join(__dirname, '..', '..', '..', '..', 'data', 'poe1', 'db', 'nyxih-poe1.sqlite');
const UNPACKED_DB = PACKED_DB.replace('app.asar', 'app.asar.unpacked');
const DEFAULT_DB = fs.existsSync(UNPACKED_DB) ? UNPACKED_DB : PACKED_DB;
const PACKED_POE2_DB = path.join(__dirname, '..', '..', '..', '..', 'data', 'poe2', 'db', 'nyxih-poe2.sqlite');
const UNPACKED_POE2_DB = PACKED_POE2_DB.replace('app.asar', 'app.asar.unpacked');
const POE2_DB = fs.existsSync(UNPACKED_POE2_DB) ? UNPACKED_POE2_DB : PACKED_POE2_DB;
const DB_FILES = { poe1: DEFAULT_DB, poe2: POE2_DB };
const GEM_VARIANTS = {
  poe1: path.join(__dirname, '..', '..', '..', '..', 'data', 'poe1', 'gem-variants.json'),
  poe2: path.join(__dirname, '..', '..', '..', '..', 'data', 'poe2', 'gem-variants.json')
};
const gemVariantsCache = new Map();

function loadGemVariants(game) {
  if (gemVariantsCache.has(game)) return gemVariantsCache.get(game);
  let rows = [];
  try {
    const file = GEM_VARIANTS[game];
    if (file && fs.existsSync(file)) rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    rows = [];
  }
  if (!Array.isArray(rows)) rows = [];
  gemVariantsCache.set(game, rows);
  return rows;
}
const UNIQUE_CATALOG = path.join(path.dirname(DEFAULT_DB), 'unique-catalog.json');

const DOMAIN_PRIORITY = [
  'socketed_gem_or_rune',
  'foulborn',
  'synthesised_implicit',
  'corrupted_implicit',
  'delve_implicit',
  'base_implicit',
  'fractured',
  'crafted',
  'rune',
  'desecrated',
  'sanctified',
  'veiled',
  'enchant',
  'scourge',
  'eldritch_searing',
  'eldritch_eater',
  'cluster_notable',
  'cluster_enchant',
  'explicit_prefix',
  'explicit_suffix',
  'unique_explicit',
  'unknown_unclassified'
];

function cleanBaseName(name) {
  return String(name || '').replace(/^(?:Vestigial|Foulborn)\s+/i, '').trim();
}

/** Normalize a base-implicit line for cross-base comparison (ranges → #). */
function implicitLineKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/^\{variant:\d+\}\s*/, '')
    .replace(/\(?-?\d+(?:\.\d+)?\s*[-\u2013]\s*-?\d+(?:\.\d+)?\)?/g, '#')
    .replace(/-?\d+(?:\.\d+)?/g, '#')
    .replace(/[^a-z#]+/g, ' ')
    .trim();
}

function chooseDomain(candidates, context = {}) {
  if (!candidates.length) return null;
  const explicitCandidate = () =>
    candidates.find(
      (candidate) =>
        candidate.code === 'explicit_prefix' ||
        candidate.code === 'explicit_suffix' ||
        candidate.code === 'unique_explicit'
    ) || null;
  const fallback = () => {
    // corrupted_implicit is only valid for implicit/corrupted contexts; it must
    // never win a normal affix just because the same stat text exists on a
    // corruption implicit.
    const pool = candidates.filter(
      (candidate) =>
        context.type === 'implicit' ||
        context.corrupted ||
        candidate.code !== 'corrupted_implicit'
    );
    const normal = explicitCandidate();
    if (normal && context.type !== 'implicit') return normal;
    return [...(pool.length ? pool : candidates)].sort(
      (a, b) => DOMAIN_PRIORITY.indexOf(a.code) - DOMAIN_PRIORITY.indexOf(b.code)
    )[0];
  };
  if (/^Socketed Gems are Supported by/i.test(context.text || '')) {
    return candidates.find((candidate) => candidate.code === 'socketed_gem_or_rune') || candidates[0];
  }
  if (context.variant === 'foulborn') {
    // Only a Foulborn-exclusive template is labelled Foulborn. Ordinary stats
    // that also exist in the normal explicit pool stay explicit.
    const foulborn = candidates.find((candidate) => candidate.code === 'foulborn' || candidate.origin === 'ModFoulborn');
    const explicit = candidates.find(
      (candidate) => candidate.code === 'explicit_prefix' || candidate.code === 'explicit_suffix'
    );
    if (foulborn && !explicit) return foulborn;
  }
  if (context.type === 'implicit') {
    // An uncorrupted item's implicit is its base implicit. A corruption implicit
    // only wins when the item is actually corrupted (or no base implicit exists).
    if (context.corrupted) {
      const corrupted = candidates.find((candidate) => candidate.code === 'corrupted_implicit');
      if (corrupted) return corrupted;
    }
    const base = candidates.find((candidate) => candidate.code === 'base_implicit');
    if (base) return base;
    const implicit = candidates.find((candidate) => candidate.kind === 'implicit');
    if (implicit) return implicit;
  }
  if (context.type === 'fractured') {
    const fractured = candidates.find((candidate) => candidate.code === 'fractured');
    return fractured || explicitCandidate() || fallback();
  }
  if (context.type === 'crafted') {
    const crafted = candidates.find((candidate) => candidate.code === 'crafted');
    return crafted || explicitCandidate() || fallback();
  }
  if (context.type === 'desecrated' || context.type === 'sanctified') {
    // For search, a desecrated/sanctified affix is the same player-facing stat
    // as its normal explicit version. Prefer the normal explicit template so
    // the trade filter is the normal one; the source label still comes from
    // the item header. Only fall back to the special source template when no
    // normal template exists for that text.
    const normal = explicitCandidate();
    if (normal) return normal;
    const source = candidates.find((candidate) => candidate.code === context.type);
    if (source) return source;
    return fallback();
  }
  if (
    context.type === 'rune' ||
    context.type === 'augment' ||
    context.type === 'soulcore' ||
    context.type === 'socketed_gem_or_rune'
  ) {
    const rune =
      candidates.find((candidate) => candidate.code === 'rune') ||
      candidates.find((candidate) => candidate.code === 'socketed_gem_or_rune');
    return rune || explicitCandidate() || fallback();
  }
  if (context.type === 'veiled') {
    return candidates.find((candidate) => candidate.code === 'veiled') || explicitCandidate() || fallback();
  }
  if (context.type === 'scourge') {
    return candidates.find((candidate) => candidate.code === 'scourge') || explicitCandidate() || fallback();
  }
  if (context.type === 'enchant') {
    const enchant = candidates.find((candidate) => candidate.code === 'enchant');
    return enchant || explicitCandidate() || fallback();
  }
  if (context.type === 'explicit' || context.type === 'prefix' || context.type === 'suffix') {
    const explicit = explicitCandidate();
    if (explicit) return explicit;
  }
  return fallback();
}

function expectedTradeType(domain) {
  if (domain === 'crafted') return 'crafted';
  if (domain === 'fractured') return 'fractured';
  if (domain.includes('implicit')) return 'implicit';
  if (domain === 'enchant') return 'enchant';
  if (domain === 'scourge') return 'scourge';
  // Rune/soul-core/augment mods live in the separate Rune trade family; the
  // explicit family does not include them. Matrix trade rows store the Rune
  // family's raw GGG stat type ("augment"), even though the published trade
  // table groups these ids under the "rune" group.
  if (domain === 'rune') return 'augment';
  return 'explicit';
}

function pickTradeStat(stats, domain) {
  if (!stats || !stats.length) return null;
  const wanted = expectedTradeType(domain);
  return stats.find((stat) => stat.stat_type === wanted) || stats[0];
}

function refineCandidate(chosen, candidates, context) {
  const sameDomain = candidates.filter((candidate) => candidate.code === chosen.code);
  if (!sameDomain.length) return chosen;
  const wantedTrade = expectedTradeType(chosen.code);
  const originPriority = {
    explicit_prefix: ['ModExplicit', 'ModItem', 'ModItemExclusive'],
    explicit_suffix: ['ModExplicit', 'ModItem', 'ModItemExclusive'],
    unique_explicit: ['ModItemExclusive', 'ModItem', 'ModExplicit', 'ModImplicit'],
    base_implicit: ['ModImplicit'],
    foulborn: ['ModFoulborn'],
    socketed_gem_or_rune: ['ModFoulborn', 'ModExplicit', 'ModItem'],
    cluster_notable: ['ModJewelCluster'],
    cluster_enchant: ['ModJewelCluster']
  }[chosen.code] || [];
  const score = (candidate) => {
    let value = 0;
    if (candidate.statIds.some((stat) => stat.stat_type === wantedTrade)) value += 10;
    // Prefer the template that can roll on this item's base tags. The wand,
    // staff and focus versions of "#% more Spell Damage" share one normalized
    // text but have different trade stat IDs.
    for (const tag of context.itemTags || []) {
      if (candidate.weightTags && candidate.weightTags.has(tag)) value += 20;
    }
    const originIndex = originPriority.indexOf(candidate.origin);
    if (originIndex >= 0) value += 5 - originIndex;
    if (context.variant === 'foulborn' && candidate.origin === 'ModFoulborn') value += 2;
    return value;
  };
  return [...sameDomain].sort((a, b) => score(b) - score(a))[0];
}

class MatrixEngine {
  constructor(dbFile = DEFAULT_DB) {
    this.dbFile = dbFile;
    this.game = path.resolve(dbFile) === path.resolve(POE2_DB) ? 'poe2' : 'poe1';
    this.db = new DatabaseSync(dbFile, { readOnly: true });
    this.db.exec('PRAGMA mmap_size = 268435456; PRAGMA cache_size = -32768; PRAGMA temp_store = MEMORY;');
    this.cache = new Map();
    this.baseSearchRows = null;
    this.uniqueSearchRows = null;
    this.influenceLabelRows = null;
  }

  close() {
    this.db.close();
  }

  meta() {
    return Object.fromEntries(
      this.db.prepare('SELECT key, value FROM dataset_meta').all().map((row) => [row.key, row.value])
    );
  }

  base(name) {
    const cleaned = cleanBaseName(name);
    if (!cleaned) return null;
    const key = `base:${cleaned.toLowerCase()}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const row = this.db
      .prepare(
        `SELECT b.*, c.name AS class_name
         FROM item_bases b LEFT JOIN item_classes c ON c.id = b.class_id
         WHERE b.game_id = ? AND b.name = ? COLLATE NOCASE
         ORDER BY b.id LIMIT 1`
      )
      .get(this.game, cleaned);
    const value = row
      ? {
          ...row,
          tags: JSON.parse(row.tags_json || '{}'),
          properties: JSON.parse(row.properties_json || '{}'),
          influenceTags: JSON.parse(row.influence_tags_json || '{}')
        }
      : null;
    this.cache.set(key, value);
    return value;
  }

  /**
   * How many bases in the same class share a base-implicit line. A line shared
   * by most of the class (e.g. every Trap grants Shrapnel Trap, every Shield
   * grants Raise Shield) should not pin one exact base in a price search.
   */
  baseImplicitShare(name, implicitLine) {
    const cleaned = cleanBaseName(name);
    if (!cleaned) return null;
    const key = `base-implicit-share:${cleaned.toLowerCase()}|${implicitLineKey(implicitLine)}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const baseRow = this.base(cleaned);
    let value = null;
    if (baseRow) {
      const wanted = implicitLineKey(implicitLine);
      if (wanted) {
        const rows = this.db
          .prepare('SELECT implicit FROM item_bases WHERE game_id = ? AND class_id = ?')
          .all(this.game, baseRow.class_id);
        let matching = 0;
        for (const row of rows) {
          const lines = String(row.implicit || '').split(/\r?\n/);
          if (lines.some((line) => implicitLineKey(line) === wanted)) matching += 1;
        }
        value = { total: rows.length, matching };
      }
    }
    this.cache.set(key, value);
    return value;
  }

  /** Base row for a unique name (used to detect PoE1/PoE2 item mismatches). */
  uniqueBase(name) {
    const cleaned = String(name || '').trim();
    if (!cleaned) return null;
    const key = `unique-base:${cleaned.toLowerCase()}`;
    if (this.cache.has(key)) return this.cache.get(key);
    let value = null;
    try {
      const row = this.db
        .prepare(
          `SELECT b.name, b.tags_json, c.name AS class_name
           FROM unique_items u
           JOIN item_bases b ON b.id = u.base_id
           LEFT JOIN item_classes c ON c.id = b.class_id
           WHERE u.game_id = ? AND u.name = ? COLLATE NOCASE
           ORDER BY u.id LIMIT 1`
        )
        .get(this.game, cleaned);
      value = row
        ? {
            name: row.name,
            className: row.class_name,
            tags: JSON.parse(row.tags_json || '{}')
          }
        : null;
    } catch {
      value = null;
    }
    this.cache.set(key, value);
    return value;
  }

  /** Every printed base-implicit line for bases with this name (variants can differ). */
  baseImplicitTexts(name) {
    const value = String(name || '');
    const rows = this.db
      .prepare(
        `SELECT implicit FROM item_bases
         WHERE lower(name) = lower(?) OR lower(name) LIKE lower(?) || ' (%'`
      )
      .all(value, value);
    const out = [];
    for (const row of rows) {
      for (const line of String(row.implicit || '').split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) out.push(trimmed);
      }
    }
    return [...new Set(out)];
  }

  /**
   * Unique items that can drop on this base (including variant-named bases such
   * as "Two-Toned Boots (Armour/Evasion)"). Used to resolve unidentified uniques
   * to their unique name, like Awakened's "Which one?" prompt.
   */
  unidentifiedUniqueCandidates(name) {
    const value = String(name || '').trim();
    if (!value) return [];
    const rows = this.db
      .prepare(
        `SELECT DISTINCT u.id, u.name, b.name AS base_name
         FROM unique_items u JOIN item_bases b ON b.id = u.base_id
         WHERE lower(b.name) = lower(?) OR lower(b.name) LIKE lower(?) || ' (%'
         ORDER BY u.name COLLATE NOCASE`
      )
      .all(value, value);
    const seen = new Set();
    const out = [];
    for (const row of rows) {
      const key = String(row.name || '').toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ id: row.id, name: row.name, base: row.base_name || value });
    }
    return out;
  }

  rarityRules(category = 'general') {
    return this.db
      .prepare('SELECT * FROM rarity_slot_rules WHERE game_id = ? AND item_category = ?')
      .all(this.game, category)
      .map((row) => ({ ...row }));
  }

  pools(baseId) {
    return this.db
      .prepare('SELECT pool, domain_code, mod_count FROM base_mod_pools WHERE base_id = ? ORDER BY pool, domain_code')
      .all(baseId);
  }

  /**
   * Resolve a socketed rune/soul-core stat to its source rune and tier.
   * Every tier of a rune shares one normalized stat text, so the actual roll
   * values disambiguate Lesser / plain / Greater / Perfect and named variants.
   */
  runeInfo(text, values = []) {
    const normalized = normalizeStat(text);
    if (!normalized) return null;
    let rows = [];
    try {
      rows = this.db
        .prepare(
          `SELECT m.key, mt.text
           FROM modifier_texts mt
           JOIN modifiers m ON m.id = mt.modifier_id
           WHERE m.origin = 'ModRunes' AND mt.normalized = ?`
        )
        .all(normalized);
    } catch {
      return null;
    }
    if (!rows.length) return null;
    const wanted = (Array.isArray(values) ? values : [values])
      .flat(Infinity)
      .map(Number)
      .filter(Number.isFinite);
    const score = (row) => {
      const nums = [...String(row.text || '').matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
      if (!nums.length || !wanted.length) return 0;
      if (nums.length === wanted.length) {
        const diff = nums.reduce((sum, value, index) => sum + Math.abs(value - wanted[index]), 0);
        return 100 - Math.min(99, diff);
      }
      return 50 - Math.min(49, Math.abs(nums[0] - wanted[0]));
    };
    const tierOf = (name) => {
      const lower = String(name || '').toLowerCase();
      if (lower.includes('soul core')) return 'soulcore';
      if (/^perfect\b/.test(lower)) return 'perfect';
      if (/^greater\b/.test(lower)) return 'greater';
      if (/^lesser\b/.test(lower)) return 'lesser';
      if (!/\brune\b/.test(lower) || /\brune of\b/.test(lower)) return 'special';
      return 'basic';
    };
    const ranked = rows.map((row) => ({ row, score: score(row) })).sort((a, b) => b.score - a.score);
    const best = ranked[0].row;
    const key = String(best.key || '');
    const name = key.split(':')[1] || '';
    // Several rune tiers can print the same stat values (e.g. 15% increased
    // Global Armour, Evasion and Energy Shield). If the top matches disagree
    // between a basic and a high tier, the item text cannot prove the tier:
    // mark it ambiguous so defaults stay conservative.
    const allowed = new Set(['greater', 'perfect', 'soulcore', 'special']);
    const topTiers = [
      ...new Set(
        ranked
          .filter((entry) => entry.score === ranked[0].score)
          .map((entry) => tierOf(String(entry.row.key || '').split(':')[1] || ''))
      )
    ];
    const tier =
      topTiers.length === 1
        ? topTiers[0]
        : topTiers.every((value) => allowed.has(value))
          ? topTiers[0]
          : 'ambiguous';
    return { key, name, tier };
  }

  classify(text, context = {}) {
    const normalized = normalizeStat(text);
    if (!normalized) {
      return {
        normalized: '',
        domain: 'unknown_unclassified',
        domainLabel: 'Unknown / unclassified',
        kind: 'unknown',
        confidence: 'none',
        candidates: []
      };
    }
    const rows = this.db
      .prepare(
        `SELECT m.id AS modifier_id, m.key, m.origin, m.type, m.affix, m.influence, m.multi_roll,
                d.code, d.label, d.kind,
                (SELECT GROUP_CONCAT(w.tag || '=' || w.weight, ',')
                 FROM modifier_weight_tags w WHERE w.modifier_id = m.id) AS weight_tags
         FROM modifier_texts mt
         JOIN modifiers m ON m.id = mt.modifier_id
         JOIN modifier_domains d ON d.id = m.domain_id
         WHERE mt.normalized = ?
         LIMIT 80`
      )
      .all(normalized);
    if (!rows.length) {
      return {
        normalized,
        domain: 'unknown_unclassified',
        domainLabel: 'Unknown / unclassified',
        kind: 'unknown',
        confidence: 'none',
        candidates: []
      };
    }
    const candidates = rows.map((row) => ({
      modifierId: row.modifier_id,
      key: row.key,
      origin: row.origin,
      type: row.type,
      affix: row.affix,
      influence: row.influence,
      multiRoll: Boolean(row.multi_roll),
      code: row.code,
      label: row.label,
      kind: row.kind,
      weightTags: new Map(
        String(row.weight_tags || '')
          .split(',')
          .map((entry) => entry.split('='))
          .filter(([tag, weight]) => tag && Number(weight) > 0)
          .map(([tag, weight]) => [tag, Number(weight)])
      ),
      statIds: this.db
        .prepare('SELECT stat_id, stat_text, stat_type FROM modifier_trade_stats WHERE modifier_id = ?')
        .all(row.modifier_id)
    }));
    // ModAssassinCoin (Prospero's Coins) shares stat text with normal ring
    // suffixes (e.g. "+X% to Fire Resistance"). Those coin-only templates must
    // never be matched on ordinary equipment.
    const coinContext = context.itemClass === 'Coin' || (context.itemTags || []).includes('coin');
    const usable = coinContext ? candidates : candidates.filter((candidate) => candidate.origin !== 'ModAssassinCoin');
    if (!usable.length) {
      return {
        normalized,
        domain: 'unknown_unclassified',
        domainLabel: 'Unknown / unclassified',
        kind: 'unknown',
        confidence: 'none',
        candidates
      };
    }
    const chosenBase = chooseDomain(usable, { ...context, text });
    if (!chosenBase) {
      return {
        normalized,
        domain: 'unknown_unclassified',
        domainLabel: 'Unknown / unclassified',
        kind: 'unknown',
        confidence: 'none',
        candidates
      };
    }
    const chosen = refineCandidate(chosenBase, usable, { ...context, text });
    const wantedType = expectedTradeType(chosen.code);
    const canonicalText = normalized;
    const canonical = this.db
      .prepare(
        `SELECT stat_id, stat_text, stat_type FROM trade_stat_texts
         WHERE normalized = ? AND stat_type = ?
         ORDER BY id LIMIT 1`
      )
      .get(canonicalText, wantedType);
    // The chosen modifier's own trade hash/ID is authoritative. Prefer the stat
    // whose text matches this mod line: hybrid modifiers carry several trade
    // hashes and picking the first one would apply the wrong stat (e.g. the
    // wand's "more Spell Damage + maximum Mana" prefix). Canonical text lookup
    // is only a fallback for legacy/unknown rows.
    const textMatchedStats = chosen.statIds.filter(
      (stat) => normalizeStat(stat.stat_text) === canonicalText
    );
    const tradeStat =
      pickTradeStat(textMatchedStats, chosen.code) ||
      pickTradeStat(chosen.statIds, chosen.code) ||
      canonical;
    return {
      normalized,
      modifierId: chosen.modifierId,
      key: chosen.key,
      origin: chosen.origin,
      domain: chosen.code,
      domainLabel: chosen.label,
      kind: chosen.kind,
      affix: chosen.affix,
      influence: chosen.influence,
      multiRoll: chosen.multiRoll,
      confidence: 'exact',
      tradeStat,
      tradeStats: chosen.statIds,
      candidates
    };
  }

  uniqueCandidates(item, statTexts) {
    const base = this.base(item.baseType);
    const uniqueStats = new Set(statTexts.map(normalizeStat).filter(Boolean));
    const byId = base
      ? this.db
          .prepare(
            `SELECT u.id, u.name, b.name AS base_name
             FROM unique_items u LEFT JOIN item_bases b ON b.id = u.base_id
             WHERE u.base_id = ?`
          )
          .all(base.id)
      : [];
    const byNameMatches = item.name
      ? this.db
          .prepare(
            `SELECT u.id, u.name, b.name AS base_name
             FROM unique_items u LEFT JOIN item_bases b ON b.id = u.base_id
             WHERE u.name = ? COLLATE NOCASE`
          )
          .all(item.name)
      : [];
    const rows = [...byId, ...byNameMatches];
    const byName = new Map();
    for (const row of rows) {
      if (!byName.has(row.id)) {
        byName.set(row.id, {
          id: row.id,
          name: row.name,
          base: row.base_name || item.baseType || '',
          signatures: new Set(),
          score: 0,
          hits: 0,
          precision: 0,
          recall: 0
        });
      }
    }
    const signatureQuery = this.db.prepare('SELECT normalized FROM unique_signatures WHERE unique_id = ?');
    for (const candidate of byName.values()) {
      for (const row of signatureQuery.all(candidate.id)) candidate.signatures.add(row.normalized);
    }
    for (const candidate of byName.values()) {
      if (!candidate.signatures.size || !uniqueStats.size) continue;
      let hits = 0;
      for (const stat of uniqueStats) if (candidate.signatures.has(stat)) hits += 1;
      candidate.hits = hits;
      candidate.precision = hits / uniqueStats.size;
      candidate.recall = hits / candidate.signatures.size;
      candidate.score = candidate.precision * 0.85 + Math.min(candidate.recall, 0.15);
      if (item.name && item.name.toLowerCase() === candidate.name.toLowerCase()) candidate.score += 0.03;
    }
    return [...byName.values()].sort((a, b) => b.score - a.score).slice(0, 12);
  }

  searchUniques(query, limit = 16) {
    const searchKey = (value) =>
      String(value || '')
        .toLowerCase()
        .replace(/['\u2018\u2019\u02bc`]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    const text = searchKey(query);
    if (text.length < 2) return [];
    const capped = Math.max(1, Math.min(30, Number(limit) || 16));
    if (!this.uniqueSearchRows) {
      this.uniqueSearchRows = this.db
        .prepare(
          `SELECT u.id, u.name, b.name AS base_name, c.name AS class_name,
                  EXISTS(SELECT 1 FROM unique_variants v
                         WHERE v.unique_id = u.id AND lower(v.label) = 'current') AS has_current
           FROM unique_items u
           LEFT JOIN item_bases b ON b.id = u.base_id
           LEFT JOIN item_classes c ON c.id = b.class_id
           WHERE lower(u.name) <> 'incomplete'`
        )
        .all()
        .map((row) => ({
          id: row.id,
          name: row.name,
          base: row.base_name || '',
          class: row.class_name || '',
          nameLower: searchKey(row.name),
          baseLower: searchKey(row.base_name),
          hasCurrent: Boolean(row.has_current)
        }));
    }
    const rank = (row) =>
      row.nameLower === text
        ? 0
        : row.nameLower.startsWith(text)
          ? 1
          : row.nameLower.includes(text)
            ? 2
            : row.baseLower.includes(text)
              ? 3
              : -1;
    const results = this.uniqueSearchRows
      .map((row) => ({ row, rank: rank(row) }))
      .filter((entry) => entry.rank >= 0)
      .sort((a, b) => a.rank - b.rank || a.row.name.localeCompare(b.row.name))
      .slice(0, capped)
      .map(({ row }) => ({
        id: row.id,
        name: row.name,
        base: row.base,
        class: row.class,
        hasCurrent: row.hasCurrent
      }));
    const seen = new Set(results.map((row) => `${row.name}\u0000${row.base}`));
    if (this.game === 'poe1') {
      for (const [index, entry] of uniqueCatalog().entries()) {
        if (results.length >= capped) break;
        const key = `${entry.name}\u0000${entry.base}`;
        if (seen.has(key)) continue;
        if (!String(entry.name).toLowerCase().includes(text) && !String(entry.base).toLowerCase().includes(text)) {
          continue;
        }
        seen.add(key);
        results.push({
          id: -(index + 1),
          name: entry.name,
          base: entry.base,
          class: entry.class,
          hasCurrent: true
        });
      }
    }
    return results.slice(0, capped);
  }

  /**
   * Everything the manual item editor needs for one unique: current and legacy
   * variants, the base each variant uses, and only that variant's modifier rows.
   */
  manualUnique(uniqueId) {
    if (Number(uniqueId) < 0) {
      if (this.game !== 'poe1') return null;
      const entry = uniqueCatalog()[-Number(uniqueId) - 1];
      if (!entry) return null;
      return {
        id: Number(uniqueId),
        name: entry.name,
        base: entry.base,
        class: entry.class,
        variants: [
          {
            id: null,
            label: 'Current',
            current: true,
            base: entry.base,
            fixed: false,
            mods: []
          }
        ]
      };
    }
    const unique = this.db
      .prepare(
        `SELECT u.id, u.name, b.name AS base_name, c.name AS class_name
         FROM unique_items u
         LEFT JOIN item_bases b ON b.id = u.base_id
         LEFT JOIN item_classes c ON c.id = b.class_id
         WHERE u.id = ?`
      )
      .get(uniqueId);
    if (!unique) return null;

    const variants = this.db
      .prepare(`SELECT id, label, definition FROM unique_variants WHERE unique_id = ? ORDER BY id`)
      .all(uniqueId);
    const baseNames = new Set(
      this.db.prepare('SELECT name FROM item_bases').all().map((row) => row.name.toLowerCase())
    );
    const rowQuery = this.db.prepare(
      `SELECT id, variant_id, text, normalized, implicit, multi_roll, condition,
              min_value, max_value, parts_json, variant_tag, variable
       FROM unique_mods WHERE unique_id = ? AND (? IS NULL OR variant_id = ?)
       ORDER BY id`
    );

    const build = (variant, fallbackRows) => {
      const rows = (fallbackRows || rowQuery.all(uniqueId, variant.id, variant.id)).filter(
        (row) => !baseNames.has(String(row.text || '').toLowerCase())
      );
      const baseRow = (fallbackRows || rowQuery.all(uniqueId, variant.id, variant.id)).find((row) =>
        baseNames.has(String(row.text || '').toLowerCase())
      );
      const seen = new Set();
      const alternativesByNorm = new Map();
      for (const row of rows) {
        const alternatives = alternativesByNorm.get(row.normalized) || [];
        const key = `${row.text}|${row.condition || ''}|${row.parts_json || ''}`;
        if (!alternatives.some((entry) => entry.key === key)) {
          alternatives.push({
            key,
            text: row.text,
            condition: row.condition || null,
            minValue: row.min_value,
            maxValue: row.max_value
          });
        }
        alternativesByNorm.set(row.normalized, alternatives);
      }
      const mods = [];
      for (const row of rows) {
        const key = `${row.normalized}|${row.condition || ''}|${row.parts_json || ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        mods.push({
          id: row.id,
          text: row.text,
          normalized: row.normalized,
          implicit: Boolean(row.implicit),
          multiRoll: Boolean(row.multi_roll),
          condition: row.condition || null,
          minValue: row.min_value,
          maxValue: row.max_value,
          parts: (() => {
            try {
              const parsed = JSON.parse(row.parts_json || '[]');
              return Array.isArray(parsed) ? parsed : [];
            } catch {
              return [];
            }
          })(),
          alternatives: (alternativesByNorm.get(row.normalized) || []).map(({ key: _key, ...entry }) => entry),
          variable: Boolean(row.variable)
        });
      }
      const label = variant.label || 'Current';
      return {
        id: variant.id,
        label,
        current: /^current$/i.test(label),
        base: baseRow ? baseRow.text : unique.base_name,
        fixed: mods.length > 0 && mods.every((mod) => !mod.variable),
        mods
      };
    };

    const list = variants.length
      ? variants.map((variant) => build(variant))
      : [build({ id: null, label: 'Current' }, rowQuery.all(uniqueId, null, null))];
    list.sort((a, b) => Number(b.current) - Number(a.current) || String(a.label).localeCompare(String(b.label)));
    return {
      id: unique.id,
      name: unique.name,
      base: unique.base_name,
      class: unique.class_name,
      variants: list
    };
  }

  searchBases(query, limit = 30) {
    const text = String(query || '').trim().toLowerCase();
    if (text.length < 2) return [];
    if (!this.baseSearchRows) {
      this.baseSearchRows = this.db
        .prepare(
          `SELECT b.id, b.name, c.name AS class_name
           FROM item_bases b LEFT JOIN item_classes c ON c.id = b.class_id
           WHERE c.name NOT IN ('Hidden Items','Quest Items','Atlas Upgrade Items')`
        )
        .all()
        .map((row) => ({
          id: row.id,
          name: row.name,
          class: row.class_name,
          lower: String(row.name || '').toLowerCase()
        }));
    }
    const capped = Math.max(1, Math.min(60, Number(limit) || 30));
    return this.baseSearchRows
      .map((row) => {
        const name = row.lower;
        const rank = name === text ? 0 : name.startsWith(text) ? 1 : name.includes(text) ? 2 : -1;
        return { row, rank };
      })
      .filter((entry) => entry.rank >= 0)
      .sort((a, b) => a.rank - b.rank || a.row.name.localeCompare(b.row.name))
      .slice(0, capped)
      .map(({ row }) => ({ id: row.id, name: row.name, class: row.class }));
  }

  influenceStatLabels() {
    if (this.influenceLabelRows) return this.influenceLabelRows;
    const labels = {
      eldritch_searing: 'searing',
      eldritch_eater: 'eater',
      influence_shaper: 'shaper',
      influence_elder: 'elder',
      influence_crusader: 'crusader',
      influence_redeemer: 'redeemer',
      influence_hunter: 'hunter',
      influence_warlord: 'warlord'
    };
    // A stat id can belong to several domains. Only label it as an influence
    // when every domain row for that id is the same influence; otherwise a
    // unique/base stat that happens to share the id would be mislabelled.
    const domainsByStat = new Map();
    try {
      const rows = this.db
        .prepare(
          `SELECT mts.stat_id, md.code
           FROM modifier_trade_stats mts
           JOIN modifiers m ON m.id = mts.modifier_id
           JOIN modifier_domains md ON md.id = m.domain_id`
        )
        .all();
      for (const row of rows) {
        const set = domainsByStat.get(row.stat_id) || new Set();
        set.add(row.code);
        domainsByStat.set(row.stat_id, set);
      }
    } catch {
      /* older database */
    }
    const map = new Map();
    for (const [statId, codes] of domainsByStat) {
      if (codes.size !== 1) continue;
      const label = labels[[...codes][0]];
      if (label) map.set(statId, label);
    }
    this.influenceLabelRows = map;
    return map;
  }

  searchGems(query, limit = 30) {
    const text = String(query || '').trim().toLowerCase();
    if (text.length < 2) return [];
    const variants = loadGemVariants(this.game);
    const ranked = [];
    for (const entry of variants) {
      const name = entry.name.toLowerCase();
      if (!name.includes(text)) continue;
      const rank = name === text ? 0 : name.startsWith(text) ? 1 : 2;
      ranked.push({ rank, entry });
    }
    ranked.sort((a, b) => a.rank - b.rank || a.entry.name.localeCompare(b.entry.name));
    return ranked
      .slice(0, Math.max(1, Math.min(60, Number(limit) || 30)))
      .map(({ entry }) => ({ ...entry, kind: 'gem' }));
  }

  manualMods(query, limit = 30) {
    const text = String(query || '').trim().toLowerCase();
    if (text.length < 2) return [];
    return this.db
      .prepare(
        `SELECT mt.text, GROUP_CONCAT(DISTINCT d.code) AS domains
         FROM modifier_texts mt
         JOIN modifiers m ON m.id = mt.modifier_id
         JOIN modifier_domains d ON d.id = m.domain_id
         WHERE d.code IN (
           'explicit_prefix','explicit_suffix','base_implicit','fractured',
           'crafted','veiled','delve_implicit','scourge','eldritch_searing','eldritch_eater',
           'corrupted_implicit','desecrated','sanctified','rune','unique_explicit'
         )
           AND lower(mt.text) LIKE ?
         GROUP BY mt.text
         ORDER BY CASE WHEN lower(mt.text) = ? THEN 0 ELSE 1 END, mt.text
         LIMIT ?`
      )
      .all(`%${text}%`, text, Math.max(1, Math.min(60, Number(limit) || 30)))
      .map((row) => {
        const domains = String(row.domains || '').split(',').filter(Boolean);
        return {
          text: row.text,
          implicit: domains.includes('base_implicit'),
          domains
        };
      });
  }

  corruptionMods(query, limit = 40) {
    const text = String(query || '').trim().toLowerCase();
    const capped = Math.max(1, Math.min(80, Number(limit) || 40));
    const like = `%${text}%`;
    const rows = this.db
      .prepare(
        `SELECT m.id, mt.text, mt.normalized, m.tags_json
         FROM modifiers m
         JOIN modifier_domains d ON d.id = m.domain_id
         JOIN modifier_texts mt ON mt.modifier_id = m.id
         WHERE d.code = 'corrupted_implicit'
           AND (? = '' OR lower(mt.text) LIKE ? OR lower(mt.normalized) LIKE ?)
         GROUP BY mt.text
         ORDER BY mt.text
         LIMIT ?`
      )
      .all(text, like, like, capped);
    return rows.map((row) => {
      let tags = [];
      try {
        tags = JSON.parse(row.tags_json || '[]');
      } catch {
        tags = [];
      }
      return { id: row.id, text: row.text, normalized: row.normalized, tags };
    });
  }

  uniqueDetails(uniqueId) {
    const unique = this.db
      .prepare(
        `SELECT u.id, u.name, b.name AS base_name
         FROM unique_items u LEFT JOIN item_bases b ON b.id = u.base_id
         WHERE u.id = ?`
      )
      .get(uniqueId);
    if (!unique) return null;
    const variantCount =
      this.db.prepare('SELECT COUNT(*) AS c FROM unique_variants WHERE unique_id = ?').get(uniqueId)?.c || 1;
    const variantLabels = this.db
      .prepare('SELECT id, label FROM unique_variants WHERE unique_id = ?')
      .all(uniqueId);
    // Patch-history variants are not random choices. A current item prints
    // the "Current" version's rows even when older/patch variants had other
    // bases, ranges or entirely different modifiers (Twyzel's 80-140 vs
    // 80-120 Physical Damage is the canonical example). Only rows belonging
    // to choice/option variants should be compared for the choice flag.
    const versionVariantIds = new Set(
      variantLabels
        .filter((variant) =>
          /^(?:Current|Pre\b|\d+(?:\.\d+)+)/i.test(String(variant.label || '').trim())
        )
        .map((variant) => variant.id)
    );
    const rawRows = this.db
      .prepare(
        `SELECT text, normalized, implicit, condition, min_value, max_value, variable,
                variant_id, variant_tag, parts_json
         FROM unique_mods WHERE unique_id = ? ORDER BY id`
      )
      .all(uniqueId);
    // A row is a random choice/pool modifier when it is only present on some
    // variants of the unique (e.g. Zana's Ingenuity's 20 random pool lines).
    // Such a row can be `variable = 0` within its own variant yet still be a
    // price-defining difference between copies.
    const variantSets = new Map();
    for (const row of rawRows) {
      const key = `${row.normalized || ''}|${row.condition || ''}|${row.parts_json || ''}`;
      const set = variantSets.get(key) || new Set();
      set.add(row.variant_id ?? 0);
      variantSets.set(key, set);
    }
    const rows = rawRows.map((row) => {
      const key = `${row.normalized || ''}|${row.condition || ''}|${row.parts_json || ''}`;
      const isVersionRow = versionVariantIds.has(row.variant_id);
      const appearsInAll = isVersionRow || (variantSets.get(key)?.size || 0) >= variantCount;
      return {
        ...row,
        variantCount,
        appearsInAll,
        choice: !isVersionRow && variantCount > 1 && !appearsInAll,
        alwaysFixed: appearsInAll && !row.variable,
        variable: Boolean(row.variable)
      };
    });
    return {
      id: unique.id,
      name: unique.name,
      base: unique.base_name,
      fixed: rows.length > 0 && rows.every((row) => row.alwaysFixed),
      rows: rows.map((row) => ({ ...row }))
    };
  }

  /**
   * The bundled data often attaches unique mods to one base row while the same
   * unique name has additional base/runemastered rows with no own mod rows.
   * Return the best-populated row for that name so callers can build a
   * name-level local layout for those variants.
   */
  uniqueDetailsByName(name) {
    if (!name) return null;
    const row = this.db
      .prepare(
        `SELECT u.id
         FROM unique_items u
         WHERE u.name = ? COLLATE NOCASE
           AND EXISTS (SELECT 1 FROM unique_mods m WHERE m.unique_id = u.id)
         ORDER BY (SELECT COUNT(*) FROM unique_mods m WHERE m.unique_id = u.id) DESC
         LIMIT 1`
      )
      .get(String(name));
    return row ? this.uniqueDetails(row.id) : null;
  }

  /** Whether the bundled unique identity list knows this name at all. */
  hasUniqueName(name) {
    if (!name) return false;
    return Boolean(
      this.db
        .prepare('SELECT 1 FROM unique_items WHERE name = ? COLLATE NOCASE LIMIT 1')
        .get(String(name))
    );
  }

  /**
   * Enrich a parsed item. The returned `stats` are copies; every original field
   * remains and the caller's item is not mutated.
   */
  recognize(item) {
    const base = this.base(item.baseType);
    const itemTags = Object.entries(base?.tags || {})
      .filter(([, value]) => Boolean(value))
      .map(([tag]) => tag);
    const stats = (item.mods || []).map((mod) => {
      const classification = this.classify(mod.text, {
        type: mod.type,
        variant: item.variant,
        corrupted: Boolean(item.corrupted),
        itemTags,
        itemClass: item.itemClass || base?.class_name || null,
        rarity: item.rarity || null
      });
      if (
        classification?.domain === 'rune' ||
        mod.type === 'rune' ||
        mod.label === 'rune' ||
        String(classification?.tradeStat?.stat_id || '').startsWith('rune.')
      ) {
        try {
          const info = this.runeInfo(mod.text, mod.values);
          if (info) classification.rune = info;
        } catch {
          /* rune metadata is optional */
        }
      }
      return { ...mod, classification };
    });
    const uniqueCandidates = this.uniqueCandidates(
      item,
      stats.map((stat) => stat.text)
    );
    const best = uniqueCandidates[0] || null;
    const unique = best ? this.uniqueDetails(best.id) : null;
    const confident =
      best &&
      best.hits >= 2 &&
      best.precision >= 0.45 &&
      !(item.variant && item.variant !== 'normal');
    const rarityMatches = base ? this.rarityRules() : [];
    return {
      engine: 'local-matrix',
      source: this.meta(),
      base: base
        ? {
            id: base.id,
            name: base.name,
            class: base.class_name,
            subType: base.sub_type,
            tags: base.tags,
            properties: base.properties,
            pools: this.pools(base.id)
          }
        : null,
      rarityRules: rarityMatches,
      uniqueCandidates,
      selectedUnique: confident ? best : null,
      unique,
      stats,
      unresolved: stats.filter((stat) => stat.classification.confidence === 'none').length
    };
  }
}

let shared = null;
let catalogCache = null;

function uniqueCatalog() {
  if (catalogCache) return catalogCache;
  try {
    const parsed = JSON.parse(fs.readFileSync(UNIQUE_CATALOG, 'utf8'));
    catalogCache = Array.isArray(parsed) ? parsed : [];
  } catch {
    catalogCache = [];
  }
  return catalogCache;
}

function getEngine(gameOrFile = 'poe1') {
  const dbFile = DB_FILES[gameOrFile] || gameOrFile || DEFAULT_DB;
  if (!shared || shared.dbFile !== dbFile) {
    if (shared) {
      try {
        shared.close();
      } catch {
        /* ignore */
      }
    }
    shared = new MatrixEngine(dbFile);
  }
  return shared;
}

module.exports = { MatrixEngine, getEngine, normalizeStat, chooseDomain, cleanBaseName, DEFAULT_DB, POE2_DB };
