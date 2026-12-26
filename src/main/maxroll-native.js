'use strict';

/**
 * Maxroll PoE2 planner share links embed their native planner JSON in the
 * Remix loader payload. This module turns its profiles (progression variants)
 * into PoB-shaped viewer data: passives, equipment text, skills and guide notes.
 */
const fs = require('node:fs');
const path = require('node:path');
const { meta } = require('./mobalytics-native');
const { slateToText } = require('./rich-text-notes');

let cache = null;
function gameData() {
  if (cache) return cache;
  cache = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'poe2', 'maxroll-game-meta.json'), 'utf8')
  );
  return cache;
}

const XML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
function xml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => XML_ENTITIES[character]);
}

const SLOT_NAMES = {
  Weapon: 'Weapon 1',
  Offhand: 'Weapon 2',
  Weapon2: 'Weapon 1 Swap',
  Offhand2: 'Weapon 2 Swap',
  Helm: 'Helmet',
  BodyArmour: 'Body Armour',
  Gloves: 'Gloves',
  Boots: 'Boots',
  Amulet: 'Amulet',
  Belt: 'Belt',
  Ring: 'Ring 1',
  Ring2: 'Ring 2',
  Flask1: 'Flask 1',
  Flask2: 'Flask 2'
};

function slotName(key) {
  if (SLOT_NAMES[key]) return SLOT_NAMES[key];
  const charm = /^Charm([1-3])$/.exec(key);
  if (charm) return `Charm ${charm[1]}`;
  const coin = /^Coin(\d+)$/.exec(key);
  if (coin) return `Coin ${coin[1]}`;
  return key;
}

function cleanText(text) {
  return String(text || '').replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_m, a, b) => b || a);
}

function numberTokens(text) {
  const tokens = [];
  const pattern = /\((-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)\)|(?<![\w.])(-?\d+(?:\.\d+)?)(?![\w.])/g;
  for (const match of text.matchAll(pattern)) {
    tokens.push({
      start: match.index,
      end: match.index + match[0].length,
      text: match[0],
      range: match[1] !== undefined ? [Number(match[1]), Number(match[2])] : null,
      value: match[3] !== undefined ? Number(match[3]) : null
    });
  }
  return tokens;
}

function formatModNumber(value) {
  return String(Number(value.toFixed(4)));
}

/** Match a supplied stat value to one numeric placeholder, including Maxroll's fixed-point units. */
function replacementForToken(rawValue, token) {
  const raw = Number(rawValue);
  if (!Number.isFinite(raw)) return null;
  if (token.range) {
    const low = Math.min(token.range[0], token.range[1]);
    const high = Math.max(token.range[0], token.range[1]);
    const magnitude = Math.abs(raw);
    for (const scale of [1, 0.1, 0.01, 0.001, 0.0001]) {
      const value = magnitude * scale;
      if (value >= low - 1e-9 && value <= high + 1e-9) return formatModNumber(value);
    }
    return null;
  }
  if (token.value === null) return null;
  if (raw === token.value) return token.text;
  const magnitude = Math.abs(raw);
  for (const scale of [1, 0.1, 0.01, 0.001, 0.0001]) {
    if (Number((magnitude * scale).toFixed(6)) !== Math.abs(token.value)) continue;
    return token.text.startsWith('-') ? `-${formatModNumber(magnitude * scale)}` : formatModNumber(magnitude * scale);
  }
  return null;
}

function renderModTemplate(definition, values) {
  if (!definition?.text) return { text: '', matched: 0 };
  const source = cleanText(definition.text);
  const tokens = numberTokens(source);
  const stats = Array.isArray(definition.stats) ? definition.stats : [];
  let cursor = 0;
  let matched = 0;
  for (const statId of stats) {
    const rawValue = values?.[statId];
    if (rawValue === undefined) continue;
    for (let index = cursor; index < tokens.length; index += 1) {
      const replacement = replacementForToken(rawValue, tokens[index]);
      if (replacement === null) continue;
      tokens[index].replacement = replacement;
      cursor = index + 1;
      matched += 1;
      break;
    }
  }
  let output = '';
  let last = 0;
  for (const token of tokens) {
    if (token.replacement === undefined) continue;
    output += source.slice(last, token.start) + token.replacement;
    last = token.end;
  }
  output += source.slice(last);
  return { text: output, matched };
}

function modText(modId, values) {
  const { mods } = gameData();
  const definition = mods[modId];
  if (!definition?.text) return '';
  return renderModTemplate(definition, values).text;
}

function modsCategory(item, category) {
  const lines = [];
  for (const [modId, values] of Object.entries(item?.mods?.[category] || {})) {
    const text = modText(modId, values || {});
    if (text) lines.push(text);
  }
  return lines;
}

function modDescriptions(item, category) {
  const rows = [];
  for (const [modId, values] of Object.entries(item?.mods?.[category] || {})) {
    const description = modText(modId, values || {});
    if (!description) continue;
    rows.push({
      description,
      modifiers: category === 'explicit' ? [] : [category]
    });
  }
  return rows;
}

/** True when every range placeholder in a Maxroll definition contains the item's supplied value. */
function modTextMatchesValues(id, definition, values) {
  const keys = Object.keys(values || {}).filter((key) => values[key] !== undefined);
  if (!definition?.text || !Array.isArray(definition.stats) || !definition.stats.length) return false;
  if (!keys.length || keys.some((key) => !definition.stats.includes(key))) return false;
  if (definition.stats.length !== keys.length) return false;
  return renderModTemplate(definition, values).matched === definition.stats.length;
}

/** Recover display text for an unresolved planner stat instead of dropping it. */
function unresolvedStatText(values) {
  const keys = Object.keys(values || {}).filter((key) => values[key] !== undefined);
  if (!keys.length || keys.every((key) => key === 'dummy_stat_display_nothing')) return '';
  for (const [id, definition] of Object.entries(gameData().mods)) {
    if (!modTextMatchesValues(id, definition, values)) continue;
    const text = modText(id, values);
    if (text) return text;
  }
  return '';
}

/** Maxroll sometimes records an unresolved base implicit in explicit mods. */
function recoverBaseImplicit(item, values) {
  const implicitIds = gameData().bases?.[item?.base]?.implicits || [];
  for (const id of implicitIds) {
    const definition = gameData().mods[id];
    if (!modTextMatchesValues(id, definition, values)) continue;
    const text = modText(id, values);
    if (text) return text;
  }
  return '';
}

const MAXROLL_CLASS_BY_FOLDER = {
  Daggers: 'dagger',
  Bows: 'bow',
  Claws: 'claw',
  Crossbows: 'crossbow',
  Flails: 'flail',
  Foci: 'focus',
  OneHandAxes: 'one-hand-axe',
  OneHandMaces: 'one-hand-mace',
  OneHandSwords: 'one-hand-sword',
  Quivers: 'quiver',
  Sceptres: 'sceptre',
  Shields: 'shield',
  Spears: 'spear',
  Staves: 'staff',
  Warstaves: 'warstaff',
  TwoHandAxes: 'two-hand-axe',
  TwoHandMaces: 'two-hand-mace',
  TwoHandSwords: 'two-hand-sword',
  Wands: 'wand',
  BodyArmours: 'body-armour',
  Helmets: 'helmet',
  Gloves: 'gloves',
  Boots: 'boots',
  Amulets: 'amulet',
  Belts: 'belt',
  Rings: 'ring'
};

function maxrollClassSlug(item) {
  const parts = String(item?.base || '').split('/');
  return MAXROLL_CLASS_BY_FOLDER[parts[parts.length - 2]] || '';
}

/**
 * Reconstruct the item's final defence lines from Maxroll's structured item
 * data using Path of Building-PoE2 Item.lua's exact local-defence formula:
 *   round((base + local flat) * (1 + local increased / 100) * (1 + quality / 100))
 * Only stats the planner actually supplied are used; no base table is loaded.
 */
function maxrollDefenceStats(item) {
  const base = item?.properties || {};
  const flat = { armour: 0, evasion: 0, energy_shield: 0, ward: 0 };
  const increased = { armour: 0, evasion: 0, energy_shield: 0, ward: 0 };
  for (const group of Object.values(item?.stats || {})) {
    for (const [key, rawValue] of Object.entries(group || {})) {
      const value = Number(rawValue);
      if (!Number.isFinite(value) || value === 0) continue;
      if (key === 'local_base_physical_damage_reduction_rating') flat.armour += value;
      else if (key === 'local_base_evasion_rating') flat.evasion += value;
      else if (key === 'local_energy_shield' || key === 'local_base_energy_shield') flat.energy_shield += value;
      else if (key === 'local_ward' || key === 'local_base_ward') flat.ward += value;
      else if (key === 'local_physical_damage_reduction_rating_+%') increased.armour += value;
      else if (key === 'local_evasion_rating_+%') increased.evasion += value;
      else if (key === 'local_energy_shield_+%') increased.energy_shield += value;
      else if (key === 'local_ward_+%') increased.ward += value;
      else if (key === 'local_armour_and_evasion_+%') { increased.armour += value; increased.evasion += value; }
      else if (key === 'local_armour_and_energy_shield_+%') { increased.armour += value; increased.energy_shield += value; }
      else if (key === 'local_evasion_and_energy_shield_+%') { increased.evasion += value; increased.energy_shield += value; }
      else if (key === 'local_armour_and_evasion_and_energy_shield_+%') {
        increased.armour += value; increased.evasion += value; increased.energy_shield += value;
      }
    }
  }
  const quality = Number(item?.quality) || 0;
  const qualityScale = 1 + quality / 100;
  const labels = [
    ['armour', 'Armour', 'armour'],
    ['evasion', 'Evasion Rating', 'evasion'],
    ['energy_shield', 'Energy Shield', 'energy_shield'],
    ['ward', 'Runic Ward', 'ward']
  ];
  const stats = [];
  for (const [propertyKey, label, sourceKey] of labels) {
    const baseValue = Number(base[propertyKey]) || 0;
    if (!baseValue && !flat[sourceKey]) continue;
    const total = Math.round((baseValue + flat[sourceKey]) * (1 + increased[sourceKey] / 100) * qualityScale);
    stats.push({ name: label, value: String(total) });
  }
  return stats;
}

/** Source-backed display fields for the Builds item preview. */
function maxrollItemMetadata(item) {
  if (!item || typeof item !== 'object') return null;
  const stats = [];
  const quality = Number(item.quality) || 0;
  if (quality > 0) stats.push({ name: 'Quality', value: `+${quality}%` });
  stats.push(...maxrollDefenceStats(item));
  if (Number.isFinite(Number(item.ilvl))) stats.push({ name: 'Item Level', value: String(Number(item.ilvl)) });
  if (!stats.length && !Object.keys(item.mods || {}).length) return null;
  const implicitDescriptions = modDescriptions(item, 'implicit');
  const explicitDescriptions = ['explicit', 'crafted', 'fractured', 'desecrated', 'enchant', 'rune']
    .flatMap((category) => modDescriptions(item, category));
  for (const [modId, values] of Object.entries(item.mods?.explicit || {})) {
    if (gameData().mods[modId]) continue;
    const implicitText = recoverBaseImplicit(item, values);
    if (implicitText) {
      implicitDescriptions.push({ description: implicitText, modifiers: ['implicit'] });
      continue;
    }
    const text = unresolvedStatText(values);
    if (text) explicitDescriptions.push({ description: text, modifiers: [] });
  }
  return {
    itemClassSlug: maxrollClassSlug(item),
    stats,
    requirements: [],
    implicitDescriptions,
    explicitDescriptions
  };
}

function uniqueName(unique) {
  const { uniques } = gameData();
  return uniques?.[unique] || '';
}

function itemText(item) {
  if (!item) return '';
  const { bases } = gameData();
  const baseName = bases[item.base]?.name || String(item.base || 'Item').split('/').pop();
  const rarity = String(item.rarity || 'normal').toUpperCase();
  const name =
    item.rarity === 'unique'
      ? item.name || uniqueName(item.unique) || baseName
      : item.name || baseName;
  const metadata = maxrollItemMetadata(item);
  const implicit = metadata
    ? metadata.implicitDescriptions.map((entry) => entry.description)
    : modsCategory(item, 'implicit');
  const body = metadata
    ? metadata.explicitDescriptions.map((entry) => entry.description)
    : ['explicit', 'crafted', 'fractured', 'desecrated', 'enchant', 'rune'].flatMap((category) => modsCategory(item, category));
  const lines = [`Rarity: ${rarity}`, name, baseName];
  if (Number.isFinite(Number(item.ilvl))) lines.push(`Item Level: ${Number(item.ilvl)}`);
  if (Number.isFinite(Number(item.quality)) && Number(item.quality) > 0) {
    lines.push(`Quality: ${Number(item.quality)}`);
  }
  lines.push(`Implicits: ${implicit.length}`, ...implicit, ...body);
  return lines.join('\n');
}

function decodeHistoryState(history) {
  // Maxroll encodes a passive's allocation mode alongside its history op:
  // plain IDs are normal passives, {id,set:1} is Weapon Set I and set:2 is
  // Weapon Set II. Only the latest assignment for a node survives.
  const modes = new Map();
  const add = (entry, inheritedSet = 0) => {
    const rawId = entry && typeof entry === 'object' ? entry.id : entry;
    const id = Number(rawId);
    if (!Number.isFinite(id)) return;
    const rawSet = entry && typeof entry === 'object' && entry.set !== undefined
      ? entry.set
      : inheritedSet;
    const set = Number(rawSet);
    modes.set(id, Number.isInteger(set) && set >= 1 && set <= 3 ? set : 0);
  };
  const remove = (entry) => {
    const rawId = entry && typeof entry === 'object' ? entry.id : entry;
    const id = Number(rawId);
    if (Number.isFinite(id)) modes.delete(id);
  };
  for (const operation of Array.isArray(history) ? history : []) {
    if (typeof operation === 'number' || typeof operation === 'string') add(operation);
    else if (Array.isArray(operation?.add)) {
      const inheritedSet = Number(operation.set) || 0;
      for (const entry of operation.add) add(entry, inheritedSet);
    } else if (Array.isArray(operation?.remove)) for (const entry of operation.remove) remove(entry);
    else if (operation?.id !== undefined) add(operation);
  }
  return modes;
}

function decodeHistory(history) {
  return [...decodeHistoryState(history).keys()];
}

function gemName(id) {
  const { gems } = gameData();
  return gems[id]?.name || String(id || 'Gem').split('/').pop().replace(/^(?:SkillGem|SupportGem)/, '');
}

function guideNotes(raw) {
  const sections = [];
  const push = (title, note) => {
    const text = slateToText(note?.root || note).trim();
    if (text) sections.push(`${title}\n${text}`);
  };
  for (const [name, note] of Object.entries(raw.globalNotes || {})) {
    push(`Planner overview${name && name !== 'intro' ? ` — ${name}` : ''}`, note);
  }
  for (const profile of raw.profiles || []) {
    for (const [category, note] of Object.entries(profile.widgetNotes || {})) {
      push(`${profile.name} — ${category[0]?.toUpperCase()}${category.slice(1)} notes`, note);
    }
  }
  return sections.join('\n\n');
}

function titleName(profile, index) {
  return String(profile?.name || `Profile ${index + 1}`);
}

/**
 * @param {object} profile Maxroll loaderData['poe2-planner-by-id'].profile
 * @returns {{xml:string, activeIndex:number, notes:string, name:string}}
 */
function convertMaxrollPlanner(profile) {
  const raw = typeof profile?.data === 'string' ? JSON.parse(profile.data) : profile?.data || {};
  const profiles = Array.isArray(raw.profiles) ? raw.profiles : [];
  if (!profiles.length) throw new Error('This Maxroll planner has no build profiles.');
  const activeRaw = Number(raw.activeProfile);
  const activeIndex = Number.isInteger(activeRaw) && activeRaw >= 0 && activeRaw < profiles.length ? activeRaw : 0;
  const active = profiles[activeIndex];
  const identity = meta.classes[String(active.ascendancy || profiles[0]?.ascendancy || '')] || {};
  const items = [];
  const itemSets = [];
  const itemSetMetadata = [];
  const skillSets = [];
  const specs = [];
  let seq = 0;

  profiles.forEach((profileData, index) => {
    const setNumber = index + 1;
    const title = titleName(profileData, index);
    const equipment = profileData.equipment?.variants?.[profileData.equipment.active ?? 0]
      || profileData.equipment?.variants?.[0] || { items: {} };
    const slots = [];
    const slotMetadata = {};
    for (const [slotKey, itemId] of Object.entries(equipment.items || {})) {
      const rawItem = raw.items?.[String(itemId)];
      const text = itemText(rawItem);
      if (!text) continue;
      const id = `mr${seq += 1}`;
      items.push(`    <Item id="${id}">${xml(text)}</Item>`);
      const name = slotName(slotKey);
      slots.push(`      <Slot name="${xml(name)}" itemId="${id}" />`);
      const metadata = maxrollItemMetadata(rawItem);
      if (metadata) slotMetadata[name] = metadata;
    }
    itemSetMetadata.push(slotMetadata);
    itemSets.push(`    <ItemSet id="${setNumber}" title="${xml(title)}" weaponSet="1" useSecondWeaponSet="false">\n${slots.join('\n')}\n    </ItemSet>`);

    const steps = profileData.skills?.steps || [];
    const step = steps[profileData.skills?.step ?? 0] || steps[0] || { skills: [] };
    const groups = [];
    for (const skillGroup of step.skills || []) {
      const gems = [];
      for (const gem of skillGroup.gems || []) {
        const id = gem.id;
        if (!id) continue;
        const name = gemName(id);
        const support = /supportgem/i.test(id);
        gems.push(
          `        <Gem gemId="${xml(id)}" name="${xml(name)}" level="${Math.max(1, Number(gem.level) || 1)}" quality="${Math.max(0, Number(gem.quality) || 0)}" corrupted="${gem.corrupted ? 'true' : 'false'}" enabled="true" />`
        );
      }
      if (!gems.length) continue;
      const label = gemName((skillGroup.gems || []).find((gem) => !/supportgem/i.test(gem.id))?.id || '');
      groups.push(`      <Skill enabled="true" label="${xml(label)}" mainActiveSkill="1">\n${gems.join('\n')}\n      </Skill>`);
    }
    skillSets.push(`    <SkillSet id="${setNumber}" title="${xml(title)}">\n${groups.join('\n')}\n    </SkillSet>`);

    const passives = profileData.passives?.variants?.[profileData.passives.active ?? 0]
      || profileData.passives?.variants?.[0] || { history: [] };
    const allocations = new Map();
    for (const [historyId, weaponSet] of decodeHistoryState(passives.history)) {
      const nodeId = Number(meta.passiveIds?.[historyId] ?? historyId);
      if (!Number.isFinite(nodeId)) continue;
      if (!allocations.has(nodeId) || weaponSet === 0) allocations.set(nodeId, weaponSet);
    }
    const nodes = [...allocations.keys()];
    const weaponSetNodeIds = {};
    for (const [nodeId, weaponSet] of allocations) {
      if (!weaponSet) continue;
      if (!weaponSetNodeIds[String(weaponSet)]) weaponSetNodeIds[String(weaponSet)] = [];
      weaponSetNodeIds[String(weaponSet)].push(nodeId);
    }
    const weaponSetXml = Object.keys(weaponSetNodeIds)
      .sort((left, right) => Number(left) - Number(right))
      .map((set) => `      <WeaponSet${set} nodes="${weaponSetNodeIds[set].join(',')}"/>`)
      .join('\n');
    specs.push(
      `    <Spec title="${xml(title)}" treeVersion="${xml(meta.treeVersion || '1_0')}" classId="${xml(identity.classId || '')}" nodes="${nodes.join(',')}">\n      <URL></URL>${weaponSetXml ? `\n${weaponSetXml}` : ''}\n    </Spec>`
    );
  });

  const notes = `${guideNotes(raw)}\n\nImported from the Maxroll PoE2 Planner. This planner data does not include Path of Building calculations.`.trim();
  const xmlString = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<PathOfBuilding2>',
    `  <Build level="${Number(active.level) || 1}" className="${xml(identity.className || '')}" ascendClassName="${xml(identity.ascendClassName || '')}" mainSocketGroup="1" targetVersion="1_0" />`,
    `  <Notes>${xml(notes)}</Notes>`,
    '  <Items activeItemSet="' + (activeIndex + 1) + '">',
    ...items,
    ...itemSets,
    '  </Items>',
    '  <Skills activeSkillSet="' + (activeIndex + 1) + '">',
    ...skillSets,
    '  </Skills>',
    '  <Tree activeSpec="' + (activeIndex + 1) + '">',
    ...specs,
    '  </Tree>',
    '</PathOfBuilding2>'
  ].join('\n');
  return {
    xml: xmlString,
    activeIndex,
    notes,
    name: String(profile?.name || ''),
    itemMetadata: {
      variants: itemSetMetadata.map((slots, index) => ({ id: String(index + 1), slots }))
    }
  };
}

module.exports = { convertMaxrollPlanner, decodeHistory, decodeHistoryState, itemText, guideNotes, maxrollDefenceStats, maxrollItemMetadata };
