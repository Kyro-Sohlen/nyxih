/**
 * Pure War Atlas calculations and formatting. Kept DOM-free so the ranking,
 * graph and map tests can exercise the same logic the window uses.
 */

export const WAR_VARIANTS = [
  { id: 'sc', label: 'Softcore' },
  { id: 'hc', label: 'Hardcore' },
  { id: 'ssf', label: 'SSF' },
  { id: 'hc-ssf', label: 'HC SSF' }
];

export const WAR_FACTIONS = [
  { id: 'Ezomyte', label: 'Ezomyte', color: '#e45d61', shape: 'shield' },
  { id: 'Maraketh', label: 'Maraketh', color: '#e4b54c', shape: 'diamond' },
  { id: 'Karui', label: 'Karui', color: '#3fb39e', shape: 'circle' }
];

export const WAR_FACTION_BY_ID = new Map(WAR_FACTIONS.map((faction) => [faction.id, faction]));
export const WAR_STANDARD_CASTLE_COUNT = 100;
export const MAP_VIEWBOX = { width: 1000, height: 620 };
export const MAP_WORLD = { xMin: -24, xMax: 24, yMin: -1, yMax: 23 };

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function numberOr(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function warFaction(name) {
  const key = String(name || '').trim();
  return (
    WAR_FACTION_BY_ID.get(key) ||
    WAR_FACTION_BY_ID.get(key.replace(/_/g, ' ')) || {
      id: key || 'Unknown',
      label: key || 'Unknown',
      color: '#8f98a6',
      shape: 'circle'
    }
  );
}

export function parseTimeSeconds(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : null;
}

export function formatAgo(seconds, nowMs = Date.now()) {
  if (seconds === null || seconds === undefined || seconds === '') return '—';
  const timestamp = Number(seconds);
  if (!Number.isFinite(timestamp)) return '—';
  const elapsed = Math.max(0, Math.floor(nowMs / 1000 - timestamp));
  if (elapsed < 60) return 'just now';
  if (elapsed < 3600) return `${Math.floor(elapsed / 60)}m ago`;
  if (elapsed < 86400) return `${Math.floor(elapsed / 3600)}h ago`;
  return `${Math.floor(elapsed / 86400)}d ago`;
}

export function formatDateTime(seconds) {
  if (seconds === null || seconds === undefined || seconds === '') return '—';
  const timestamp = Number(seconds);
  if (!Number.isFinite(timestamp)) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(timestamp * 1000));
  } catch {
    return new Date(timestamp * 1000).toLocaleString();
  }
}

export function formatHistoryHour(seconds) {
  return formatDateTime(Math.floor(Number(seconds) / 3600) * 3600);
}

export function accountNameMatches(entered, stored) {
  const wanted = String(entered || '').trim().toLowerCase();
  const actual = String(stored || '').trim().toLowerCase();
  if (!wanted || !actual) return false;
  if (wanted.includes('#')) return actual === wanted;
  return actual.split('#')[0] === wanted;
}

/**
 * Collapse raw five-minute readings to one reading per clock hour. The latest
 * report inside each hour wins, so the hourly point reflects the freshest data
 * for that hour instead of its first sample.
 */
export function hourlyReadings(readings) {
  const buckets = new Map();
  for (const reading of Array.isArray(readings) ? readings : []) {
    const fetchedAt = Number(reading?.fetchedAt);
    if (!Number.isFinite(fetchedAt)) continue;
    const hour = Math.floor(fetchedAt / 3600) * 3600;
    const existing = buckets.get(hour);
    if (
      !existing ||
      fetchedAt > Number(existing.fetchedAt) ||
      (fetchedAt === Number(existing.fetchedAt) && Number(reading?.id) > Number(existing.id))
    ) {
      buckets.set(hour, reading);
    }
  }
  return [...buckets.entries()]
    .sort(([left], [right]) => left - right)
    .map(([, reading]) => reading);
}

export function mergeHourlyReadings(existing, incoming) {
  return hourlyReadings([...(Array.isArray(existing) ? existing : []), ...(Array.isArray(incoming) ? incoming : [])]);
}

export function formatCount(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return Math.round(number).toLocaleString('en-US');
}

export function formatStrength(value) {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return `${(clamp(number, 0, 1) * 100).toFixed(1)}%`;
}

export function formatStrengthWhole(value) {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return `${Math.round(clamp(number, 0, 1) * 100)}%`;
}

export function formatChange(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  const points = number * 100;
  if (Math.abs(points) < 0.05) return '—';
  return `${points > 0 ? '+' : ''}${points.toFixed(1)} pp`;
}

export function flagLabel(key) {
  const raw = String(key || '').trim();
  const slug = raw.toLowerCase().replace(/[\s-]+/g, '_');
  if (slug === 'blood_moon' || slug === 'bloodmoon') return 'Blood Moon';
  if (
    slug === 'under_attack' ||
    slug === 'underattack' ||
    slug === 'attack' ||
    slug === 'attacked'
  ) {
    return 'Under attack';
  }
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function flagStateLabel(state) {
  if (state === 'added') return 'added';
  if (state === 'removed') return 'cleared';
  if (state === 'changed') return 'changed';
  return String(state || 'changed');
}

export function flagKeysOf(castle) {
  const flags = castle && castle.flags;
  return flags && typeof flags === 'object' && !Array.isArray(flags) ? Object.keys(flags) : [];
}

export function activeFlagCounts(castles) {
  const counts = {};
  for (const castle of castles) {
    for (const key of flagKeysOf(castle)) counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

export function maxCastleIndex(castles) {
  let max = WAR_STANDARD_CASTLE_COUNT - 1;
  for (const castle of castles) {
    const index = Number(castle && castle.index);
    if (Number.isFinite(index)) max = Math.max(max, index);
  }
  return max;
}

/**
 * Undirected adjacency + bridge/articulation analysis. The upstream feed leaves
 * out some indices (for example softcore's 79) while neighbours still mention
 * them; only edges whose endpoints both exist are plotted and analysed.
 */
export function analyzeCastleGraph(castles) {
  const valid = Array.isArray(castles)
    ? castles.filter((castle) => castle && Number.isFinite(Number(castle.index)))
    : [];
  const byIndex = new Map();
  for (const castle of valid) byIndex.set(Number(castle.index), castle);
  const edgeMap = new Map();
  for (const castle of valid) {
    const a = Number(castle.index);
    const neighbours = Array.isArray(castle.adjacent_castle_indices)
      ? castle.adjacent_castle_indices
      : [];
    for (const raw of neighbours) {
      const b = Number(raw);
      if (!Number.isFinite(b) || b === a || !byIndex.has(b)) continue;
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      if (!edgeMap.has(key)) edgeMap.set(key, a < b ? [a, b] : [b, a]);
    }
  }
  const edges = [...edgeMap.values()];
  const adjacency = new Map([...byIndex.keys()].map((index) => [index, []]));
  for (const [a, b] of edges) {
    adjacency.get(a).push(b);
    adjacency.get(b).push(a);
  }

  let time = 0;
  let components = 0;
  const discovery = new Map();
  const low = new Map();
  const bridges = [];
  const articulations = new Set();
  const visit = (u, parent) => {
    discovery.set(u, ++time);
    low.set(u, discovery.get(u));
    let children = 0;
    for (const v of adjacency.get(u) || []) {
      if (v === parent) continue;
      if (!discovery.has(v)) {
        children += 1;
        visit(v, u);
        low.set(u, Math.min(low.get(u), low.get(v)));
        if (low.get(v) > discovery.get(u)) bridges.push([u, v]);
        if (parent !== null && low.get(v) >= discovery.get(u)) articulations.add(u);
      } else if (discovery.get(v) < discovery.get(u)) {
        low.set(u, Math.min(low.get(u), discovery.get(v)));
      }
    }
    if (parent === null && children > 1) articulations.add(u);
  };
  for (const index of byIndex.keys()) {
    if (discovery.has(index)) continue;
    components += 1;
    visit(index, null);
  }
  const keyNodes = new Set(articulations);
  for (const [a, b] of bridges) {
    keyNodes.add(a);
    keyNodes.add(b);
  }
  return {
    castles: valid,
    byIndex,
    adjacency,
    edges,
    components,
    bridges,
    articulations,
    keyNodes
  };
}

export function deriveWarAtlas(snapshot) {
  const graph = analyzeCastleGraph(snapshot?.castles);
  const flags = activeFlagCounts(graph.castles);
  const byFaction = new Map(
    WAR_FACTIONS.map((faction) => [
      faction.id,
      {
        ...faction,
        count: 0,
        players: new Set(),
        commanders: 0,
        strengthSum: 0,
        strengthCount: 0,
        frontline: 0,
        weak: 0
      }
    ])
  );
  const accounts = new Set();
  const flagGroups = new Map();
  let totalCommanders = 0;
  let weak = 0;
  let commanders100 = 0;
  let frontline = 0;
  let strengthSum = 0;
  let strengthCount = 0;
  const castles = graph.castles.map((castle) => {
    const index = Number(castle.index);
    const faction = warFaction(castle.faction);
    const score = numberOr(castle.relative_strength, 0);
    const commanderCount = Math.max(0, numberOr(castle.commanders, 0));
    const neighbours = graph.adjacency.get(index) || [];
    let rivals = 0;
    for (const neighbourIndex of neighbours) {
      const other = graph.byIndex.get(neighbourIndex);
      if (other && String(other.faction || '') !== String(castle.faction || '')) rivals += 1;
    }
    const isFrontline = rivals > 0;
    const account = String(castle.account || '');
    const labelsForCastle = new Set(flagKeysOf(castle).map((key) => flagLabel(key)));
    for (const label of labelsForCastle) {
      let group = flagGroups.get(label);
      if (!group) {
        group = { label, keys: new Set(), indices: new Set() };
        flagGroups.set(label, group);
      }
      for (const key of flagKeysOf(castle)) {
        if (flagLabel(key) === label) group.keys.add(key);
      }
      group.indices.add(index);
    }
    const computed = {
      ...castle,
      index,
      links: neighbours.length,
      rivals,
      isFrontline,
      factionColor: faction.color
    };
    const group = byFaction.get(faction.id);
    if (group) {
      group.count += 1;
      if (account) group.players.add(account);
      group.commanders += commanderCount;
      group.strengthSum += score;
      group.strengthCount += 1;
      if (isFrontline) group.frontline += 1;
      if (score < 0.3) group.weak += 1;
    }
    if (account) accounts.add(account);
    totalCommanders += commanderCount;
    if (isFrontline) frontline += 1;
    if (score < 0.3) weak += 1;
    if (commanderCount >= 100) commanders100 += 1;
    strengthSum += score;
    strengthCount += 1;
    return computed;
  });
  const missingIndices = [];
  const maxIndex = maxCastleIndex(graph.castles);
  for (let index = 0; index <= maxIndex; index += 1) {
    if (!graph.byIndex.has(index)) missingIndices.push(index);
  }
  const factions = [...byFaction.values()].map((faction) => ({
    ...faction,
    players: faction.players.size,
    averageStrength: faction.strengthCount ? faction.strengthSum / faction.strengthCount : null
  }));
  const groupedFlags = [...flagGroups.values()]
    .map((group) => ({
      id: `flag:${group.label}`,
      label: group.label,
      count: group.indices.size,
      keys: [...group.keys].filter(Boolean).sort()
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const bloodMoon = groupedFlags.find((group) => group.label === 'Blood Moon')?.count || 0;
  const underAttack = groupedFlags.find((group) => group.label === 'Under attack')?.count || 0;
  return {
    castles,
    byIndex: new Map(castles.map((castle) => [castle.index, castle])),
    graph,
    factions,
    counts: {
      castles: castles.length,
      links: graph.edges.length,
      missing: missingIndices.length,
      missingIndices,
      weak,
      commanders100,
      key: graph.keyNodes.size,
      frontline,
      players: accounts.size,
      commanders: totalCommanders,
      averageStrength: strengthCount ? strengthSum / strengthCount : null,
      bridges: graph.bridges.length,
      articulations: graph.articulations.size,
      components: graph.components
    },
    flags,
    flagGroups: groupedFlags,
    flagCounts: {
      bloodMoon,
      underAttack
    }
  };
}

export function ownerRanking(snapshot, ownerCaptures = {}) {
  const owners = new Map();
  for (const castle of snapshot?.castles || []) {
    const index = Number(castle && castle.index);
    if (!Number.isFinite(index)) continue;
    const account = String(castle.account || '').trim();
    if (!account) continue;
    let row = owners.get(account);
    if (!row) {
      row = {
        account,
        holdings: 0,
        commanders: 0,
        strengthSum: 0,
        strengthCount: 0,
        factionCounts: new Map(),
        oldestCaptured: null,
        capturesSeen: Math.max(0, numberOr(ownerCaptures[account], 0))
      };
      owners.set(account, row);
    }
    row.holdings += 1;
    row.commanders += Math.max(0, numberOr(castle.commanders, 0));
    const score = numberOr(castle.relative_strength, 0);
    row.strengthSum += score;
    row.strengthCount += 1;
    const faction = String(castle.faction || '');
    row.factionCounts.set(faction, (row.factionCounts.get(faction) || 0) + 1);
    const captured = parseTimeSeconds(castle.captured);
    if (captured !== null && (row.oldestCaptured === null || captured < row.oldestCaptured)) {
      row.oldestCaptured = captured;
    }
  }
  return [...owners.values()]
    .map((row) => {
      let dominant = '';
      let dominantCount = -1;
      for (const [faction, count] of row.factionCounts) {
        if (count > dominantCount) {
          dominant = faction;
          dominantCount = count;
        }
      }
      return {
        account: row.account,
        holdings: row.holdings,
        commanders: row.commanders,
        averageStrength: row.strengthCount ? row.strengthSum / row.strengthCount : null,
        oldestCaptured: row.oldestCaptured,
        capturesSeen: row.capturesSeen,
        faction: dominant,
        factionColor: warFaction(dominant).color
      };
    })
    .sort(
      (a, b) =>
        b.holdings - a.holdings ||
        b.commanders - a.commanders ||
        (b.averageStrength || 0) - (a.averageStrength || 0) ||
        a.account.localeCompare(b.account)
    );
}

export function castleRows(snapshot, derived, strengthChanges = {}) {
  return (derived?.castles || [])
    .map((castle) => ({
      ...castle,
      change: Number.isFinite(Number(strengthChanges[castle.index]))
        ? Number(strengthChanges[castle.index])
        : null,
      key: Boolean(derived.graph.keyNodes.has(castle.index))
    }))
    .sort((a, b) => {
      const capturedA = parseTimeSeconds(a.captured) || 0;
      const capturedB = parseTimeSeconds(b.captured) || 0;
      return capturedB - capturedA || a.index - b.index;
    });
}

export function searchMatchesCastle(castle, query) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return true;
  const index = String(castle.index);
  const haystack = [
    index,
    `#${index}`,
    castle.account,
    castle.faction,
    `${castle.block_x},${castle.block_y}`,
    `${castle.block_x}, ${castle.block_y}`
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return needle.split(/\s+/).every((part) => haystack.includes(part));
}

export function mapPoint(castle) {
  const width = MAP_VIEWBOX.width;
  const height = MAP_VIEWBOX.height;
  const padding = 42;
  const xSpan = MAP_WORLD.xMax - MAP_WORLD.xMin;
  const ySpan = MAP_WORLD.yMax - MAP_WORLD.yMin;
  const scale = Math.min((width - padding * 2) / xSpan, (height - padding * 2) / ySpan);
  const offsetX = padding + (width - padding * 2 - xSpan * scale) / 2;
  const offsetY = padding + (height - padding * 2 - ySpan * scale) / 2;
  const x = numberOr(castle.block_x, 0);
  const y = numberOr(castle.block_y, 0);
  return {
    x: offsetX + (x - MAP_WORLD.xMin) * scale,
    y: offsetY + (y - MAP_WORLD.yMin) * scale
  };
}

function hexToRgb(hex) {
  const value = String(hex || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(value)) return { r: 143, g: 152, b: 166 };
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16)
  };
}

export function mixColor(from, to, amount) {
  const t = clamp(Number(amount) || 0, 0, 1);
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const blend = (left, right) => Math.round(left + (right - left) * t);
  return `rgb(${blend(a.r, b.r)} ${blend(a.g, b.g)} ${blend(a.b, b.b)})`;
}

export function strengthColor(value) {
  const score = clamp(Number(value) || 0, 0, 1);
  if (score < 0.5) return mixColor('#c85d5d', '#d9b15d', score * 2);
  return mixColor('#d9b15d', '#6db58b', (score - 0.5) * 2);
}

export function contestedColor(ratio) {
  return mixColor('#4c89a7', '#dd6b56', clamp(Number(ratio) || 0, 0, 1));
}

export function captureAgeColor(ageSeconds) {
  const age = Math.max(0, Number(ageSeconds) || 0);
  return mixColor('#efd17a', '#5c6675', clamp(age / (7 * 86400), 0, 1));
}
