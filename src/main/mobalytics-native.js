'use strict';

/**
 * Convert Mobalytics' native PoE2 Build Planner exports (exportToGame JSON)
 * into the small XML shape parsePobBuild already understands. Native planner
 * data has no calculated stats; tree/passive, items and gems are preserved.
 */
const fs = require('node:fs');
const path = require('node:path');

const DATA = path.join(__dirname, '..', '..', 'data', 'poe2');
const meta = JSON.parse(fs.readFileSync(path.join(DATA, 'mobalytics-native-meta.json'), 'utf8'));
const uniqueDefinitions = (() => {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(DATA, 'unique-definitions-1.0.json'), 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
})();
const uniqueByFirstLine = new Map();
for (const text of uniqueDefinitions) {
  const first = String(text || '').split('\n')[0].trim().toLowerCase();
  if (first && !uniqueByFirstLine.has(first)) uniqueByFirstLine.set(first, String(text));
}
const gemBySlug = new Map();
try {
  const gems = JSON.parse(fs.readFileSync(path.join(DATA, 'gem-info.json'), 'utf8'));
  for (const entry of Object.values(gems)) {
    if (!entry?.name) continue;
    const slug = String(entry.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!gemBySlug.has(slug)) gemBySlug.set(slug, entry);
  }
} catch {
  /* gem labels can still use the slug fallback */
}

const XML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
function xml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => XML_ENTITIES[character]);
}

const SLOT_NAMES = {
  Weapon1: 'Weapon 1',
  Offhand1: 'Weapon 2',
  Weapon2: 'Weapon 1 Swap',
  Offhand2: 'Weapon 2 Swap',
  Helm1: 'Helmet',
  BodyArmour1: 'Body Armour',
  Gloves1: 'Gloves',
  Boots1: 'Boots',
  Amulet1: 'Amulet',
  Belt1: 'Belt',
  Ring1: 'Ring 1',
  Ring2: 'Ring 2'
};

function nativeSlotName(slot) {
  const id = String(slot?.inventory_id || '');
  if (id === 'Flask1') return `Flask ${Number(slot.slot_x || 0) + 1}`;
  if (id === 'Charm1') return `Charm ${Number(slot.slot_x || 0) + 1}`;
  return SLOT_NAMES[id] || id || 'Item';
}

function rareItemText(text) {
  const lines = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return '';
  const base = lines[0];
  const mods = lines.slice(1).map((line) => line.replace(/^\d+\.\s*/, ''));
  return ['Rarity: RARE', base, base, 'Implicits: 0', ...mods].join('\n');
}

function uniqueItemText(name) {
  const clean = String(name || '').trim();
  const template = uniqueByFirstLine.get(clean.toLowerCase());
  if (template) return `Rarity: UNIQUE\n${template}`;
  return `Rarity: UNIQUE\n${clean}\nUnique Item\nImplicits: 0`;
}

function slotItemText(slot) {
  if (slot?.unique_name) return uniqueItemText(slot.unique_name);
  if (slot?.additional_text) return rareItemText(slot.additional_text);
  return '';
}

function titleFromSlug(slug) {
  // Prefer the exact bundled display name ("ricochet-ii" -> "Ricochet II").
  const known = gemBySlug.get(String(slug || ''));
  if (known?.name) return known.name;
  const roman = new Set(['i', 'ii', 'iii', 'iv', 'v', 'vi']);
  return String(slug || '')
    .split('-')
    .filter(Boolean)
    .map((part) => roman.has(part.toLowerCase())
      ? part.toUpperCase()
      : part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ') || 'Support Gem';
}

function titleFromMetaId(id) {
  const leaf = String(id || '').split('/').pop() || 'Gem';
  return leaf.replace(/^(?:SkillGem|SupportGem)/, '').replace(/Support$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
}

function variantTitle(item, index) {
  const raw = String(item?.export?.name || item?.title || `Variant ${index + 1}`);
  const short = raw.split(' - ')[0].trim();
  return short || raw || `Variant ${index + 1}`;
}

function variantLevel(title) {
  const range = String(title).match(/Levels?\s*\d+\s*[-–]\s*(\d+)/i);
  if (range) return Number(range[1]);
  const start = String(title).match(/(\d+)\s*-\s*Maps/i);
  if (start) return Number(start[1]);
  return 1;
}

function passiveNodeIdFromSlug(slug) {
  const match = /^node-(\d+)$/i.exec(String(slug || '').trim());
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * Read Mobalytics' structured planner tree. The first `passiveTree` payload
 * separates the main/ascendancy trees from the weapon-set trees; its numeric
 * `node-*` slugs are already the node ids used by the PoB data.
 */
function structuredPassiveAllocations(passiveTree) {
  if (!passiveTree || typeof passiveTree !== 'object') return null;
  const treeKeys = ['mainTree', 'ascendancyTree', 'set1Tree', 'set2Tree'];
  if (!treeKeys.some((key) => passiveTree[key] && Array.isArray(passiveTree[key].selectedSlugs))) return null;
  const selected = { mainTree: [], ascendancyTree: [], set1Tree: [], set2Tree: [] };
  for (const key of treeKeys) {
    const slugs = passiveTree[key]?.selectedSlugs;
    if (!Array.isArray(slugs)) continue;
    for (const slug of slugs) {
      const id = passiveNodeIdFromSlug(slug);
      if (id && !selected[key].includes(id)) selected[key].push(id);
    }
  }
  const allocations = new Map();
  for (const id of [...selected.mainTree, ...selected.ascendancyTree]) allocations.set(id, 0);
  for (const [key, set] of [['set1Tree', 1], ['set2Tree', 2]]) {
    for (const id of selected[key]) {
      if (!allocations.has(id)) allocations.set(id, set);
      else if (allocations.get(id) !== set) allocations.set(id, 0);
    }
  }
  return allocations;
}

/**
 * @param {Array<{id:string,title?:string,export:object,skillGems?:object}>} variants
 * @param {object} [options]
 * @returns {string} PathOfBuilding2-compatible XML for the normal Builds parser
 */
function buildNativeMobalyticsXml(variants, options = {}) {
  if (!Array.isArray(variants) || !variants.length) throw new Error('Mobalytics returned no build variants.');
  const first = variants[0]?.export || {};
  const identity = meta.classes[String(first.ascendancy || '')] || {};
  const levels = variants.map((variant) => variantLevel(variantTitle(variant, variants.indexOf(variant))));
  const buildLevel = Math.max(0, ...levels) || 1;
  const names = variants.map((variant, index) => variantTitle(variant, index));
  const items = [];
  const itemSets = [];
  const skillSets = [];
  const specs = [];
  let itemSeq = 0;

  variants.forEach((variant, index) => {
    const setNumber = index + 1;
    const exp = variant.export || {};
    const title = names[index];
    const slots = [];
    for (const slot of Array.isArray(exp.inventory_slots) ? exp.inventory_slots : []) {
      const raw = slotItemText(slot);
      if (!raw) continue;
      const itemId = `m${itemSeq += 1}`;
      items.push(`    <Item id="${itemId}">${xml(raw)}</Item>`);
      slots.push(`      <Slot name="${xml(nativeSlotName(slot))}" itemId="${itemId}" />`);
    }
    itemSets.push(
      `    <ItemSet id="${setNumber}" title="${xml(title)}" weaponSet="1" useSecondWeaponSet="false">\n${slots.join('\n')}\n    </ItemSet>`
    );

    const graphSkills = Array.isArray(variant.skillGems?.gems) ? variant.skillGems.gems : Array.isArray(variant.gems) ? variant.gems : [];
    const groups = [];
    for (const [skillIndex, exported] of (Array.isArray(exp.skills) ? exp.skills : []).entries()) {
      const graph = graphSkills[skillIndex] || {};
      const active = graph.activeSkill || {};
      const gemNodes = [];
      const activeName = String(active.name || titleFromMetaId(exported.id) || 'Skill');
      const level = Math.max(1, Number(active.level) || 1);
      gemNodes.push(
        `        <Gem gemId="${xml(exported.id)}" name="${xml(activeName)}" level="${level}" quality="0" enabled="true" />`
      );
      const supports = Array.isArray(exported.support_skills) ? exported.support_skills : [];
      const graphSupports = Array.isArray(graph.subSkills) ? graph.subSkills : [];
      supports.forEach((support, supportIndex) => {
        const supportGraph = graphSupports[supportIndex] || {};
        const supportName = supportGraph.gemSlug
          ? titleFromSlug(supportGraph.gemSlug)
          : titleFromMetaId(support.id);
        gemNodes.push(
          `        <Gem gemId="${xml(support.id)}" name="${xml(supportName)}" level="1" quality="0" enabled="true" />`
        );
      });
      if (gemNodes.length) {
        groups.push(
          `      <Skill enabled="true" label="" mainActiveSkill="1">\n${gemNodes.join('\n')}\n      </Skill>`
        );
      }
    }
    skillSets.push(
      `    <SkillSet id="${setNumber}" title="${xml(title)}">\n${groups.join('\n')}\n    </SkillSet>`
    );

    const structuredAllocations = structuredPassiveAllocations(variant.passiveTree);
    const allocations = structuredAllocations || new Map();
    if (!structuredAllocations) {
      for (const passive of Array.isArray(exp.passives) ? exp.passives : []) {
        const id = meta.passiveIds?.[passive?.id];
        if (!Number.isFinite(Number(id))) continue;
        const set = Number(passive?.weapon_set ?? passive?.weaponSet ?? 0);
        const validSet = Number.isInteger(set) && set >= 1 && set <= 3 ? set : 0;
        const nodeId = Number(id);
        // A node listed both normally and with weapon_set is a normal passive.
        if (!allocations.has(nodeId) || validSet === 0) allocations.set(nodeId, validSet);
      }
    }
    const nodes = [...allocations.keys()];
    const weaponSetNodeIds = {};
    for (const [id, set] of allocations) {
      if (!set) continue;
      if (!weaponSetNodeIds[String(set)]) weaponSetNodeIds[String(set)] = [];
      weaponSetNodeIds[String(set)].push(id);
    }
    const weaponSetXml = Object.keys(weaponSetNodeIds)
      .sort((left, right) => Number(left) - Number(right))
      .map((set) => `      <WeaponSet${set} nodes="${weaponSetNodeIds[set].join(',')}"/>`)
      .join('\n');
    specs.push(
      `    <Spec title="${xml(title)}" treeVersion="${xml(meta.treeVersion || '1_0')}" classId="${xml(identity.classId || '')}" ascClassId="${xml(identity.ascClassId || '')}" nodes="${nodes.join(',')}">\n      <URL></URL>${weaponSetXml ? `\n${weaponSetXml}` : ''}\n    </Spec>`
    );
  });

  const notes =
    `Imported from Mobalytics Build Planner (${variants.length} progress variants). ` +
    'This native planner export does not include calculated stats.';
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<PathOfBuilding2>',
    `  <Build level="${buildLevel}" className="${xml(identity.className || '')}" ascendClassName="${xml(identity.ascendClassName || '')}" mainSocketGroup="1" targetVersion="1_0" />`,
    `  <Notes>${xml(notes)}</Notes>`,
    '  <Items activeItemSet="1">',
    ...items,
    ...itemSets,
    '  </Items>',
    '  <Skills activeSkillSet="1">',
    ...skillSets,
    '  </Skills>',
    '  <Tree activeSpec="1">',
    ...specs,
    '  </Tree>',
    '</PathOfBuilding2>'
  ].join('\n');
}

function cleanMobalyticsDescription(value) {
  return String(value?.description || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeDescriptionList(value) {
  return (Array.isArray(value) ? value : [])
    .map((entry) => ({
      description: cleanMobalyticsDescription(entry),
      modifiers: Array.isArray(entry?.modifiers) ? entry.modifiers.map(String) : []
    }))
    .filter((entry) => entry.description);
}

/**
 * Compact Mobalytics' Build Planner equipment object into the slot-shaped
 * authoritative item data Builds uses for its GGG-format previews. The API's
 * `stats` are the final in-game defence/damage values; unlike the simplified
 * exportToGame item block they include quality, item level and the current
 * modifier rolls.
 */
function normalizeMobalyticsEquipment(equipment = {}) {
  const out = {};
  const add = (slotName, wrapped) => {
    const item = wrapped?.commonItem;
    if (!item) return;
    out[slotName] = {
      slug: String(item.slug || ''),
      name: String(item.name || ''),
      itemClassSlug: String(item.itemClassSlug || ''),
      isUnique: Boolean(item.isUnique),
      stats: (Array.isArray(item.stats) ? item.stats : [])
        .map((entry) => ({ name: String(entry?.name || ''), value: String(entry?.value ?? '') }))
        .filter((entry) => entry.name && entry.value),
      requirements: (Array.isArray(item.requirements) ? item.requirements : [])
        .map((entry) => ({ name: String(entry?.name || ''), value: String(entry?.value ?? '') }))
        .filter((entry) => entry.name && entry.value),
      explicitDescriptions: normalizeDescriptionList(item.explicitDescriptions),
      implicitDescriptions: normalizeDescriptionList(item.implicitDescriptions),
      runes: (Array.isArray(wrapped.runes) ? wrapped.runes : [])
        .map((rune) => ({ slug: String(rune?.slug || ''), iconUrl: String(rune?.iconUrl || '') }))
        .filter((rune) => rune.slug)
    };
  };
  add('Weapon 1', equipment.mainHand?.set1);
  add('Weapon 1 Swap', equipment.mainHand?.set2);
  add('Weapon 2', equipment.offHand?.set1);
  add('Weapon 2 Swap', equipment.offHand?.set2);
  for (const [key, slotName] of [
    ['helmet', 'Helmet'], ['body', 'Body Armour'], ['gloves', 'Gloves'], ['boots', 'Boots'],
    ['amulet', 'Amulet'], ['belt', 'Belt'], ['leftRing', 'Ring 1'], ['rightRing', 'Ring 2'],
    ['extraRing', 'Ring 3'], ['flask1', 'Flask 1'], ['flask2', 'Flask 2'], ['charm1', 'Charm 1'],
    ['charm2', 'Charm 2'], ['charm3', 'Charm 3']
  ]) add(slotName, equipment[key]);
  return out;
}

module.exports = { buildNativeMobalyticsXml, normalizeMobalyticsEquipment, meta };
