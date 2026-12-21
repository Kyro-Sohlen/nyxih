/**
 * PoE2 weapon-set helpers shared by the Builds paper-doll.
 *
 * Every build has weapon sets I and II. A PoE2 Duelist with the Master at Arms
 * ascendancy (Manifold Master) unlocks a third set, represented by PoB's
 * "Weapon 1 Set 3" / "Weapon 2 Set 3" slots. Other ascendancies must never see
 * the III tab even if a converted/imported file happens to carry those slots.
 */

export const WEAPON_SET_LABELS = ['I', 'II', 'III'];

function normalizedAscendancy(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function supportsThirdWeaponSet(data) {
  return (
    data?.game === 'poe2' &&
    normalizedAscendancy(data?.build?.ascendClassName) === 'master at arms'
  );
}

export function weaponSetCount(data) {
  return supportsThirdWeaponSet(data) ? 3 : 2;
}

/** The export's currently selected set, clamped to the sets the build may show. */
export function initialWeaponSet(data, itemSet) {
  const max = weaponSetCount(data);
  const raw = Number.parseInt(itemSet?.weaponSet, 10);
  if (Number.isInteger(raw) && raw >= 1 && raw <= max) return raw;
  if (
    data?.game === 'poe1' &&
    String(itemSet?.useSecondWeaponSet || '').trim().toLowerCase() === 'true'
  ) {
    return Math.min(2, max);
  }
  return 1;
}

export function clampWeaponSet(data, value) {
  const next = Number(value);
  return Number.isInteger(next) && next >= 1 && next <= weaponSetCount(data) ? next : 1;
}

/** Map PoB's weapon-slot names to a displayed side and set number. */
export function weaponSlotInfo(name) {
  const key = String(name || '').trim().toLowerCase();
  if (key === 'weapon 1') return { area: 'w1', set: 1 };
  if (key === 'weapon 2') return { area: 'w2', set: 1 };
  if (key === 'weapon 1 swap') return { area: 'w1', set: 2 };
  if (key === 'weapon 2 swap') return { area: 'w2', set: 2 };
  if (key === 'weapon 1 set 3') return { area: 'w1', set: 3 };
  if (key === 'weapon 2 set 3') return { area: 'w2', set: 3 };
  return null;
}
