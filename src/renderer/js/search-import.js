/*
 * Translate a raw GGG trade query body (sent by Price Check's "Open in Trade")
 * back into Trade Search's editable filter/stat state so the imported search is
 * visible in the UI, not just executed invisibly behind an empty sidebar.
 */
(function attachSearchImport(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NyxihSearchImport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function buildSearchImport() {
  function finiteNumber(value) {
    if (value === '' || value === null || value === undefined || typeof value === 'boolean') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function statInfoMap(meta) {
    const map = new Map();
    for (const group of Array.isArray(meta?.stats) ? meta.stats : []) {
      for (const entry of Array.isArray(group?.entries) ? group.entries : []) {
        if (!entry || typeof entry.id !== 'string') continue;
        const prefix = String(entry.id).split('.')[0];
        map.set(entry.id, {
          text: entry.text || entry.id,
          type: prefix && prefix !== group.id ? prefix : group.id,
          group: group.label || group.id
        });
      }
    }
    return map;
  }

  function fallbackStatText(id) {
    const raw = String(id || '').split('.').slice(1).join('.') || String(id || 'Stat');
    if (/^stat_\d+$/i.test(raw)) return 'Stat';
    return raw.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
  }

  function normalizeFilters(query) {
    const filters = {};
    const openGroups = new Set();
    const rawFilters = query?.filters && typeof query.filters === 'object' ? query.filters : {};
    for (const [groupId, group] of Object.entries(rawFilters)) {
      const fields = group && typeof group === 'object' ? group.filters : null;
      if (!fields || typeof fields !== 'object') continue;
      for (const [fieldId, raw] of Object.entries(fields)) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
        const entry = {};
        if (raw.option !== undefined && raw.option !== null && raw.option !== '') {
          entry.option = String(raw.option);
        }
        const min = finiteNumber(raw.min);
        const max = finiteNumber(raw.max);
        if (min !== null) entry.min = min;
        if (max !== null) entry.max = max;
        if (typeof raw.input === 'string' && raw.input.trim()) entry.input = raw.input.trim();
        if (Object.keys(entry).length) {
          filters[`${groupId}|${fieldId}`] = entry;
          openGroups.add(groupId);
        }
      }
    }
    return { filters, openGroups: [...openGroups] };
  }

  const STAT_GROUP_TYPES = new Set(['and', 'not', 'if', 'count', 'weight', 'crucible', 'mercenary']);

  /**
   * Rebuild GGG stat groups from a raw query body. The trade site groups
   * (AND / NOT / IF / COUNT / WEIGHTED SUM) are preserved so the Trade Search
   * editor can show them, instead of flattening everything into one AND group.
   * Unknown group types fall back to AND so imported queries still run.
   */
  function normalizeStatGroups(query, meta, statLabels) {
    const info = statInfoMap(meta);
    const labels = statLabels && typeof statLabels === 'object' ? statLabels : {};
    const groups = [];
    const flat = [];
    const seen = new Set();
    const rawGroups = Array.isArray(query?.stats) ? query.stats : [];
    for (const group of rawGroups) {
      const rawType = String(group?.type || 'and').toLowerCase();
      const type = STAT_GROUP_TYPES.has(rawType) ? rawType : 'and';
      const rawValue = group?.value && typeof group.value === 'object' ? group.value : {};
      const groupMin = finiteNumber(rawValue.min);
      const groupMax = finiteNumber(rawValue.max);
      const filters = [];
      const groupSeen = new Set();
      for (const filter of Array.isArray(group?.filters) ? group.filters : []) {
        if (!filter || typeof filter.id !== 'string' || filter.disabled) continue;
        const id = filter.id;
        const value = filter.value && typeof filter.value === 'object' ? filter.value : {};
        const metaInfo = info.get(id) || null;
        const statType = metaInfo?.type || String(id).split('.')[0] || 'stat';
        const label = typeof labels[id] === 'string' && labels[id].trim()
          ? labels[id].trim()
          : metaInfo?.text || fallbackStatText(id);
        const option = finiteNumber(value.option);
        let stat;
        if (option !== null) {
          const optionId = `${id}|${option}`;
          if (groupSeen.has(optionId)) continue;
          groupSeen.add(optionId);
          stat = { id: optionId, text: label, type: statType, group: metaInfo?.group || '', min: '', max: '' };
        } else {
          if (groupSeen.has(id)) continue;
          groupSeen.add(id);
          const min = finiteNumber(value.min);
          const max = finiteNumber(value.max);
          stat = {
            id,
            text: label,
            type: statType,
            group: metaInfo?.group || '',
            min: min === null ? '' : min,
            max: max === null ? '' : max
          };
        }
        const weight = finiteNumber(value.weight);
        if (weight !== null) stat.weight = weight;
        filters.push(stat);
        // Legacy flat list for old callers/tests; preserve first occurrence only.
        if (!seen.has(stat.id)) {
          seen.add(stat.id);
          const legacy = { id: stat.id, text: stat.text, type: stat.type, group: stat.group, min: stat.min, max: stat.max };
          flat.push(legacy);
        }
      }
      if (filters.length) {
        const out = { type, filters };
        if (groupMin !== null) out.min = groupMin;
        if (groupMax !== null) out.max = groupMax;
        groups.push(out);
      }
    }
    if (!groups.length) groups.push({ type: 'and', filters: [] });
    return { groups, flat };
  }

  /**
   * @param {object} queryBody raw GGG /trade/search body
   * @param {{meta?: object|null, statLabels?: Record<string,string>, label?: string}} options
   */
  function buildImportedState(queryBody, options = {}) {
    const query = queryBody?.query && typeof queryBody.query === 'object' ? queryBody.query : {};
    const { filters, openGroups } = normalizeFilters(query);
    const { groups: statGroups, flat: stats } = normalizeStatGroups(
      query,
      options.meta || null,
      options.statLabels || {}
    );
    const name = typeof query.name === 'string' ? query.name.trim() : '';
    const type = typeof query.type === 'string' ? query.type.trim() : '';
    const status = typeof query.status?.option === 'string' ? query.status.option : '';
    return {
      filters,
      openGroups,
      stats,
      statGroups,
      queryName: name || type || '',
      itemKind: name ? 'unique' : type ? 'base' : null,
      status,
      statCount: stats.length
    };
  }

  return { buildImportedState };
});
