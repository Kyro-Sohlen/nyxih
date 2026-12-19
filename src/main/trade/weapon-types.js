/*
 * Weapon families come from the active game's own base data. The class
 * fallbacks are deliberately separate: PoE 2 "Staves" are caster weapons while
 * "Quarterstaves" are attack weapons, whereas PoE 1 puts both caster staves and
 * attack staves in the "Staff" class (base tags `warstaff` / `attack_staff`
 * identify the attack ones).
 */

const WEAPON_TYPE_CLASSES = {
  poe1: {
    attackWeapon: new Set([
      'bow',
      'bows',
      'claw',
      'claws',
      'dagger',
      'daggers',
      'one handed axe',
      'one handed axes',
      'one handed mace',
      'one handed maces',
      'one handed sword',
      'one handed swords',
      'one hand sword',
      'one hand swords',
      'two handed axe',
      'two handed axes',
      'two handed mace',
      'two handed maces',
      'two handed sword',
      'two handed swords',
      'two hand sword',
      'two hand swords',
      'warstaves',
      'warstaff'
    ]),
    casterWeapon: new Set(['wand', 'wands', 'sceptre', 'sceptres', 'staff', 'staves']),
    quiver: new Set(['quiver', 'quivers']),
    casterOffhand: new Set()
  },
  poe2: {
    attackWeapon: new Set([
      'bows',
      'claws',
      'crossbows',
      'daggers',
      'flails',
      'one hand axe',
      'one hand axes',
      'one hand mace',
      'one hand maces',
      'one hand sword',
      'one hand swords',
      'quarterstaves',
      'quarterstaff',
      'spears',
      'traps',
      'talismans',
      'talisman',
      'two hand axe',
      'two hand axes',
      'two hand mace',
      'two hand maces',
      'two hand sword',
      'two hand swords'
    ]),
    casterWeapon: new Set(['wands', 'sceptres', 'staves']),
    quiver: new Set(['quivers', 'quiver']),
    casterOffhand: new Set(['foci', 'focus'])
  }
};

function weaponKind(item, game) {
  if (!item) return null;
  const activeGame = game || item.game;
  const tags = item.baseTags || {};

  // Base tags are authoritative and are read from the active game's database.
  if (tags.quiver) return 'quiver';
  // PoE 1 shields also carry a `focus` tag; only PoE 2 Foci are caster
  // offhands in the weapon-family sense.
  if (activeGame === 'poe2' && (tags.focus || tags.foci)) return 'casterOffhand';
  const casterWeapon =
    Boolean(tags.wand) ||
    Boolean(tags.sceptre) ||
    (Boolean(tags.staff) && !tags.warstaff && !tags.attack_staff);
  if (casterWeapon) return 'casterWeapon';
  if (tags.weapon) return 'attackWeapon';

  // Fallback for items whose base lookup did not provide tags.
  const classes = WEAPON_TYPE_CLASSES[activeGame];
  if (!classes) return null;
  const itemClass = String(item.itemClass || '').toLowerCase();
  if (classes.casterOffhand.has(itemClass)) return 'casterOffhand';
  if (classes.quiver.has(itemClass)) return 'quiver';
  if (classes.casterWeapon.has(itemClass)) return 'casterWeapon';
  if (classes.attackWeapon.has(itemClass)) return 'attackWeapon';
  return null;
}

module.exports = {
  WEAPON_TYPE_CLASSES,
  weaponKind
};
