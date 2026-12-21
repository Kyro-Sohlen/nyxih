'use strict';

/**
 * Build the PoE1 Builds icon manifest from the repo's RePoE-derived item data.
 *
 * PoE's legacy CDN serves item art at a stable, unhashed path derived from the
 * item's visual_identity.dds_file. We store that path mapping (not copied art)
 * for base types and unique items, then the Builds paper-doll uses the same
 * https://web.poecdn.com allow-list as the trade price list.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const baseItemsFile = path.join(root, 'data', 'poe1', 'game', 'base_items.json');
const uniquesFile = path.join(root, 'data', 'poe1', 'game', 'uniques.json');
const outFile = path.join(root, 'data', 'poe1', 'base-icons.json');

function compact(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
}

function artUrl(ddsFile) {
  if (!ddsFile) return '';
  const parts = String(ddsFile)
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\.dds$/i, '.png')
    .split('/')
    .filter(Boolean)
    .map((part) => encodeURIComponent(part));
  if (!parts.length) return '';
  return `https://web.poecdn.com/image/${parts.join('/')}`;
}

const baseItems = JSON.parse(fs.readFileSync(baseItemsFile, 'utf8'));
const uniques = JSON.parse(fs.readFileSync(uniquesFile, 'utf8'));
const base = {};
const unique = {};

for (const item of Object.values(baseItems)) {
  if (!item || !item.name || !item.visual_identity?.dds_file) continue;
  const key = compact(item.name);
  const url = artUrl(item.visual_identity.dds_file);
  if (key && url && !base[key]) base[key] = url;
}

const uniqueValues = Array.isArray(uniques) ? uniques : Object.values(uniques);
for (const item of uniqueValues) {
  if (!item || !item.name || !item.visual_identity?.dds_file) continue;
  const key = compact(item.name);
  const url = artUrl(item.visual_identity.dds_file);
  if (!key || !url) continue;
  if (!unique[key] || !item.is_alternate_art) unique[key] = url;
}

const sortedObject = (value) =>
  Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)));
const manifest = {
  source: 'RePoE visual_identity.dds_file -> web.poecdn.com legacy item image path',
  base: sortedObject(base),
  unique: sortedObject(unique)
};
fs.writeFileSync(outFile, `${JSON.stringify(manifest)}\n`, 'utf8');
console.log(
  `wrote ${path.relative(root, outFile)} (${Object.keys(manifest.base).length} base, ${Object.keys(manifest.unique).length} unique)`
);
