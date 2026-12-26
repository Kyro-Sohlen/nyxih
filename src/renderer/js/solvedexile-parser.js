/**
 * SolvedExile's share code (`SEJ1:`) is a gzip-compressed JSON build model,
 * not PoB XML. This adapter turns the read-only parts into the same view model
 * used for Path of Building imports. SolvedExile's own calculations are never
 * run here; cached stats come only from the share row's summary.
 */

const DROP_META_LINE =
  /^(?:Unique ID|UniqueID|Base ID|Rune ID|LevelReq|Prefix|Suffix|Sockets|RuneSlot|RuneSlots|Item Level|Rare Name Word IDs)\s*:/i;

function stripLeadingSolvedTags(line) {
  let index = 0;
  while (line[index] === '{') {
    let depth = 0;
    let quoted = false;
    let end = -1;
    for (let cursor = index; cursor < line.length; cursor += 1) {
      const character = line[cursor];
      if (character === '"' && line[cursor - 1] !== '\\') quoted = !quoted;
      if (quoted) continue;
      if (character === '{') depth += 1;
      else if (character === '}') {
        depth -= 1;
        if (depth === 0) {
          end = cursor + 1;
          break;
        }
      }
    }
    if (end < 0) break;
    index = end;
  }
  return line.slice(index).trim();
}

/**
 * SolvedExile's raw item blocks use PoB-like item text with extra metadata
 * lines and `{tags}{mod}` prefixes. Strip only that SolvedExile bookkeeping so
 * the existing price/trade parser receives clean clipboard-like text.
 */
export function cleanSolvedItemText(raw) {
  const lines = String(raw || '').replace(/\r/g, '').split('\n');
  const result = [];
  for (const original of lines) {
    const line = original.trim();
    if (!line) {
      if (result.length && result[result.length - 1] !== '') result.push('');
      continue;
    }
    if (DROP_META_LINE.test(line)) continue;
    const cleaned = stripLeadingSolvedTags(line);
    if (cleaned) result.push(cleaned);
  }
  while (result.length && result[result.length - 1] === '') result.pop();
  return result.join('\n');
}

function numberOr(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function mapSummaryStats(summary) {
  if (!summary || typeof summary !== 'object') return {};
  const pairs = [
    ['life', 'Life'],
    ['es', 'EnergyShield'],
    ['ward', 'Ward'],
    ['mana', 'Mana'],
    ['spirit', 'Spirit'],
    ['str', 'Strength'],
    ['dex', 'Dexterity'],
    ['int', 'Intelligence'],
    ['dps', 'TotalDPS'],
    ['resFire', 'FireResist'],
    ['resCold', 'ColdResist'],
    ['resLightning', 'LightningResist'],
    ['resChaos', 'ChaosResist'],
    ['ehp', 'EffectiveHP'],
    ['armour', 'Armour'],
    ['evasion', 'Evasion'],
    ['physDr', 'PhysicalDamageReduction'],
    ['block', 'BlockChance'],
    ['spellBlock', 'SpellBlockChance'],
    ['spellSuppression', 'SpellSuppressionChance'],
    ['deflectChance', 'DeflectChance'],
    ['evadeChance', 'EvadeChance'],
    ['lifeRegen', 'LifeRegen'],
    ['esRegen', 'EnergyShieldRegen'],
    ['manaRegen', 'ManaRegen'],
    ['maxHitPhys', 'MaxHitPhysical'],
    ['maxHitFire', 'MaxHitFire'],
    ['maxHitCold', 'MaxHitCold'],
    ['maxHitLightning', 'MaxHitLightning'],
    ['maxHitChaos', 'MaxHitChaos'],
    ['crit', 'CriticalStrikeChance'],
    ['critMulti', 'CriticalStrikeMultiplier'],
    ['hitChance', 'HitChance'],
    ['speed', 'AttackSpeed'],
    ['moveSpeed', 'MoveSpeed'],
    ['powerCharges', 'PowerCharges'],
    ['powerChargesMax', 'PowerChargesMax'],
    ['frenzyCharges', 'FrenzyCharges'],
    ['frenzyChargesMax', 'FrenzyChargesMax'],
    ['enduranceCharges', 'EnduranceCharges'],
    ['enduranceChargesMax', 'EnduranceChargesMax']
  ];
  const stats = {};
  for (const [source, target] of pairs) {
    if (typeof summary[source] === 'number' && Number.isFinite(summary[source])) {
      stats[target] = summary[source];
    }
  }
  return stats;
}

export function parseSolvedExileBuild(data, meta = null) {
  if (
    !data ||
    typeof data !== 'object' ||
    data.v !== 1 ||
    (data.game !== 1 && data.game !== 2) ||
    !data.build ||
    !data.items ||
    !data.skills ||
    !data.trees
  ) {
    throw new Error('This SolvedExile build version is not supported yet.');
  }
  const summary = meta?.summary && typeof meta.summary === 'object' ? meta.summary : {};
  const game = data.game === 1 ? 'poe1' : 'poe2';
  const items = Array.isArray(data.items.list) ? data.items.list : [];
  const rawById = new Map();
  for (const item of items) {
    if (item && item.id !== undefined && typeof item.raw === 'string') {
      rawById.set(String(item.id), cleanSolvedItemText(item.raw));
    }
  }
  const itemSets = (Array.isArray(data.items.sets) ? data.items.sets : []).map((set, index) => ({
    id: String(set.id ?? index + 1),
    title: String(set.title || `Item set ${index + 1}`),
    weaponSet: set.weaponSet == null ? '' : String(set.weaponSet),
    slots: (Array.isArray(set.slots) ? set.slots : [])
      .filter(
        (slot) =>
          slot &&
          slot.name &&
          slot.itemId &&
          rawById.has(String(slot.itemId)) &&
          String(slot.itemId) !== '0'
      )
      .map((slot) => ({
        name: String(slot.name),
        itemId: String(slot.itemId),
        raw: rawById.get(String(slot.itemId))
      }))
  }));

  const skillSets = (Array.isArray(data.skills.sets) ? data.skills.sets : []).map((set, index) => {
    const groups = [];
    for (const group of Array.isArray(set.groups) ? set.groups : []) {
      const gems = [];
      for (const gem of Array.isArray(group.gems) ? group.gems : []) {
        const name = String(gem?.nameSpec || gem?.name || '').trim();
        if (!name) continue;
        const gemId = String(gem.gemId || '');
        const variantId = String(gem.variantId || '');
        gems.push({
          name,
          gemId,
          skillId: String(gem.skillId || ''),
          level: Math.max(1, numberOr(gem.level, 1)),
          quality: Math.max(0, numberOr(gem.quality, 0)),
          count: Math.max(1, numberOr(gem.count, 1)),
          corrupted: gem.corrupted === true,
          enabled: gem.enabled !== false,
          support: /support/i.test(gemId) || /support/i.test(variantId) || /\bsupport\b/i.test(name)
        });
      }
      if (!gems.length) continue;
      groups.push({
        enabled: group.enabled !== false,
        label: String(group.label || ''),
        mainActiveSkill: numberOr(group.mainActiveSkill, 0),
        gems
      });
    }
    return {
      id: String(set.id ?? index + 1),
      title: String(set.title || `Skill set ${index + 1}`),
      groups
    };
  });

  const treeSpecs = (Array.isArray(data.trees.specs) ? data.trees.specs : []).map((spec, index) => {
    const nodeIds = (Array.isArray(spec.nodes) ? spec.nodes : [])
      .map((node) => Number(node))
      .filter((node) => Number.isFinite(node));
    const weaponSetNodeIds = {};
    for (const [key, ids] of Object.entries(spec.weaponSets || {})) {
      const set = Number(key);
      if (!Number.isInteger(set) || set < 1 || set > 3 || !Array.isArray(ids)) continue;
      const setIds = ids
        .map((node) => Number(node))
        .filter((node) => Number.isFinite(node));
      if (setIds.length) weaponSetNodeIds[String(set)] = [...new Set(setIds)];
    }
    const masteries = spec.masteries;
    const masteryCount =
      masteries && typeof masteries === 'object'
        ? Array.isArray(masteries)
          ? masteries.length
          : Object.keys(masteries).length
        : 0;
    const jewels = (Array.isArray(spec.sockets) ? spec.sockets : [])
      .filter(
        (socket) =>
          socket &&
          socket.itemId &&
          String(socket.itemId) !== '0' &&
          rawById.has(String(socket.itemId))
      )
      .map((socket) => ({
        nodeId: String(socket.nodeId ?? ''),
        itemId: String(socket.itemId),
        raw: rawById.get(String(socket.itemId))
      }));
    return {
      id: String(index + 1),
      title: String(spec.title || `Tree ${index + 1}`),
      treeVersion: String(spec.treeVersion || ''),
      classId: String(spec.classInternalId ?? spec.classId ?? ''),
      ascClassId: String(spec.ascendClassId ?? ''),
      nodeCount: nodeIds.length,
      nodeIds,
      weaponSetNodeIds,
      masteryCount,
      jewels,
      url: ''
    };
  });

  return {
    game,
    build: {
      level: Math.max(1, numberOr(data.build.level, numberOr(summary.level, 1))),
      className: String(data.build.className || summary.className || ''),
      ascendClassName: String(data.build.ascendName || summary.ascendancy || ''),
      mainSocketGroup: numberOr(data.build.mainSocketGroup, 0),
      targetVersion: String(data.build.extra?.attrs?.targetVersion || data.patch || ''),
      stats: mapSummaryStats(meta?.summary || null)
    },
    notes: typeof data.notes === 'string' ? data.notes.trim() : '',
    itemSets,
    skillSets,
    treeSpecs,
    activeItemSetId:
      data.items.activeSet == null ? itemSets[0]?.id || '' : String(data.items.activeSet),
    activeSkillSetId:
      data.skills.activeSet == null ? skillSets[0]?.id || '' : String(data.skills.activeSet),
    activeTreeSpecId:
      data.trees.active == null ? treeSpecs[0]?.id || '' : String(data.trees.active),
    stats: mapSummaryStats(meta?.summary || null)
  };
}
