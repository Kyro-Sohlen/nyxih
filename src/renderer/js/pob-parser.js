/**
 * Path of Building XML → the small, read-only view model used by the Builds
 * window. Parsing uses the browser/XML DOM (DOMParser); the main process only
 * decodes the share code. It deliberately does not run PoB's calculation
 * engine: cached PlayerStat values are shown only for the exported active
 * item/tree/skill combination.
 */

function children(node, tagName) {
  const list = node?.childNodes;
  if (!list) return [];
  const result = [];
  for (let index = 0; index < list.length; index += 1) {
    const child = list[index];
    if (child?.nodeType === 1 && (!tagName || child.tagName === tagName)) result.push(child);
  }
  return result;
}

function first(node, tagName) {
  return children(node, tagName)[0] || null;
}

function attr(node, name, fallback = '') {
  const value = node?.getAttribute ? node.getAttribute(name) : null;
  return value === null || value === undefined || value === '' ? fallback : String(value);
}

function text(node) {
  return String(node?.textContent || '');
}

function numberAttr(node, name, fallback = 0) {
  const value = Number(attr(node, name, ''));
  return Number.isFinite(value) ? value : fallback;
}

function booleanAttr(node, name, fallback = true) {
  const value = attr(node, name, '');
  if (!value) return fallback;
  return value === 'true' || value === '1';
}

function cleanNumber(value) {
  const numeric = Number(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(numeric) ? numeric : null;
}

/** PoB notes use ^7/^xRRGGBB inline colour codes. Keep the words, drop the codes. */
export function stripPobFormatting(value) {
  return String(value || '')
    .replace(/\^x[0-9a-fA-F]{6}/g, '')
    .replace(/\^\d/g, '');
}

/**
 * PoB's raw item block is the clipboard-style text without an Item Class
 * header. The first lines hold rarity/name/base, which is enough for the
 * equipment cards. Trade Search always receives the untouched raw text.
 */
export function summarizePobItem(raw) {
  const lines = String(raw || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim());
  const rarityIndex = lines.findIndex((line) => /^Rarity:/i.test(line));
  const rarity = rarityIndex >= 0
    ? lines[rarityIndex].replace(/^Rarity:\s*/i, '').trim().toLowerCase()
    : 'normal';
  const candidates = lines
    .slice(rarityIndex >= 0 ? rarityIndex + 1 : 0)
    .filter(
      (line) =>
        line &&
        line !== '--------' &&
        !/^Implicits:/i.test(line) &&
        !/^Item Level:/i.test(line) &&
        !/^Requires Level/i.test(line)
    );
  const firstName = candidates[0] || 'Unknown item';
  const second = candidates[1] || '';
  const secondLooksLikeBase =
    Boolean(second) &&
    !/^\d/.test(second) &&
    !/^[+%]/.test(second) &&
    !/^(Adds|Grants|Has|You |Skills |Trigger |Allocates |Corrupted)/i.test(second) &&
    !second.includes('%') &&
    !second.includes(':');
  if (rarity === 'rare' || rarity === 'magic' || rarity === 'unique' || rarity === 'relic') {
    return {
      rarity,
      name: firstName,
      baseType: secondLooksLikeBase ? second : firstName,
      typeLine: firstName
    };
  }
  return { rarity, name: firstName, baseType: firstName, typeLine: firstName };
}

function parseItemSets(itemsRoot, rawItems) {
  return children(itemsRoot, 'ItemSet').map((node, index) => {
    const id = attr(node, 'id', String(index + 1));
    const slots = [];
    for (const slotNode of children(node, 'Slot')) {
      const name = attr(slotNode, 'name');
      const itemId = attr(slotNode, 'itemId');
      if (!name || !itemId || itemId === '0') continue;
      const raw = rawItems.get(itemId);
      if (!raw) continue;
      slots.push({ name, itemId, raw });
    }
    return {
      id,
      title: attr(node, 'title', `Item set ${index + 1}`),
      weaponSet: attr(node, 'weaponSet', ''),
      useSecondWeaponSet: attr(node, 'useSecondWeaponSet', ''),
      slots
    };
  });
}

function parseSkillSets(skillsRoot) {
  return children(skillsRoot, 'SkillSet').map((node, index) => {
    const id = attr(node, 'id', String(index + 1));
    const groups = [];
    for (const skillNode of children(node, 'Skill')) {
      if (attr(skillNode, 'removed', '') === 'true') continue;
      const gems = [];
      for (const gemNode of children(skillNode, 'Gem')) {
        const name = attr(gemNode, 'nameSpec') || attr(gemNode, 'name', '');
        if (!name) continue;
        const gemId = attr(gemNode, 'gemId', '');
        gems.push({
          name,
          gemId,
          skillId: attr(gemNode, 'skillId', ''),
          level: numberAttr(gemNode, 'level', 1),
          quality: numberAttr(gemNode, 'quality', 0),
          count: Math.max(1, numberAttr(gemNode, 'count', 1)),
          corrupted: booleanAttr(gemNode, 'corrupted', false),
          enabled: booleanAttr(gemNode, 'enabled', true),
          support: /support/i.test(gemId) || /support$/i.test(name)
        });
      }
      if (!gems.length) continue;
      groups.push({
        enabled: booleanAttr(skillNode, 'enabled', true),
        label: attr(skillNode, 'label', ''),
        mainActiveSkill: numberAttr(skillNode, 'mainActiveSkill', 0),
        gems
      });
    }
    return {
      id,
      title: attr(node, 'title', `Skill set ${index + 1}`),
      groups
    };
  });
}

function parseTreeSpecs(treeRoot, rawItems) {
  return children(treeRoot, 'Spec').map((node, index) => {
    const nodeIds = attr(node, 'nodes', '')
      .split(',')
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isFinite(value));
    const masteryText = attr(node, 'masteryEffects', '');
    const jewelItems = [];
    for (const socket of children(first(node, 'Sockets'), 'Socket')) {
      const itemId = attr(socket, 'itemId');
      const raw = rawItems?.get(itemId);
      if (!itemId || itemId === '0' || !raw) continue;
      jewelItems.push({
        nodeId: attr(socket, 'nodeId', ''),
        itemId,
        raw
      });
    }
    const weaponSetNodeIds = {};
    for (const child of children(node)) {
      const match = /^WeaponSet(\d+)$/.exec(String(child.tagName || ''));
      if (!match) continue;
      const set = Number(match[1]);
      if (!Number.isInteger(set) || set < 1 || set > 3) continue;
      const ids = attr(child, 'nodes', '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
        .map(Number)
        .filter((value) => Number.isFinite(value));
      if (ids.length) weaponSetNodeIds[String(set)] = [...new Set(ids)];
    }
    const variantOverrides = {};
    const attributeOverrides = {};
    for (const overrides of children(node, 'Overrides')) {
      for (const child of children(overrides)) {
        if (child.tagName === 'VariantOverride') {
          const nodeId = attr(child, 'nodeId');
          const effectId = Number(attr(child, 'effectId'));
          if (nodeId && Number.isFinite(effectId)) variantOverrides[nodeId] = effectId;
        } else if (child.tagName === 'AttributeOverride') {
          for (const [attribute, field] of [['Strength', 'strNodes'], ['Dexterity', 'dexNodes'], ['Intelligence', 'intNodes']]) {
            for (const nodeId of attr(child, field).match(/\d+/g) || []) attributeOverrides[nodeId] = attribute;
          }
          for (const other of children(child)) {
            if (String(other.tagName).toLowerCase() !== 'other') continue;
            const nodeId = attr(other, 'id');
            const attribute = attr(other, 'dn');
            if (nodeId && attribute) attributeOverrides[nodeId] = attribute;
          }
        }
      }
    }
    return {
      id: String(index + 1),
      title: attr(node, 'title', `Tree ${index + 1}`),
      treeVersion: attr(node, 'treeVersion', ''),
      classId: attr(node, 'classId', ''),
      ascClassId: attr(node, 'ascendClassId', ''),
      nodeCount: nodeIds.length,
      nodeIds,
      weaponSetNodeIds,
      masteryCount: (masteryText.match(/\{\d+,\d+\}/g) || []).length,
      jewels: jewelItems,
      variantOverrides,
      attributeOverrides,
      url: text(first(node, 'URL')).trim()
    };
  });
}

/**
 * @param {string} xml
 * @returns {object} normalized build
 */
export function parsePobBuild(xml) {
  const source = String(xml || '').replace(/^\uFEFF/, '');
  if (!source.trim()) throw new Error('The Path of Building file is empty.');
  if (typeof DOMParser === 'undefined') throw new Error('XML parsing is unavailable.');
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  const parseError = doc.getElementsByTagName?.('parsererror')?.[0];
  if (parseError) throw new Error('That Path of Building XML is not valid.');
  const root = doc.documentElement;
  if (!root || !/^PathOfBuilding2?$/.test(root.tagName)) {
    throw new Error('That XML is not a Path of Building build.');
  }
  const game = root.tagName === 'PathOfBuilding2' ? 'poe2' : 'poe1';
  const buildNode = first(root, 'Build');
  const stats = {};
  for (const statNode of children(buildNode, 'PlayerStat')) {
    const key = attr(statNode, 'stat');
    if (!key) continue;
    stats[key] = cleanNumber(attr(statNode, 'value', ''));
  }

  const itemsRoot = first(root, 'Items');
  const rawItems = new Map();
  for (const itemNode of children(itemsRoot, 'Item')) {
    const id = attr(itemNode, 'id');
    const raw = text(itemNode).trim();
    if (id && raw) rawItems.set(id, raw);
  }
  const itemSets = parseItemSets(itemsRoot, rawItems);
  const skillsRoot = first(root, 'Skills');
  const skillSets = parseSkillSets(skillsRoot);
  const treeRoot = first(root, 'Tree');
  const treeSpecs = parseTreeSpecs(treeRoot, rawItems);

  return {
    game,
    build: {
      level: numberAttr(buildNode, 'level', 1),
      className: attr(buildNode, 'className', ''),
      ascendClassName: attr(buildNode, 'ascendClassName', ''),
      mainSocketGroup: numberAttr(buildNode, 'mainSocketGroup', 0),
      targetVersion: attr(buildNode, 'targetVersion', ''),
      stats
    },
    notes: stripPobFormatting(text(first(root, 'Notes'))).trim(),
    itemSets,
    skillSets,
    treeSpecs,
    activeItemSetId: attr(itemsRoot, 'activeItemSet', '') || itemSets[0]?.id || '',
    activeSkillSetId: attr(skillsRoot, 'activeSkillSet', '') || skillSets[0]?.id || '',
    activeTreeSpecId: attr(treeRoot, 'activeSpec', '') || treeSpecs[0]?.id || '',
    stats: stats
  };
}

/** Titles shared by every preset category (e.g. leveling, maps, endgame). */
export function commonPresetTitles(build) {
  const lists = [build?.itemSets, build?.skillSets, build?.treeSpecs].map((sets) =>
    (sets || []).map((set) => set.title)
  );
  if (lists.some((titles) => !titles.length)) return [];
  const first = lists[0];
  return first.filter((title) => lists.every((titles) => titles.includes(title)));
}
