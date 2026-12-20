# Weapon families and default price-check filters

This is the 1.0.24 default-filter policy. It applies to both game profiles with
the same rules, but each game uses its own weapon type collection and its own
base tags from the active game database.

## Families

### Path of Exile 2

- **Caster weapons:** Sceptres, Wands, Staves.
- **Caster off-hand:** Foci.
- **Non-caster weapons:** Bows, Claws, Crossbows, Daggers, Flails, Maces
  (one/two hand), Axes (one/two hand), Swords (one/two hand), Quarterstaves,
  Spears, Traps, Talismans.
- **Non-caster off-hand:** Quivers.
- Talismans are non-caster weapons. Claws are still present in the bundled PoE 2
  base data and follow the non-caster rule.
- Quarterstaves are non-caster; Staves are caster.

### Path of Exile 1

- **Caster weapons:** Wands, Sceptres, and caster Staff bases.
- **Non-caster weapons:** Bows, Claws, Daggers, one/two-handed Axes, Maces and
  Swords, Warstaves, and Staff bases tagged `warstaff` / `attack_staff`.
- **Non-caster off-hand:** Quivers.
- PoE 1 has no Foci. PoE 1 shields can carry a `focus` tag; they are not treated
  as caster off-hands for this policy.

The family is read from the base tags of the game being priced (for example
`weapon`, `wand`, `sceptre`, `staff`, `warstaff`, `quiver`, `focus`). The
per-game class lists are only a fallback when a base lookup gives no tags.

## Default rows

### Non-caster weapons

- Enabled property rows: Total DPS, Physical DPS, Elemental DPS, Attack Speed,
  Critical Hit Chance.
- Enabled mod rows: every `+ to Level of ...` (skills/gems), and every
  `additional Projectile` / `additional Arrow`.
- Every other affix is unchecked.

### Quivers

Quivers do not have weapon DPS property rows. Their default mod rows are the
attack equivalents: added damage, attack speed, critical chance/damage,
increased attack damage, plus the same levels and additional-projectile rules.
Life, resistances, accuracy and other affixes remain unchecked.

### Caster weapons and Foci

- No physical/attack DPS, attack speed or attack critical property rows.
- Enabled mod rows: increased Spell Damage, added Damage to Spells, Cast Speed,
  spell Critical Hit Chance/Damage, `+ to Level of ...`, and additional
  Projectile/Arrow.
- Everything else, including Mana, Spirit, minion damage and defences, is left
  for the player.

Cast speed and spell critical chance/damage are included because they are the
main price movers alongside spell damage and gem levels.

## Scope

- Rare, magic and grown/crafted non-unique weapon-type items use these defaults.
  Normal weapons with no affixes simply end up with no mod rows selected.
- Unique items keep their existing default of ticking every resolved unique
  modifier, so their roll-sensitive pricing stays intact. Their basic weapon
  property rows still follow the family rule.
- Other item classes (armour, jewellery, shields and so on) keep their existing
  default selection.

The rules are implemented in `src/main/trade/client.js` and the per-game family
collections are in `src/main/trade/weapon-types.js`.

Armour-type defaults and the source-agnostic life rule are in
[armour-defaults.md](armour-defaults.md).
