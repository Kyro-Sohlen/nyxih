// Farming Plans setup normalization. Older plans stored one tablet type plus a
// count; the current editor stores one entry per placed Precursor Tablet so
// each can have its own type and separate mandatory/optional modifiers.

export const MAX_TABLETS = 4;
export const ANNOTATION_COLORS = ['gold', 'red', 'blue', 'green'];
export const ANNOTATION_DEFAULT_SIZE = 16;
export const ANNOTATION_MIN_SIZE = 12;
export const ANNOTATION_MAX_SIZE = 40;
export const WAYSTONE_ENDGAME_FILTERS = [
  { key: 'map_packsize', label: 'Waystone Packsize' },
  { key: 'map_magic_monsters', label: 'Monster Effectiveness' },
  { key: 'map_iir', label: 'Waystone IIR' },
  { key: 'map_rare_monsters', label: 'Monster Rarity' },
  { key: 'map_revives', label: 'Waystone Revives' },
  { key: 'map_bonus', label: 'Waystone Drop Chance' }
];

export function emptyTablet() {
  return { type: '', must: [], optional: [] };
}

function listOfStrings(value) {
  return Array.isArray(value)
    ? value.filter((entry) => typeof entry === 'string' && entry.trim()).map((entry) => entry.trim()).slice(0, 100)
    : [];
}

function boundOf(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : null;
}

export function normalizeWaystoneFilters(value) {
  const seen = new Set();
  const filters = [];
  for (const raw of Array.isArray(value) ? value : []) {
    const def = WAYSTONE_ENDGAME_FILTERS.find((entry) => entry.key === raw?.key);
    if (!def || seen.has(def.key)) continue;
    seen.add(def.key);
    filters.push({ key: def.key, min: boundOf(raw.min), max: boundOf(raw.max) });
  }
  return filters;
}

export function waystoneFilterIsActive(filter) {
  return Boolean(filter && (Number.isFinite(filter.min) || Number.isFinite(filter.max)));
}

function cleanTablet(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    type: typeof source.type === 'string' ? source.type.trim().slice(0, 80) : '',
    must: listOfStrings(source.must),
    optional: listOfStrings(source.optional)
  };
}

export function normalizeTablets(setup) {
  const source = setup && typeof setup === 'object' ? setup : {};
  if (Array.isArray(source.tablets)) {
    const tablets = source.tablets.slice(0, MAX_TABLETS).map(cleanTablet);
    return tablets.length ? tablets : [emptyTablet()];
  }
  const hasLegacy = Boolean(source.tabletType || source.tabletCount || source.tabletMust?.length || source.tabletOptional?.length);
  if (hasLegacy) {
    const count = Math.max(1, Math.min(MAX_TABLETS, Math.trunc(Number(source.tabletCount)) || 1));
    const row = cleanTablet({ type: source.tabletType, must: source.tabletMust, optional: source.tabletOptional });
    return Array.from({ length: count }, () => cleanTablet(JSON.parse(JSON.stringify(row))));
  }
  return [emptyTablet()];
}

export function normalizeSetup(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const { tabletType: _type, tabletCount: _count, tabletMust: _must, tabletOptional: _optional, ...rest } = source;
  return {
    ...rest,
    guide: typeof source.guide === 'string' ? source.guide.replace(/\u0000/g, '').slice(0, 20000) : '',
    annotations: normalizeAnnotations(source.annotations),
    waystoneAvoid: listOfStrings(source.waystoneAvoid),
    waystoneFilters: normalizeWaystoneFilters(source.waystoneFilters),
    tablets: normalizeTablets(source)
  };
}

/** Free-text notes attached to points in the tree's world-coordinate space. */
export function normalizeAnnotations(value) {
  const seen = new Set();
  const annotations = [];
  for (const raw of Array.isArray(value) ? value : []) {
    if (annotations.length >= 100) break;
    const text = String(raw?.text || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!text) continue;
    const x = Number(raw?.x), y = Number(raw?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    let id = String(raw?.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    if (!id || seen.has(id)) {
      let suffix = annotations.length + 1;
      do { id = `annotation-${suffix++}`; } while (seen.has(id));
    }
    seen.add(id);
    const requestedSize = Math.round(Number(raw?.size));
    const size = Number.isFinite(requestedSize)
      ? Math.max(ANNOTATION_MIN_SIZE, Math.min(ANNOTATION_MAX_SIZE, requestedSize))
      : ANNOTATION_DEFAULT_SIZE;
    annotations.push({
      id,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      text,
      color: ANNOTATION_COLORS.includes(raw?.color) ? raw.color : 'gold',
      size
    });
  }
  return annotations;
}

export function tabletIsConfigured(tablet) {
  return Boolean(tablet && (tablet.type || tablet.must?.length || tablet.optional?.length));
}
