'use strict';

/**
 * Native trade search: official GGG filter/stat schema, native query execution,
 * and locally saved searches. No page scraping and no embedded website.
 */

const fs = require('node:fs');
const path = require('node:path');
const { request, HttpError } = require('./http');
const { gameConfig, normalizeGame } = require('./game');
const { tradeUrl } = require('./query');
const { mapListing } = require('./client');
const { mapSearchMods, mapSocketedItems } = require('./search-mods');
const { loadItems, loadCurrencyIcons } = require('./items-data');

const SCHEMA_TTL = 24 * 60 * 60 * 1000;
let metaCache = null;
let metaCacheAt = 0;
const leagueCache = new Map();
const searchSessions = new Map();

function cacheDir(userDataDir) {
  return path.join(userDataDir, 'cache');
}

function savedFile(userDataDir) {
  return path.join(userDataDir, 'trade-searches-native.json');
}

function readSaved(userDataDir) {
  try {
    const items = JSON.parse(fs.readFileSync(savedFile(userDataDir), 'utf8'));
    return Array.isArray(items)
      ? items.filter((item) => item && item.id && item.name && item.state)
      : [];
  } catch {
    return [];
  }
}

function writeSaved(userDataDir, items) {
  try {
    fs.writeFileSync(savedFile(userDataDir), JSON.stringify(items.slice(0, 300), null, 2), 'utf8');
  } catch {
    /* saved searches are best effort */
  }
}

async function loadMeta(game = 'poe2') {
  const normalized = normalizeGame(game);
  if (metaCache && metaCache.game === normalized && Date.now() - metaCacheAt < SCHEMA_TTL) {
    return metaCache;
  }
  const config = gameConfig(normalized);
  const [filters, stats] = await Promise.all([
    request(`${config.data}/filters`, { policy: 'data' }),
    request(`${config.data}/stats`, { policy: 'data' })
  ]);
  metaCache = {
    game: normalized,
    filters: filters.json.result || [],
    stats: stats.json.result || []
  };
  metaCacheAt = Date.now();
  return metaCache;
}

function cleanValue(field, value) {
  if (!value || typeof value !== 'object') return null;
  if (field.option && typeof value.option === 'string' && value.option) {
    const out = { option: value.option };
    if (Number.isFinite(Number(value.min))) out.min = Number(value.min);
    if (Number.isFinite(Number(value.max))) out.max = Number(value.max);
    return out;
  }
  if (field.minMax) {
    const out = {};
    if (Number.isFinite(Number(value.min)) && value.min !== '') out.min = Number(value.min);
    if (Number.isFinite(Number(value.max)) && value.max !== '') out.max = Number(value.max);
    return Object.keys(out).length ? out : null;
  }
  if (field.input && typeof value.input === 'string' && value.input.trim()) return { input: value.input.trim() };
  return null;
}

const STAT_GROUP_TYPES = new Set(['and', 'not', 'if', 'count', 'weight', 'crucible', 'mercenary']);

function finiteNumber(value) {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function statFilter(stat, groupType = 'and') {
  if (!stat || typeof stat.id !== 'string') return null;
  const rawId = stat.id;
  const disabled = stat.disabled === true;
  if (rawId.includes('|')) {
    // Option stats use the full option-qualified stat id; GGG rejects the
    // base-id + value.option form for some stats (e.g. Prism of Belief skill
    // choices) by returning zero matches.
    return { id: rawId, disabled, hide: false };
  }
  const value = {};
  if (Number.isFinite(Number(stat.min)) && stat.min !== '') value.min = Number(stat.min);
  if (Number.isFinite(Number(stat.max)) && stat.max !== '') value.max = Number(stat.max);
  if (groupType === 'weight') {
    // GGG's weighted-sum groups carry the per-stat weight inside that stat's
    // value object; the group's own `value` is the total weight threshold.
    const weight = Number(stat.weight);
    value.weight = Number.isFinite(weight) && weight > 0 ? weight : 1;
  }
  return { id: rawId, value, disabled, hide: false };
}

function statGroupValue(group, type) {
  const rawMin = group?.min !== undefined ? group.min : group?.value?.min;
  const rawMax = group?.max !== undefined ? group.max : group?.value?.max;
  const value = {};
  const min = finiteNumber(rawMin);
  const max = finiteNumber(rawMax);
  if (min !== null) value.min = min;
  if (max !== null) value.max = max;
  // GGG expects a value threshold on COUNT and WEIGHTED SUM groups. Keep the
  // most useful defaults when the user leaves both fields blank.
  if (type === 'count' && min === null && max === null) value.min = 1;
  if (type === 'weight' && min === null && max === null) value.min = 0;
  return Object.keys(value).length ? value : null;
}

function buildStatGroup(group) {
  if (!group || typeof group !== 'object') return null;
  const rawType = String(group.type || 'and').toLowerCase();
  const type = STAT_GROUP_TYPES.has(rawType) ? rawType : 'and';
  const filters = [];
  for (const stat of Array.isArray(group.filters) ? group.filters : []) {
    const filter = statFilter(stat, type);
    if (filter) filters.push(filter);
  }
  if (!filters.length) return null;
  const out = { type, filters };
  if (type === 'count' || type === 'if' || type === 'weight' || type === 'crucible') {
    const value = statGroupValue(group, type);
    if (value) out.value = value;
  }
  return out;
}

function buildBody(payload, meta) {
  const fields = new Map();  for (const group of meta.filters) {
    for (const field of group.filters || []) fields.set(`${group.id}|${field.id}`, { group, field });
  }
  const query = {
    status: { option: payload.status || 'securable' },
    filters: {}
  };
  if (String(payload.name || '').trim()) query.name = String(payload.name).trim();
  if (String(payload.type || '').trim()) query.type = String(payload.type).trim();

  // Prefer the structured GGG stat groups. Old saved searches and external
  // callers that only send a flat `stats` list still become one AND group.
  const stats = [];
  const hasStatGroups = Array.isArray(payload.statGroups);
  if (hasStatGroups) {
    for (const group of payload.statGroups) {
      const built = buildStatGroup(group);
      if (built) stats.push(built);
    }
  } else {
    const andFilters = [];
    for (const stat of Array.isArray(payload.stats) ? payload.stats : []) {
      const filter = statFilter(stat, 'and');
      if (filter) andFilters.push(filter);
    }
    for (const stat of Array.isArray(payload.rawStats) ? payload.rawStats : []) {
      const filter = statFilter(stat, 'and');
      if (filter) andFilters.push(filter);
    }
    if (andFilters.length) stats.push({ type: 'and', filters: andFilters });
  }
  if (hasStatGroups && Array.isArray(payload.rawStats) && payload.rawStats.length) {
    let andGroup = stats.find((group) => group.type === 'and');
    if (!andGroup) {
      andGroup = { type: 'and', filters: [] };
      stats.unshift(andGroup);
    }
    for (const stat of payload.rawStats) {
      const filter = statFilter(stat, 'and');
      if (filter) andGroup.filters.push(filter);
    }
  }

  for (const [key, value] of Object.entries(payload.filters || {})) {
    const [groupId, fieldId] = key.split('|');
    const entry = fields.get(`${groupId}|${fieldId}`);
    if (!entry) continue;
    const cleaned = cleanValue(entry.field, value);
    if (!cleaned) continue;
    if (groupId === 'status_filters' && fieldId === 'status') {
      query.status = { option: cleaned.option };
      continue;
    }
    query.filters[groupId] = query.filters[groupId] || { filters: {} };
    query.filters[groupId].filters[fieldId] = cleaned;
  }
  // Deep-sort probes inject raw trade filters (armour_filters.ev, etc.) that are
  // not represented by the generic filter pane.
  if (payload.rawFilters && typeof payload.rawFilters === 'object') {
    for (const [groupId, group] of Object.entries(payload.rawFilters)) {
      if (!group || typeof group !== 'object') continue;
      query.filters[groupId] = query.filters[groupId] || { filters: {} };
      query.filters[groupId].filters = {
        ...(query.filters[groupId].filters || {}),
        ...(group.filters || {})
      };
    }
  }
  if (!Object.keys(query.filters).length) delete query.filters;
  const weightStats = Array.isArray(payload.weightStats)
    ? payload.weightStats.filter((id) => typeof id === 'string' && id)
    : [];
  if (weightStats.length) {
    stats.unshift({
      type: 'weight',
      filters: weightStats.map((id) => ({ id, value: { weight: 1 } }))
    });
  }
  // GGG/PoB weighted searches sort by `statgroup.<index>`, and purchase links
  // and public clients expect the weight group at index 0. Keep the UI order
  // untouched; only move the first weight group to the front of the payload.
  const weightIndex = stats.findIndex((group) => group.type === 'weight');
  if (weightIndex > 0) {
    const [weightGroup] = stats.splice(weightIndex, 1);
    stats.unshift(weightGroup);
  }
  if (stats.length) query.stats = stats;
  const hasWeightGroup = stats.some((group) => group.type === 'weight');
  const explicitSort = Boolean(payload.sortKey);
  const body = { query, sort: { price: 'asc' } };
  if (explicitSort) {
    body.sort = {
      [String(payload.sortKey)]: payload.sortDirection === 'asc' ? 'asc' : 'desc'
    };
  }
  if (hasWeightGroup) {
    // Weighted-sum searches default to GGG's statgroup.0 sort. Explicit client
    // sorts (e.g. price) are respected, except for the legacy weightStats path
    // used by deep-sort probes.
    if (!explicitSort || weightStats.length) body.sort = { 'statgroup.0': 'desc' };
    body.engine = 'new';
  }
  return body;
}

/**
 * POESESSID exists for anonymous visitors too, so cookie presence is not a
 * login check. /api/profile is 401 until the session belongs to an account.
 */
async function loginProfile() {
  const debugFile = path.join(process.env.APPDATA || '', 'Nyxih', 'trade-auth-debug.log');
  const record = (entry) => {
    try {
      fs.appendFileSync(debugFile, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, 'utf8');
      const lines = fs.readFileSync(debugFile, 'utf8').trim().split('\n');
      if (lines.length > 60) fs.writeFileSync(debugFile, `${lines.slice(-60).join('\n')}\n`, 'utf8');
    } catch {
      /* diagnostics only */
    }
  };
  try {
    const { json } = await request('https://www.pathofexile.com/api/profile', {
      policy: 'data',
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' }
    });
    const account = json?.name || json?.account?.name || '';
    record({ ok: true, account, keys: Object.keys(json || {}), kind: 'profile' });
    return { loggedIn: Boolean(account), account };
  } catch (error) {
    record({ ok: false, status: error?.status || null, code: error?.code || null, message: error?.message, kind: 'profile' });
    if (error && (error.status === 401 || error.status === 403)) return { loggedIn: false, account: '' };
    throw error;
  }
}

async function isLoggedIn() {
  return (await loginProfile()).loggedIn;
}

async function iconChoices({ game = 'poe2', cacheDir }) {
  try {
    const icons = await loadCurrencyIcons({ cacheDir, game: normalizeGame(game) });
    return Object.entries(icons)
      .filter(([, url]) => url)
      .map(([id, url]) => ({ id, url }))
      .slice(0, 40);
  } catch {
    return [];
  }
}

async function leagues(game = 'poe2') {  const normalized = normalizeGame(game);
  const config = gameConfig(normalized);
  const cached = leagueCache.get(normalized);
  if (cached && Date.now() - cached.at < 60 * 60 * 1000) return cached.result;
  const { json } = await request(`${config.data}/leagues`, { policy: 'data' });
  const result = (json.result || [])
    .filter((entry) => entry && entry.id)
    .map((entry) => ({ id: entry.id, text: entry.text || entry.id, realm: entry.realm || '' }));
  leagueCache.set(normalized, { at: Date.now(), result });
  return result;
}

async function travel({ game = 'poe2', token }) {
  if (!token) throw new Error('This listing has no hideout token.');
  const normalized = normalizeGame(game);
  const config = gameConfig(normalized);
  const debugFile = path.join(process.env.APPDATA || '', 'Nyxih', 'trade-travel-debug.log');
  const record = (entry) => {
    try {
      fs.appendFileSync(debugFile, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, 'utf8');
      const lines = fs.readFileSync(debugFile, 'utf8').trim().split('\n');
      if (lines.length > 40) fs.writeFileSync(debugFile, `${lines.slice(-40).join('\n')}\n`, 'utf8');
    } catch {
      /* diagnostics only */
    }
  };
  const tokenTail = String(token).slice(-10);
  try {
    const { json, status } = await request(`${config.api}/whisper`, {
      method: 'POST',
      body: { token },
      policy: 'whisper'
    });
    record({ ok: true, status: status || 200, tokenTail, response: json });
    return { ok: true, result: json };
  } catch (error) {
    record({ ok: false, status: error?.status || null, tokenTail, message: error?.message });
    throw error;
  }
}

const CURRENCY_LABEL = {
  alch: 'alch',
  chaos: 'chaos',
  divine: 'divine',
  exalted: 'exalted',
  mirror: 'mirror',
  vaal: 'vaal',
  regal: 'regal',
  aug: 'aug',
  transmute: 'transmute',
  alteration: 'alteration',
  scroll: 'scroll',
  gold: 'gold'
};

function currencyLabel(id) {
  return CURRENCY_LABEL[id] || id || '?';
}

function cleanTradeTokens(text) {
  return String(text || '').replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_match, base, alias) => alias || base);
}

function propertySortKey(name) {
  return cleanTradeTokens(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function propertyNumberValue(values) {
  const text = values.join(' ');
  const range = text.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
  if (range) return (Number(range[1]) + Number(range[2])) / 2;
  const numbers = [...text.matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
  return numbers.length ? numbers[0] : null;
}

function buildPreview(item = {}) {
  const values = (entry) =>
    (entry.values || [])
      .map((value) => (Array.isArray(value) ? value[0] : value))
      .filter((value) => value !== null && value !== undefined && value !== '')
      .map((value) => cleanTradeTokens(value));
  // Newer trade fetches put these displayed stat lines in properties as a
  // template ("Recovers {0} Mana every {1} Seconds") plus typed values. Keep
  // the second value entry: 1 marks an augmented (blue) roll on GGG's card.
  const valueParts = (entry) =>
    (entry.values || [])
      .map((value) => {
        const text = Array.isArray(value) ? value[0] : value;
        if (text === null || text === undefined || text === '') return null;
        const style = Array.isArray(value) ? Number(value[1]) : 0;
        return { text: cleanTradeTokens(text), style: Number.isFinite(style) ? style : 0 };
      })
      .filter(Boolean);
  const properties = [];
  const tags = [];
  let itemClass = '';
  const gem =
    String(item.frameTypeId || '').toLowerCase() === 'gem' || Number(item.frameType) === 4;
  for (const property of item.properties || []) {
    const rawName = String(property.name || '');
    const name = cleanTradeTokens(rawName);
    const propertyValues = values(property);
    const templated = /\{\d+\}/.test(rawName);
    if (!propertyValues.length) {
      // Gems put their keyword tags in a value-less property whose name is the
      // raw "[Attack], [Buff], [Trigger], [AoESkill|AoE], …" markup. Extract
      // those as tags instead of mistaking it for the item class.
      const tagOnly = /^(?:\s*\[[^\]]+\]\s*[,/]?\s*)+$/i.test(rawName);
      const tagTokens = [...rawName.matchAll(/\[([^\]|]+)(?:\|([^\]]+))?\]/g)].map((match) =>
        cleanTradeTokens(match[2] || match[1])
      );
      if (tagOnly && tagTokens.length) {
        tags.push(...tagTokens);
        // Weapons and shields carry their class as a single bracketed tag
        // ("[Dagger]", "[Tower Shield]", ...) instead of a plain class
        // property. Keep it as the item class so search features can tell
        // local weapon/armour stats apart from global ones.
        if (!itemClass && !gem && tagTokens.length === 1) itemClass = tagTokens[0];
        continue;
      }
      if (!templated) {
        if (!itemClass && name) itemClass = name;
        continue;
      }
    }
    if (templated) {
      const parts = valueParts(property);
      const segments = [];
      let cursor = 0;
      for (const match of rawName.matchAll(/\{(\d+)\}/g)) {
        if (match.index > cursor) {
          const literal = cleanTradeTokens(rawName.slice(cursor, match.index));
          if (literal) segments.push({ text: literal });
        }
        const part = parts[Number(match[1])];
        if (part) segments.push({ ...part, value: true });
        else segments.push({ text: match[0] });
        cursor = match.index + match[0].length;
      }
      if (cursor < rawName.length) {
        const literal = cleanTradeTokens(rawName.slice(cursor));
        if (literal) segments.push({ text: literal });
      }
      const evaluated = segments
        .map((segment) => segment.text)
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      properties.push({
        name: evaluated,
        values: propertyValues,
        key: propertySortKey(rawName),
        value: propertyNumberValue(propertyValues),
        inline: true,
        segments
      });
      continue;
    }
    properties.push({
      name,
      values: propertyValues,
      key: propertySortKey(name),
      value: propertyNumberValue(propertyValues)
    });
  }
  const gemSockets = gem
    ? Array.isArray(item.gemSockets) && item.gemSockets.length
      ? item.gemSockets.map((socket) => cleanTradeTokens(String(socket || 'W')))
      : Array.isArray(item.sockets)
        ? item.sockets.map((socket) =>
            cleanTradeTokens(String(socket?.type || socket?.colour || socket?.color || 'W'))
          )
        : []
    : [];
  // descrText is GGG's usage hint ("Right click to drink…") and is not part of
  // the official listing preview. The real effect description is secDescrText
  // (skill gems). Flavour text is a separate block shown after Corruption.
  const description = cleanTradeTokens(item.secDescrText || '');
  const helpText = cleanTradeTokens(item.descrText || '');
  const flavourText = (Array.isArray(item.flavourText) ? item.flavourText : [])
    .map((line) => cleanTradeTokens(String(line || '').replace(/\r/g, '')).trim())
    .filter(Boolean)
    .join('\n');
  return {
    itemClass: itemClass || (gem ? 'Gem' : ''),
    properties,
    requirements: (item.requirements || [])
      .map((requirement) => ({ name: cleanTradeTokens(requirement.name), values: values(requirement) }))
      .filter((requirement) => requirement.name && requirement.values.length),
    tags: [...new Set(tags)],
    description,
    helpText,
    flavourText,
    gem,
    gemSockets
  };
}

function extractItemStats(item = {}) {
  const stats = {};
  const properties = Array.isArray(item.properties) ? item.properties : [];
  const propertyNumber = (pattern) => {
    const property = properties.find((entry) => pattern.test(String(entry.name || '')));
    if (!property) return null;
    const text = String(property.values?.[0]?.[0] || '');
    const match = /-?\d+(?:\.\d+)?/.exec(text.replace(/,/g, ''));
    return match ? Number(match[0]) : null;
  };
  const extended = item.extended || {};
  const set = (key, value) => {
    const number = Number(value);
    if (Number.isFinite(number) && number > 0) stats[key] = number;
  };
  set('dps', extended.dps);
  set('pdps', extended.pdps);
  set('edps', extended.edps);
  set('aps', propertyNumber(/Attacks per Second/i) ?? extended.aps);
  if (!stats.pdps) {
    const physical = properties.find((entry) => /Physical Damage/i.test(String(entry.name || '')));
    const range = physical ? String(physical.values?.[0]?.[0] || '').match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/) : null;
    if (range && stats.aps) stats.pdps = Number((((Number(range[1]) + Number(range[2])) / 2) * stats.aps).toFixed(1));
  }
  if (!stats.edps) {
    const elemental = properties.find((entry) => /Elemental Damage/i.test(String(entry.name || '')));
    const range = elemental ? String(elemental.values?.[0]?.[0] || '').match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/) : null;
    if (range && stats.aps) stats.edps = Number((((Number(range[1]) + Number(range[2])) / 2) * stats.aps).toFixed(1));
  }
  if (!stats.dps && (stats.pdps || stats.edps)) {
    stats.dps = Number(((stats.pdps || 0) + (stats.edps || 0)).toFixed(1));
  }
  set('crit', propertyNumber(/Critical Hit Chance/i) ?? extended.crit);
  set('block', propertyNumber(/Block Chance|^Block$/i) ?? extended.block);
  set('armour', propertyNumber(/^Armour$|Armour Rating/i) ?? extended.armour);
  set('evasion', propertyNumber(/Evasion Rating/i) ?? extended.evasion);
  set('energyShield', propertyNumber(/Energy Shield/i) ?? extended.energyShield);
  set('ward', propertyNumber(/Runic Ward|Ward/i) ?? extended.ward);
  set('spirit', propertyNumber(/^Spirit$/i) ?? extended.spirit);
  return stats;
}

/** PoE2 fetch returns hideout_token but no ready-made whisper; build the official text. */
function buildWhisper(listing, raw, league) {
  if (raw?.whisper) return raw.whisper;
  const account = listing.account || raw?.account?.name || '';
  const itemName = listing.name || listing.typeLine || listing.baseType || 'item';
  const amount = listing.price?.amount;
  const currency = currencyLabel(listing.price?.currency);
  const stash = raw?.stash || {};
  let message = `@${account} Hi, I would like to buy your ${itemName} listed for ${amount} ${currency} in ${league}`;
  if (stash.name) {
    message += ` (stash tab "${stash.name}"`;
    if (Number.isFinite(Number(stash.x)) && Number.isFinite(Number(stash.y))) {
      message += `; position: left ${stash.x}, top ${stash.y}`;
    }
    message += ')';
  }
  return `${message}.`;
}

async function mapFetchedListings(fetched, { normalized, league, cacheDir }) {
  const listings = (fetched.result || [])
    .map((entry) => {
      const listing = mapListing(entry, new Map(), null, normalized);
      return listing
        ? {
            ...listing,
            raw: entry.listing || {},
            rawItem: entry.item || {},
            runes: mapSocketedItems(entry.item || {}),
            goldFee: Number.isFinite(Number(entry.listing?.fee)) ? Number(entry.listing.fee) : null,
            whisper: buildWhisper(listing, entry.listing, league),
            // Only hideout_token can actually travel to the seller's hideout.
            hideoutToken: entry.listing?.hideout_token || ''
          }
        : null;
    })
    .filter(Boolean)
    .map((listing) => ({
      id: listing.id,
      price: listing.price,
      goldFee: listing.goldFee,
      account: listing.account,
      indexed: listing.indexed,
      rarity: listing.rarity,
      gem: Boolean(listing.gem),
      gemLevel: listing.gemLevel ?? null,
      gemLevelMax: Boolean(listing.gemLevelMax),
      name: listing.name,
      typeLine: listing.typeLine,
      baseType: listing.baseType,
      itemClass: listing.itemClass,
      icon: listing.icon,
      ilvl: listing.ilvl,
      stats: extractItemStats(listing.rawItem),
      preview: buildPreview(listing.rawItem),
      corrupted: listing.corrupted,
      quality: listing.quality,
      sockets: listing.sockets,
      whisper: listing.whisper,
      hideoutToken: listing.hideoutToken,
      runes: listing.runes || [],
      stash: listing.raw?.stash || null,
      // Keep the full affix metadata (tier, name, level, roll ranges) so the
      // search card can show GGG-style hover info without changing layout.
      mods: mapSearchMods(listing.rawItem)
    }));
  try {
    const icons = await loadCurrencyIcons({ cacheDir, game: normalized });
    for (const listing of listings) {
      listing.price.icon = icons[listing.price.currency] || null;
    }
  } catch {
    /* text-only prices are fine */
  }
  return listings;
}

const SEARCH_PAGE_SIZE = 100;

async function search({ game = 'poe2', league, body, cacheDir, page = 1, batch = 10, fetch = true }) {
  const normalized = normalizeGame(game);
  const config = gameConfig(normalized);
  if (!body || !body.query) throw new Error('Nothing to search.');
  const { json } = await request(
    `${config.search}/${encodeURIComponent(league)}?page=${Math.max(1, Number(page) || 1)}`,
    {
    method: 'POST',
    body,
    policy: 'search'
    }
  );
  const allIds = json.result || [];
  const initialCount = Math.max(10, Math.min(20, Number(batch) || 10));
  const ids = allIds.slice(0, initialCount);
  rememberSearchSession(json.id, allIds, {
    game: normalized,
    league,
    body,
    page: Math.max(1, Number(page) || 1),
    total: json.total
  });
  const result = {
    id: json.id,
    total: typeof json.total === 'number' ? json.total : allIds.length,
    idsTotal: typeof json.total === 'number' ? json.total : allIds.length,
    nextOffset: ids.length,
    url: tradeUrl(league, json.id, normalized),
    league,
    game: normalized,
    listings: []
  };
  if (!ids.length || fetch === false) {
    result.probe = fetch === false;
    return result;
  }
  const fetchedEntries = [];
  for (let index = 0; index < ids.length; index += 10) {
    const chunk = ids.slice(index, index + 10);
    const { json: fetchedChunk } = await request(
      `${config.fetch}/${chunk.join(',')}?query=${encodeURIComponent(json.id)}${normalized === 'poe2' ? '&realm=poe2' : ''}`,
      { policy: 'fetch' }
    );
    fetchedEntries.push(...(fetchedChunk.result || []));
  }
  try {
    if (cacheDir) {
      const debugFile = path.join(path.dirname(cacheDir), 'trade-fetch-debug.log');
      const entries = fetchedEntries.map((entry) => ({
        keys: Object.keys(entry.listing || {}),
        whisper: Boolean(entry.listing?.whisper),
        token: Boolean(entry.listing?.whisper_token)
      }));
      fs.appendFileSync(
        debugFile,
        `${JSON.stringify({ at: new Date().toISOString(), game: normalized, ids: ids.length, entries })}\n`,
        'utf8'
      );
      const lines = fs.readFileSync(debugFile, 'utf8').trim().split('\n');
      if (lines.length > 40) fs.writeFileSync(debugFile, `${lines.slice(-40).join('\n')}\n`, 'utf8');
    }
  } catch {
    /* diagnostics must not break search */
  }
  result.listings = await mapFetchedListings({ result: fetchedEntries }, { normalized, league, cacheDir });
  result.whisperReady = result.listings.filter((listing) => listing.whisper).length;
  result.travelReady = result.listings.filter((listing) => listing.hideoutToken).length;
  return result;
}

function rememberSearchSession(id, ids, meta) {
  if (!id || !Array.isArray(ids) || !ids.length) return;
  searchSessions.set(id, { ids, at: Date.now(), page: 1, ...meta });
  if (searchSessions.size > 20) {
    const oldest = [...searchSessions.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) searchSessions.delete(oldest[0]);
  }
}

async function searchMore({ id, offset = 10, batch = 10, cacheDir, league, game = 'poe2' }) {
  const session = searchSessions.get(String(id || ''));
  if (!session) throw new Error('This search expired — run it again.');
  const normalized = normalizeGame(game || session.game);
  const config = gameConfig(normalized);
  const start = Math.max(0, Number(offset) || 0);
  const count = Math.max(1, Math.min(10, Number(batch) || 10));
  const total = Number(session.total) || session.ids.length;
  // The trade search endpoint pages by 100. Pull the next page of result IDs
  // only when the requested fetch range actually crosses that boundary.
  while (session.ids.length < start + count && session.page * SEARCH_PAGE_SIZE < total) {
    const nextPage = session.page + 1;
    const { json: pageJson } = await request(
      `${config.search}/${encodeURIComponent(league || session.league)}?page=${nextPage}`,
      { method: 'POST', body: session.body, policy: 'search' }
    );
    const pageIds = pageJson.result || [];
    if (!pageIds.length) break;
    const seen = new Set(session.ids);
    for (const resultId of pageIds) {
      if (!seen.has(resultId)) {
        seen.add(resultId);
        session.ids.push(resultId);
      }
    }
    session.page = nextPage;
    if (pageIds.length < SEARCH_PAGE_SIZE) break;
  }
  const ids = session.ids.slice(start, start + count);
  if (!ids.length) {
    return { ok: true, listings: [], nextOffset: start, idsTotal: total, done: true };
  }
  const { json: fetched } = await request(
    `${config.fetch}/${ids.join(',')}?query=${encodeURIComponent(id)}${normalized === 'poe2' ? '&realm=poe2' : ''}`,
    { policy: 'fetch' }
  );
  const listings = await mapFetchedListings(fetched, {
    normalized,
    league: league || session.league,
    cacheDir
  });
  return {
    ok: true,
    listings,
    nextOffset: start + ids.length,
    idsTotal: total,
    done: start + ids.length >= total
  };
}

function listSaved(userDataDir) {
  return readSaved(userDataDir);
}

function cleanFolderId(value) {
  const id = String(value || '').trim();
  return /^[A-Za-z0-9_-]{1,48}$/.test(id) ? id : '';
}

function cleanCategory(value) {
  const category = String(value || '').trim().slice(0, 60);
  return category === 'Uncategorized' ? '' : category;
}

async function suggestItems({ game = 'poe2', cacheDir, userDataDir, term }) {
  const query = String(term || '').trim().toLowerCase();
  if (query.length < 2) return [];
  const data = await loadItems({ cacheDir: cacheDir || (userDataDir ? path.join(userDataDir, 'cache') : undefined), game });
  const out = [];
  for (const name of data.uniques || []) {
    if (name.toLowerCase().includes(query)) out.push({ name, kind: 'unique', group: 'Unique' });
  }
  for (const name of data.bases || []) {
    if (name.toLowerCase().includes(query)) {
      const meta = data.meta?.get(name.toLowerCase());
      out.push({ name, kind: 'base', group: meta?.label || 'Base' });
    }
  }
  out.sort((a, b) => {
    const aStarts = a.name.toLowerCase().startsWith(query) ? 0 : 1;
    const bStarts = b.name.toLowerCase().startsWith(query) ? 0 : 1;
    return aStarts - bStarts || a.name.length - b.name.length;
  });
  const seen = new Set();
  return out.filter((entry) => {
    const key = `${entry.kind}|${entry.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 24);
}

function saveSearch(userDataDir, payload = {}) {
  const name = String(payload.name || '').trim().slice(0, 100);
  if (!name) return { ok: false, reason: 'name' };
  const queryState = payload.state;
  if (!queryState || typeof queryState !== 'object') return { ok: false, reason: 'state' };
  const items = readSaved(userDataDir);
  if (items.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, reason: 'duplicate' };
  }
  const item = {
    id: `search-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    game: normalizeGame(queryState.game),
    league: String(queryState.league || 'Standard'),
    state: queryState,
    icon: String(payload.icon || ''),
    color: /^#[0-9a-f]{6}$/i.test(String(payload.color || '')) ? String(payload.color) : '#c9ccd1',
    category: cleanCategory(payload.category),
    folderId: cleanFolderId(payload.folderId),
    note: String(payload.note || '').trim().slice(0, 1000),
    createdAt: new Date().toISOString()
  };
  items.unshift(item);
  writeSaved(userDataDir, items);
  return { ok: true, item };
}

function deleteSearch(userDataDir, id) {
  writeSaved(userDataDir, readSaved(userDataDir).filter((item) => item.id !== id));
  return true;
}

/** Update the state, name or note of one saved search. */
function updateSearch(userDataDir, payload = {}) {
  const id = String(payload.id || '');
  if (!id) return { ok: false, reason: 'id' };
  const items = readSaved(userDataDir);
  const item = items.find((entry) => entry.id === id);
  if (!item) return { ok: false, reason: 'missing' };
  if (Object.prototype.hasOwnProperty.call(payload, 'name')) {
    const name = String(payload.name || '').trim().slice(0, 100);
    if (!name) return { ok: false, reason: 'name' };
    if (items.some((entry) => entry.id !== id && entry.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, reason: 'duplicate' };
    }
    item.name = name;
  }
  if (Object.prototype.hasOwnProperty.call(payload, 'note')) {
    item.note = String(payload.note || '').trim().slice(0, 1000);
  }
  if (Object.prototype.hasOwnProperty.call(payload, 'category')) {
    item.category = cleanCategory(payload.category);
  }
  if (Object.prototype.hasOwnProperty.call(payload, 'folderId')) {
    item.folderId = cleanFolderId(payload.folderId);
  }
  if (Object.prototype.hasOwnProperty.call(payload, 'state')) {
    if (!payload.state || typeof payload.state !== 'object') return { ok: false, reason: 'state' };
    item.state = payload.state;
    item.game = normalizeGame(payload.state.game);
    item.league = String(payload.state.league || 'Standard');
  }
  writeSaved(userDataDir, items);
  return { ok: true, item };
}

/** Persist a full drag/drop order and any category moves in one write. */
function arrangeSaved(userDataDir, payload = {}) {
  if (!Array.isArray(payload.items)) return { ok: false, reason: 'items' };
  const items = readSaved(userDataDir);
  const byId = new Map(items.map((item) => [item.id, item]));
  const seen = new Set();
  const arranged = [];
  for (const entry of payload.items) {
    if (!entry || typeof entry !== 'object') continue;
    const id = String(entry.id || '');
    const item = byId.get(id);
    if (!item || seen.has(id)) continue;
    if (Object.prototype.hasOwnProperty.call(entry, 'category')) {
      item.category = cleanCategory(entry.category);
    }
    if (Object.prototype.hasOwnProperty.call(entry, 'folderId')) {
      item.folderId = cleanFolderId(entry.folderId);
    }
    seen.add(id);
    arranged.push(item);
  }
  for (const item of items) {
    if (!seen.has(item.id)) arranged.push(item);
  }
  writeSaved(userDataDir, arranged);
  return { ok: true, items: arranged };
}

/**
 * Import a validated folder snapshot as fresh, normal local saved searches.
 * removeIds is used by the recipient's explicit Update action to replace the
 * previously imported searches in that local folder. One write means a failed
 * import cannot leave half a shared folder behind.
 */
function importSharedSearches(userDataDir, payload = {}) {
  const remove = new Set(
    Array.isArray(payload.removeIds) ? payload.removeIds.map((id) => String(id || '')) : []
  );
  const existing = readSaved(userDataDir).filter((item) => !remove.has(item.id));
  const taken = new Set(existing.map((item) => String(item.name || '').toLowerCase()));
  const incoming = Array.isArray(payload.items) ? payload.items : [];
  if (incoming.length > 300) return { ok: false, reason: 'too_many' };
  const added = [];
  for (const entry of incoming) {
    if (!entry || typeof entry !== 'object') return { ok: false, reason: 'item' };
    const name = String(entry.name || '').trim().slice(0, 100);
    if (!name || taken.has(name.toLowerCase())) return { ok: false, reason: 'duplicate' };
    if (!entry.state || typeof entry.state !== 'object' || Array.isArray(entry.state)) {
      return { ok: false, reason: 'state' };
    }
    taken.add(name.toLowerCase());
    added.push({
      id: `search-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      game: normalizeGame(entry.game || entry.state.game),
      league: String(entry.league || entry.state.league || 'Standard').slice(0, 80),
      state: JSON.parse(JSON.stringify(entry.state)),
      icon: String(entry.icon || '').slice(0, 2048),
      color: /^#[0-9a-f]{6}$/i.test(String(entry.color || '')) ? String(entry.color) : '#c9ccd1',
      category: cleanCategory(entry.category),
      folderId: cleanFolderId(entry.folderId),
      note: String(entry.note || '').trim().slice(0, 1000),
      createdAt: new Date().toISOString()
    });
  }
  const items = [...added, ...existing];
  writeSaved(userDataDir, items);
  return { ok: true, items: added, saved: items };
}

/** Rename a category across all saved searches (to='' = Uncategorized). */
function setCategory(userDataDir, payload = {}) {
  const from = String(payload.from || '').trim();
  const to = String(payload.to || '').trim().slice(0, 60);
  if (from === to) return { ok: true, items: readSaved(userDataDir) };
  const items = readSaved(userDataDir).map((item) =>
    String(item.category || '').trim() === from ? { ...item, category: to } : item
  );
  writeSaved(userDataDir, items);
  return { ok: true, items };
}

module.exports = {
  loadMeta,
  isLoggedIn,
  loginProfile,
  iconChoices,
  leagues,
  travel,
  buildBody,
  mapFetchedListings,
  search,
  searchMore,
  suggestItems,
  listSaved,
  cleanFolderId,
  importSharedSearches,
  saveSearch,
  deleteSearch,
  updateSearch,
  arrangeSaved,
  setCategory,
  HttpError
};
