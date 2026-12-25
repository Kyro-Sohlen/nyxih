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

const GAME = path.join(__dirname, '..', '..', 'data', 'poe2', 'game');
let cache = null;
function gameData() {
  if (cache) return cache;
  cache = {
    bases: JSON.parse(fs.readFileSync(path.join(GAME, 'base_items.min.json'), 'utf8')),
    mods: JSON.parse(fs.readFileSync(path.join(GAME, 'mods.min.json'), 'utf8')),
    uniques: JSON.parse(fs.readFileSync(path.join(GAME, 'uniques.min.json'), 'utf8')),
    gems: JSON.parse(fs.readFileSync(path.join(GAME, 'skill_gems.min.json'), 'utf8'))
  };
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

function modText(modId, values) {
  const { mods } = gameData();
  const definition = mods[modId];
  if (!definition?.text) return '';
  let text = cleanText(definition.text);
  let index = 0;
  text = text.replace(/\((-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)\)/g, (_m, low, high) => {
    const stat = definition.stats?.[index];
    const value = stat ? values?.[stat.id] : undefined;
    index += 1;
    return value === undefined ? `(${low}-${high})` : String(value);
  });
  return text;
}

function modsCategory(item, category) {
  const lines = [];
  for (const [modId, values] of Object.entries(item?.mods?.[category] || {})) {
    const text = modText(modId, values || {});
    if (text) lines.push(text);
  }
  return lines;
}

function uniqueName(unique) {
  const { uniques } = gameData();
  return Object.values(uniques).find((entry) => entry?.visual_identity?.id === unique)?.name || '';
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
  const implicit = modsCategory(item, 'implicit');
  const body = [];
  for (const category of ['explicit', 'crafted', 'fractured', 'desecrated', 'enchant', 'rune']) {
    body.push(...modsCategory(item, category));
  }
  const lines = [`Rarity: ${rarity}`, name, baseName];
  if (Number.isFinite(Number(item.ilvl))) lines.push(`Item Level: ${Number(item.ilvl)}`);
  if (Number.isFinite(Number(item.quality)) && Number(item.quality) > 0) {
    lines.push(`Quality: ${Number(item.quality)}`);
  }
  lines.push(`Implicits: ${implicit.length}`, ...implicit, ...body);
  return lines.join('\n');
}

function decodeHistory(history) {
  const set = new Set();
  for (const operation of Array.isArray(history) ? history : []) {
    if (typeof operation === 'number') set.add(operation);
    else if (Array.isArray(operation?.add)) for (const id of operation.add) set.add(id);
    else if (Array.isArray(operation?.remove)) for (const id of operation.remove) set.delete(id);
    else if (operation?.id !== undefined) set.add(operation.id);
  }
  return [...set];
}

function gemName(id) {
  const { gems } = gameData();
  return gems[id]?.base_item?.display_name || String(id || 'Gem').split('/').pop().replace(/^(?:SkillGem|SupportGem)/, '');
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
  const skillSets = [];
  const specs = [];
  let seq = 0;

  profiles.forEach((profileData, index) => {
    const setNumber = index + 1;
    const title = titleName(profileData, index);
    const equipment = profileData.equipment?.variants?.[profileData.equipment.active ?? 0]
      || profileData.equipment?.variants?.[0] || { items: {} };
    const slots = [];
    for (const [slotKey, itemId] of Object.entries(equipment.items || {})) {
      const text = itemText(raw.items?.[String(itemId)]);
      if (!text) continue;
      const id = `mr${seq += 1}`;
      items.push(`    <Item id="${id}">${xml(text)}</Item>`);
      slots.push(`      <Slot name="${xml(slotName(slotKey))}" itemId="${id}" />`);
    }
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
    const nodes = decodeHistory(passives.history)
      .map((id) => Number(meta.passiveIds?.[id] ?? id))
      .filter((id, nodeIndex, all) => Number.isFinite(id) && all.indexOf(id) === nodeIndex);
    specs.push(
      `    <Spec title="${xml(title)}" treeVersion="${xml(meta.treeVersion || '1_0')}" classId="${xml(identity.classId || '')}" nodes="${nodes.join(',')}">\n      <URL></URL>\n    </Spec>`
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
  return { xml: xmlString, activeIndex, notes, name: String(profile?.name || '') };
}

module.exports = { convertMaxrollPlanner, decodeHistory, itemText, guideNotes };
