/**
 * Relax every enabled numeric stat threshold by 10% (at least one step) toward
 * the less restrictive side. EE2 lower-is-better rows expose only a maximum;
 * those are raised instead of skipped.
 *
 * Returns copies of the override maps and whether anything changed.
 */
export function relaxFilterValues(filters, enabled, mins = {}, maxs = {}) {
  const nextMins = { ...mins };
  const nextMaxs = { ...maxs };
  let changed = false;
  for (const filter of filters || []) {
    const fid = filter.key || filter.id;
    if (!enabled.has(fid) || filter.presence || filter.exact) continue;
    const step = Number(filter.step) > 0 ? Number(filter.step) : 1;
    if (Number.isFinite(Number(filter.min)) && Number(filter.min) !== 0) {
      const base = Number.isFinite(Number(nextMins[fid]))
        ? Number(nextMins[fid])
        : Number(filter.min);
      if (!Number.isFinite(base) || base === 0) continue;
      // Relaxing a minimum lowers it (toward the worse end): positive values
      // shrink toward zero, negative values move farther from zero. Floor on
      // the filter's step so a discrete stat actually crosses the next tier;
      // rounding 3 → 2.7 would not add any listings.
      const lowered = base - Math.max(Math.abs(base) * 0.1, step);
      nextMins[fid] = Math.round(Math.floor(lowered / step + 1e-9) * step * 1e6) / 1e6;
      changed = true;
    } else if (Number.isFinite(filter.max) && filter.max !== 0) {
      // EE2's lower-is-better rows are max-only. Relax those by raising the
      // maximum, using the same 10% / one-step floor and ceiling on the step.
      const base = Number.isFinite(nextMaxs[fid]) ? nextMaxs[fid] : filter.max;
      if (!Number.isFinite(base) || base === 0) continue;
      const raised = base + Math.max(Math.abs(base) * 0.1, step);
      nextMaxs[fid] = Math.round(Math.ceil(raised / step - 1e-9) * step * 1e6) / 1e6;
      changed = true;
    }
  }
  return { mins: nextMins, maxs: nextMaxs, changed };
}
