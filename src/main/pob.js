'use strict';

/**
 * Path of Building import helpers. A PoB share code is base64url-encoded
 * zlib-compressed XML (`PathOfBuilding` or `PathOfBuilding2`). We accept a
 * code, raw XML, or a pobb.in link. No build data leaves this machine unless
 * the user explicitly opens a trade search from the viewer.
 */

const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeClass } = require('./trade/categories');
const { version: APP_VERSION } = require('../../package.json');

const MAX_CODE_LENGTH = 2_500_000;
const MAX_XML_LENGTH = 12_000_000;
const POBB_ORIGIN = 'https://pobb.in';
const LOCAL_CLASS_ALIASES = {
  TrapTool: 'Traps',
  Warstaff: 'Quarterstaves',
  TowerShield: 'Tower Shields',
  CrestShield: 'Crest Shields',
  UtilityFlask: 'Charms',
  LifeFlask: 'Life Flasks',
  ManaFlask: 'Mana Flasks',
  'Body Armour': 'Body Armours',
  Helmet: 'Helmets',
  Focus: 'Foci',
  'One Hand Mace': 'One Hand Maces',
  'Two Hand Mace': 'Two Hand Maces',
  'One Hand Sword': 'One Hand Swords',
  'Two Hand Sword': 'Two Hand Swords',
  'One Hand Axe': 'One Hand Axes',
  'Two Hand Axe': 'Two Hand Axes'
};
const baseClassMaps = new Map();

function parsePobbSlug(input) {
  let url;
  try {
    url = new URL(String(input || '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.hostname !== 'pobb.in' && url.hostname !== 'www.pobb.in') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  if (!parts.length) return null;
  if (parts[0] === 'pob' || parts[0] === 'raw') return null;
  const slug = parts[0];
  return /^[A-Za-z0-9_-]{4,64}$/.test(slug) ? slug : null;
}

function decodePobCode(code) {
  const compact = String(code || '').replace(/\s+/g, '');
  if (!compact) return { ok: false, message: 'Paste a Path of Building code or pobb.in link.' };
  if (compact.length > MAX_CODE_LENGTH) {
    return { ok: false, message: 'That Path of Building code is too large.' };
  }
  if (!/^[A-Za-z0-9_+/=-]+$/.test(compact)) {
    return { ok: false, message: 'That does not look like a Path of Building share code.' };
  }
  let bytes;
  try {
    bytes = Buffer.from(compact.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  } catch {
    return { ok: false, message: 'The share code could not be decoded.' };
  }
  if (!bytes.length) return { ok: false, message: 'The share code is empty.' };
  let inflated;
  try {
    inflated = zlib.inflateSync(bytes, { maxOutputLength: MAX_XML_LENGTH });
  } catch {
    try {
      inflated = zlib.inflateRawSync(bytes, { maxOutputLength: MAX_XML_LENGTH });
    } catch {
      return { ok: false, message: 'The share code could not be decompressed. Copy the full code and try again.' };
    }
  }
  const xml = inflated.toString('utf8').replace(/^\uFEFF/, '').trim();
  if (!xml || !/<PathOfBuilding(?:2)?[\s>]/i.test(xml)) {
    return { ok: false, message: 'Decompressed data is not a Path of Building build.' };
  }
  return { ok: true, xml };
}

async function decodePobInput(input, { fetchImpl = globalThis.fetch } = {}) {
  const text = String(input || '').trim();
  if (!text) return { ok: false, message: 'Paste a Path of Building code or pobb.in link.' };
  if (text.startsWith('<')) {
    if (!/<PathOfBuilding(?:2)?[\s>]/i.test(text)) {
      return { ok: false, message: 'That XML is not a Path of Building build.' };
    }
    if (text.length > MAX_XML_LENGTH) {
      return { ok: false, message: 'That Path of Building XML is too large.' };
    }
    return { ok: true, xml: text, source: 'xml', url: null };
  }

  const slug = parsePobbSlug(text);
  if (slug) {
    if (typeof fetchImpl !== 'function') {
      return { ok: false, message: 'This app cannot fetch pobb.in links in this environment.' };
    }
    try {
      const response = await fetchImpl(`${POBB_ORIGIN}/pob/${slug}`, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Accept: 'text/plain, */*;q=0.1',
          'User-Agent': `Nyxih/${APP_VERSION} (Path of Exile companion; +https://github.com/Kyro-Sohlen/nyxih)`
        }
      });
      if (!response || !response.ok) {
        return {
          ok: false,
          message: `pobb.in returned ${response ? response.status : 'no response'}. Check the link and try again.`
        };
      }
      const code = (await response.text()).trim();
      if (code.length > MAX_CODE_LENGTH) {
        return { ok: false, message: 'The pobb.in build is too large.' };
      }
      const decoded = decodePobCode(code);
      if (!decoded.ok) return decoded;
      return { ...decoded, source: 'pobb.in', url: `${POBB_ORIGIN}/${slug}` };
    } catch (error) {
      return { ok: false, message: `Could not fetch pobb.in: ${error?.message || 'network error'}` };
    }
  }

  const decoded = decodePobCode(text);
  if (!decoded.ok) return decoded;
  return { ...decoded, source: 'code', url: null };
}

/** A small clipboard-shaped item for the existing gem price-check pipeline. */
function gemItemText(gem = {}) {
  const name = String(gem.name || '').trim().slice(0, 120);
  if (!name) return '';
  const level = Math.max(1, Math.min(100, Number(gem.level) || 1));
  const quality = Math.max(0, Math.min(100, Number(gem.quality) || 0));
  const support = gem.support === true || /\bsupport\b/i.test(String(gem.gemId || ''));
  const lines = [
    `Item Class: ${support ? 'Support Gems' : 'Skill Gems'}`,
    'Rarity: Gem',
    name,
    '--------',
    `Level: ${level}`,
    `Quality: ${quality}`
  ];
  if (gem.corrupted) lines.push('--------', 'Corrupted');
  return lines.join('\n');
}

function itemHeader(raw) {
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
  const firstName = candidates[0] || '';
  const second = candidates[1] || '';
  const secondLooksLikeBase =
    Boolean(second) &&
    !/^\d/.test(second) &&
    !/^[+%]/.test(second) &&
    !/^(Adds|Grants|Has|You |Skills |Trigger |Allocates |Corrupted)/i.test(second) &&
    !second.includes('%') &&
    !second.includes(':');
  const needsBase = rarity === 'rare' || rarity === 'magic' || rarity === 'unique';
  return {
    rarity,
    firstName,
    baseType: needsBase ? (secondLooksLikeBase ? second : firstName) : firstName
  };
}

function baseClassMap(game) {
  const normalizedGame = game === 'poe1' ? 'poe1' : 'poe2';
  if (baseClassMaps.has(normalizedGame)) return baseClassMaps.get(normalizedGame);
  const map = new Map();
  try {
    const candidates = [
      path.join(__dirname, '..', '..', 'data', normalizedGame, 'game', 'base_items.min.json'),
      path.join(__dirname, '..', '..', 'data', normalizedGame, 'game', 'base_items.json')
    ];
    const file = candidates.find((candidate) => fs.existsSync(candidate));
    if (file) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const value of Object.values(data)) {
        if (!value || typeof value !== 'object') continue;
        const name = typeof value.name === 'string' ? value.name.toLowerCase() : '';
        const itemClass = typeof value.item_class === 'string' ? value.item_class : '';
        if (name && itemClass && !map.has(name)) map.set(name, itemClass);
      }
    }
  } catch {
    /* an uncertain class is reported to the user before any search */
  }
  baseClassMaps.set(normalizedGame, map);
  return map;
}

/**
 * PoB's item blocks omit the clipboard's "Item Class:" header. Resolve it from
 * the same local base-item database the price check already ships, then map
 * internal class names (TrapTool, Warstaff, UtilityFlask...) to trade's printed
 * class names. Returns '' when the base is unknown.
 */
function inferPobItemClass(raw, game = 'poe2') {
  const header = itemHeader(raw);
  if (!header.baseType) return '';
  const local = baseClassMap(game).get(header.baseType.toLowerCase()) || '';
  if (!local) return '';
  return LOCAL_CLASS_ALIASES[local] || normalizeClass(local);
}

/**
 * Prepare a PoB item block for the existing price-check parser. Implicits: N
 * is PoB bookkeeping, not a trade modifier. The raw item on screen/copy is not
 * modified; this only builds the text sent to the trade query pipeline.
 */
function preparePobItemText(raw, game = 'poe2') {
  const source = String(raw || '').replace(/\r/g, '').trim();
  if (!source) return { ok: false, message: 'This item has no item text.' };
  const lines = source
    .split('\n')
    .filter((line) => !/^Implicits:\s*\d+\s*$/i.test(line.trim()));
  let text = lines.join('\n');
  if (!/^Item Class:/im.test(text)) {
    const itemClass = inferPobItemClass(text, game);
    if (!itemClass) {
      return {
        ok: false,
        message: 'This item base is not in the local item database yet, so Trade Search cannot classify it.'
      };
    }
    text = `Item Class: ${itemClass}\n${text}`;
  }
  return { ok: true, text };
}

module.exports = {
  MAX_CODE_LENGTH,
  MAX_XML_LENGTH,
  parsePobbSlug,
  decodePobCode,
  decodePobInput,
  gemItemText,
  inferPobItemClass,
  preparePobItemText
};
