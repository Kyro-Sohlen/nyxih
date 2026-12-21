'use strict';

/**
 * Build the PoE2 high-resolution paper-doll art manifest from the bundled
 * RePoE-derived game export.
 *
 * PoE2DB's public CDN serves the original 212px-class WebP item art at the
 * game visual_identity path. The legacy 32px PNGs under data/poe2/base-icons
 * remain as the offline/missing-item fallback in build-icons.js.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const baseItemsFile = path.join(root, 'data', 'poe2', 'game', 'base_items.json');
const uniquesFile = path.join(root, 'data', 'poe2', 'game', 'uniques.json');
const outFile = path.join(root, 'data', 'poe2', 'highres-icons.json');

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
    .replace(/\.dds$/i, '.webp')
    .split('/')
    .filter(Boolean)
    .map((part) => encodeURIComponent(part));
  if (!parts.length) return '';
  return `https://cdn.poe2db.tw/image/${parts.join('/')}`;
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
  source: 'RePoE/PoE2 game visual_identity.dds_file -> https://cdn.poe2db.tw/image/ Art WebP (original high-resolution icons)',
  base: sortedObject(base),
  unique: sortedObject(unique)
};
fs.writeFileSync(outFile, `${JSON.stringify(manifest)}\n`, 'utf8');
console.log(
  `wrote ${path.relative(root, outFile)} (${Object.keys(manifest.base).length} base, ${Object.keys(manifest.unique).length} unique)`
);
