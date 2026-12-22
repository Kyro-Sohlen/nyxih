/**
 * Official Path of Exile passive-tree orbit angles, as used by the GGG skill
 * tree export / Path of Building (PassiveTree:CalcOrbitAngles). Most orbits
 * are evenly spaced; 16-node and 40-node orbits are not, and using uniform
 * angles for them visibly changes the tree layout.
 */
export function orbitAngleDegrees(count) {
  const total = Math.max(1, Number(count) || 1);
  if (total === 16) {
    return [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
  }
  if (total === 40) {
    return [
      0, 10, 20, 30, 40, 45, 50, 60, 70, 80, 90, 100, 110, 120, 130, 135, 140, 150, 160, 170,
      180, 190, 200, 210, 220, 225, 230, 240, 250, 260, 270, 280, 290, 300, 310, 315, 320, 330,
      340, 350
    ];
  }
  return Array.from({ length: total }, (_, index) => (360 * index) / total);
}

export function orbitAngleRadians(count, position) {
  const angles = orbitAngleDegrees(count);
  const index = Math.max(0, Math.min(angles.length - 1, Number(position) || 0));
  return (angles[index] * Math.PI) / 180;
}
