'use strict';

/**
 * Build the compact gem metadata shipped for Builds' hover panel:
 * name, colour, type, tags, description, icon and the Uncut Support Gem tier.
 *
 * Sources are the ignored local data snapshots (PoB Gems/Skills for PoE2 and
 * RePoE skill_gems/skills for PoE1) plus the tracked icon manifests. Run:
 *   node scripts/build-gem-info-manifest.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const lower = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');

function cleanLine(value) {
  return String(value || '')
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\r/g, '')
    .replace(/\u00a0/g, ' ')
    .trim();
}

function cleanDescription(value) {
  return cleanLine(value).replace(/\n{3,}/g, '\n\n').slice(0, 1800);
}

function words(value) {
  return cleanLine(value)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

const colors = { r: 'str', g: 'dex', b: 'int', w: 'white' };
const sortObject = (value) =>
  Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));

function writeManifest(game, gems) {
  const out = path.join(root, 'data', game, 'gem-info.json');
  fs.writeFileSync(out, `${JSON.stringify(sortObject(gems))}\n`, 'utf8');
  console.log(`wrote ${path.relative(root, out)} (${Object.keys(gems).length} gems)`);
}

/* ------------------------------ PoE2 ------------------------------ */
{
  const gemData = read('.tools/poe2-pob-1.0/Gems.json');
  const gameGems = new Map();
  for (const entry of Object.values(read('data/poe2/game/skill_gems.json'))) {
    const id = entry?.base_item?.id;
    if (id) gameGems.set(id, entry);
  }
  const skillDescriptions = new Map();
  const skillsDir = path.join(root, '.tools', 'poe2-pob-1.0', 'Skills');
  for (const name of fs.readdirSync(skillsDir)) {
    if (!name.endsWith('.min.json')) continue;
    const data = JSON.parse(fs.readFileSync(path.join(skillsDir, name), 'utf8'));
    for (const [id, skill] of Object.entries(data)) {
      if (skill?.description) skillDescriptions.set(id, skill.description);
    }
  }
  const highres = read('data/poe2/highres-icons.json');
  const lowres = read('data/poe2/base-icons.json');
  const result = {};
  for (const [gemId, entry] of Object.entries(gemData)) {
    const gameEntry = gameGems.get(entry.gameId);
    const support = /^support/i.test(entry.gemType || '');
    let description = '';
    for (const effectId of [
      entry.grantedEffectId,
      entry.additionalGrantedEffectId1,
      ...(gameEntry?.grants_skills || [])
    ]) {
      if (effectId && skillDescriptions.get(effectId)) {
        description = skillDescriptions.get(effectId);
        break;
      }
    }
    if (!description) description = gameEntry?.support_text || gameEntry?.description || '';
    if (!description) {
      const grant = (gameEntry?.grants_skills || []).find((id) => skillDescriptions.get(id));
      if (grant) description = skillDescriptions.get(grant);
    }
    const key = lower(entry.name);
    const icon = highres.base?.[key] || lowres.base?.[key] || '';
    result[gemId] = {
      name: cleanLine(entry.name),
      type: support ? 'support' : /meta/i.test(entry.gemType || '') ? 'meta' : 'active',
      color: colors[gameEntry?.color] || '',
      tier: Number(entry.Tier) || 0,
      tags: words(entry.tagString),
      description: cleanDescription(description || gameEntry?.support_text || ''),
      icon
    };
    if (support && Number(entry.Tier) > 0) {
      result[gemId].uncutText = `Uncut Support Gem · Level ${Number(entry.Tier)} or higher`;
    }
    if (Number(entry.naturalMaxLevel) > 0) result[gemId].maxLevel = Number(entry.naturalMaxLevel);
  }
  writeManifest('poe2', result);
}

/* ------------------------------ PoE1 ------------------------------ */
{
  const skillGems = read('.tools/poe1-data-current/skill_gems.min.json');
  const skills = read('.tools/poe1-data-current/skills.min.json');
  const icons = read('data/poe1/base-icons.json');
  const result = {};
  for (const entry of Object.values(skillGems)) {
    const gemId = entry?.base_item?.id;
    const name = cleanLine(entry?.base_item?.display_name);
    if (!gemId || !name) continue;
    const support = /^support$/i.test(entry.gem_type || '');
    let description = '';
    if (support) {
      description = entry.support_text || '';
      if (!description && entry.gem_effect_id) description = skills[entry.gem_effect_id]?.description || '';
    }
    if (!description) {
      for (const skillId of entry.grants_skills || []) {
        const candidate = skills[skillId]?.active_skill?.description;
        if (candidate) {
          description = candidate;
          break;
        }
      }
    }
    const tagList = (Array.isArray(entry.tags) ? entry.tags : [])
      .map((tag) => cleanLine(tag))
      .filter(
        (tag) =>
          tag &&
          !['strength', 'dexterity', 'intelligence', 'grants_active_skill', 'awakened'].includes(
            tag.toLowerCase()
          )
      )
      .map((tag) => tag.replace(/\b\w/g, (letter) => letter.toUpperCase()));
    result[gemId] = {
      name,
      type: support ? 'support' : 'active',
      color: colors[entry.color] || '',
      tags: tagList,
      description: cleanDescription(description),
      icon: icons.base?.[lower(name)] || icons.base?.[name] || '',
      ...(entry.max_level ? { maxLevel: Number(entry.max_level) } : {})
    };
  }
  writeManifest('poe1', result);
}
