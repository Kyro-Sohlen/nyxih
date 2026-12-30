'use strict';

/**
 * Convert the installed Path of Building Community (PoE2) 1_0 DDS/zstd
 * textures into browser-ready WebP atlases + data/poe2/tree-art.json.
 *
 * PoB2's current assets are DDS texture arrays (skills_64/128/…, icon layer
 * per node) and thick round frame arrays (group-background_168_172 etc.).
 * Those are what make nodes round and fully cover square icon corners; the
 * old .tools/webp sprites were an older art pack and clip at the edges.
 *
 * Run: node scripts/build-poe2-pob-dds-assets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';

const root = path.join(import.meta.dirname, '..');
const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const treeDir = path.join(appData, 'Path of Building Community (PoE2)', 'TreeData', '1_0');
const treeJsonPath = path.join(treeDir, 'tree.json');
if (!fs.existsSync(treeJsonPath)) {
  console.error(`Missing installed PoB2 tree.json at ${treeJsonPath}`);
  process.exit(1);
}
const tree = JSON.parse(fs.readFileSync(treeJsonPath, 'utf8'));
const treeOptionNodes = Object.values(tree.nodes || {}).flatMap((node) =>
  Array.isArray(node.options) ? node.options : Object.values(node.options || {})
);
const ddsCoords = tree.ddsCoords || {};
const data = JSON.parse(fs.readFileSync(path.join(root, 'data', 'poe2', 'passive-tree-dots.json'), 'utf8'));
const tempDir = path.join(root, '.smoke', 'pob2dds-build');
const outDir = path.join(root, 'src', 'renderer', 'assets', 'tree-poe2');
fs.mkdirSync(tempDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

const ensureDds = (zstName) => {
  const ddsName = zstName.replace(/\.zst$/i, '');
  const dest = path.join(tempDir, ddsName);
  if (!fs.existsSync(dest)) {
    const src = path.join(treeDir, zstName);
    if (!fs.existsSync(src)) throw new Error(`Missing PoB2 asset ${zstName}`);
    const raw = zlib.zstdDecompressSync(fs.readFileSync(src));
    fs.writeFileSync(dest, raw);
  }
  return ddsName;
};

const jobs = [];
const manifest = {
  source: 'Installed Path of Building Community (PoE2) TreeData/1_0 — DDS texture arrays converted to WebP atlases (latest 10-class tree)',
  sheets: {},
  classGroups: {},
  classBackgrounds: {}
};

/* ---------- node icons: skills_64/128/168/172/176 (one 48px atlas) ---------- */
const iconMaps = Object.entries(ddsCoords).filter(([file]) => /^skills_(64|128|168|172|176)_/.test(file));
const icons = {};
const iconPaths = new Set([
  ...data.nodes.map((node) => String(node[11] || '')),
  ...Object.values(tree.nodes || {}).map((node) => String(node.icon || '')),
  ...treeOptionNodes.map((option) => String(option?.icon || ''))
]);
for (const iconPath of iconPaths) {
  if (!iconPath || icons[iconPath]) continue;
  for (const [file, map] of iconMaps) {
    const value = map[iconPath];
    if (Number.isInteger(value)) {
      icons[iconPath] = { file, layer: value - 1, crop: null };
      break;
    }
    if (Array.isArray(value)) {
      icons[iconPath] = { file, layer: value[4] - 1, crop: [value[0], value[1], value[2], value[3]] };
      break;
    }
  }
}
const iconList = Object.entries(icons);
const iconCols = Math.ceil(Math.sqrt(iconList.length));
const iconCell = 48;
const iconJob = { output: 'pob2-icons.webp', cellW: iconCell, cellH: iconCell, cols: iconCols, entries: [] };
manifest.sheets.skills = { file: 'pob2-icons.webp', width: iconCols * iconCell, height: Math.ceil(iconList.length / iconCols) * iconCell, sprites: {} };
iconList.forEach(([iconPath, info], i) => {
  ensureDds(info.file);
  const col = i % iconCols;
  const row = Math.floor(i / iconCols);
  iconJob.entries.push({ file: info.file.replace(/\.zst$/i, ''), layer: info.layer, crop: info.crop, resizeW: iconCell, resizeH: iconCell });
  manifest.sheets.skills.sprites[iconPath] = [col * iconCell, row * iconCell, iconCell, iconCell];
});
jobs.push(iconJob);

/* ---------- overlay frames: thick round node borders ---------- */
const defaults = {
  small: { alloc: 'PSSkillFrameActive', unalloc: 'PSSkillFrame' },
  notable: { alloc: 'NotableFrameAllocated', unalloc: 'NotableFrameUnallocated' },
  keystone: { alloc: 'KeystoneFrameAllocated', unalloc: 'KeystoneFrameUnallocated' },
  jewel: { alloc: 'JewelFrameAllocated', unalloc: 'JewelFrameUnallocated' }
};
const overlayNames = new Set(['PSSkillFrameActive', 'PSSkillFrame', 'NotableFrameAllocated', 'NotableFrameUnallocated', 'KeystoneFrameAllocated', 'KeystoneFrameUnallocated', 'JewelFrameAllocated', 'JewelFrameUnallocated', 'AscendancyMiddle']);
for (const n of data.nodes) {
  const ov = n[13];
  if (ov) {
    if (ov.alloc) overlayNames.add(ov.alloc);
    if (ov.unalloc) overlayNames.add(ov.unalloc);
  }
}
for (const option of treeOptionNodes) {
  for (const value of Object.values(option?.nodeOverlay || {})) {
    if (typeof value === 'string' && value) overlayNames.add(value);
  }
}
const overlayMap = new Map();
for (const name of overlayNames) {
  let found = null;
  for (const [file, map] of Object.entries(ddsCoords)) {
    const value = map[name];
    if (Array.isArray(value)) {
      found = { file, crop: [value[0], value[1], value[2], value[3]], layer: value[4] - 1 };
      break;
    }
  }
  if (found) overlayMap.set(name, found);
}
const missingOverlays = [...overlayNames].filter((name) => !overlayMap.has(name));
if (missingOverlays.length) console.warn(`WARN missing overlay sprites: ${missingOverlays.join(', ')}`);
const overlayKeys = new Map();
for (const name of [...overlayMap.keys()].sort()) {
  const info = overlayMap.get(name);
  const key = `${info.file}|${info.layer}|${info.crop.join(',')}`;
  if (!overlayKeys.has(key)) overlayKeys.set(key, { info, names: [] });
  overlayKeys.get(key).names.push(name);
}
const overlayEntries = [...overlayKeys.values()];
const overlayCell = 232;
const overlayCols = Math.ceil(Math.sqrt(overlayEntries.length));
const overlayJob = { output: 'pob2-frames.webp', cellW: overlayCell, cellH: overlayCell, cols: overlayCols, entries: [] };
manifest.sheets.frame = { file: 'pob2-frames.webp', width: overlayCols * overlayCell, height: Math.ceil(overlayEntries.length / overlayCols) * overlayCell, sprites: {} };
overlayEntries.forEach(({ info, names }, i) => {
  ensureDds(info.file);
  const col = i % overlayCols;
  const row = Math.floor(i / overlayCols);
  overlayJob.entries.push({ file: info.file.replace(/\.zst$/i, ''), layer: info.layer, crop: info.crop });
  for (const name of names) manifest.sheets.frame.sprites[name] = [col * overlayCell, row * overlayCell, info.crop[2], info.crop[3]];
});
jobs.push(overlayJob);

/* ---------- mastery only-image patterns ---------- */
const masteryFile = 'mastery-active-effect_784_776_BC7.dds.zst';
const masteryMap = ddsCoords[masteryFile] || {};
const masteryNames = [...new Set(data.nodes.map((n) => String(n[12] || '')).filter(Boolean))].filter((name) => masteryMap[name]);
const masteryCols = 9;
const masteryW = 190;
const masteryH = 188;
const masteryJob = { output: 'pob2-mastery.webp', cellW: masteryW, cellH: masteryH, cols: masteryCols, entries: [] };
manifest.sheets.mastery = { file: 'pob2-mastery.webp', width: masteryCols * masteryW, height: Math.ceil(masteryNames.length / masteryCols) * masteryH, sprites: {} };
masteryNames.sort().forEach((name, i) => {
  ensureDds(masteryFile);
  const value = masteryMap[name];
  const col = i % masteryCols;
  const row = Math.floor(i / masteryCols);
  masteryJob.entries.push({ file: masteryFile.replace(/\.zst$/i, ''), layer: value[4] - 1, crop: [value[0], value[1], value[2], value[3]], resizeW: masteryW, resizeH: masteryH });
  manifest.sheets.mastery.sprites[name] = [col * masteryW, row * masteryH, masteryW, masteryH, 380, 380];
});
jobs.push(masteryJob);

/* ---------- class + ascendancy backgrounds (per-class WebP atlases) ---------- */
const bgFile = 'ascendancy-background_1500_1500_BC7.dds.zst';
const bgMap = ddsCoords[bgFile] || {};
const bgCell = 640;
for (const cls of tree.classes || []) {
  const key = String(cls.name).toLowerCase();
  const cells = [];
  const baseName = cls.background?.image;
  if (baseName && Number.isInteger(bgMap[baseName])) cells.push({ name: baseName, layer: bgMap[baseName] - 1, role: 'Class0' });
  const ascList = [];
  for (const [i, asc] of (cls.ascendancies || []).entries()) {
    const name = asc.background?.image;
    if (!name || !Number.isInteger(bgMap[name])) continue;
    cells.push({ name, layer: bgMap[name] - 1, role: `Class${ascList.length + 1}` });
    ascList.push({ name: asc.name || asc.id, sprite: `Class${ascList.length + 1}`, x: Number(asc.background.x) || 0, y: Number(asc.background.y) || 0 });
  }
  if (!cells.length) continue;
  ensureDds(bgFile);
  const job = { output: `pob2-class-${key}.webp`, cellW: bgCell, cellH: bgCell, cols: cells.length, entries: [] };
  manifest.classBackgrounds[key] = { file: job.output, width: cells.length * bgCell, height: bgCell, sprites: {} };
  cells.forEach((cell, i) => {
    job.entries.push({ file: bgFile.replace(/\.zst$/i, ''), layer: cell.layer, crop: null, resizeW: bgCell, resizeH: bgCell });
    manifest.classBackgrounds[key].sprites[cell.role] = [i * bgCell, 0, bgCell, bgCell, 1500, 1500];
  });
  jobs.push(job);
  manifest.classGroups[key] = { name: cls.name, sprite: 'Class0', x: Number(cls.background?.x) || 0, y: Number(cls.background?.y) || 0, ascendancies: ascList };
}

/* ---------- large tree ring background ---------- */
const bgTreeFile = 'ascendancy-background_4008_4008_BC7.dds.zst';
const bgTreeMap = ddsCoords[bgTreeFile] || {};
const bgTreeCell = 1024;
const bgTreeNames = ['BGTree', 'BGTreeActive'].filter((name) => bgTreeMap[name]);
if (bgTreeNames.length) {
  ensureDds(bgTreeFile);
  const job = { output: 'pob2-bgtree.webp', cellW: bgTreeCell, cellH: bgTreeCell, cols: bgTreeNames.length, entries: [] };
  manifest.sheets.groupBackground = { file: job.output, width: bgTreeNames.length * bgTreeCell, height: bgTreeCell, sprites: {} };
  bgTreeNames.forEach((name, i) => {
    const value = bgTreeMap[name];
    job.entries.push({ file: bgTreeFile.replace(/\.zst$/i, ''), layer: value[4] - 1, crop: [value[0], value[1], value[2], value[3]], resizeW: bgTreeCell, resizeH: bgTreeCell });
    manifest.sheets.groupBackground.sprites[name] = [i * bgTreeCell, 0, bgTreeCell, bgTreeCell, 2000, 2000];
  });
  jobs.push(job);
}

/* ---------- official textured connector PNGs (line + orbit segments) ---------- */
const connectorDir = path.join(outDir, 'connectors');
fs.mkdirSync(connectorDir, { recursive: true });
manifest.connectorAssets = {};
for (const [name, value] of Object.entries(tree.assets || {})) {
  if (!/^(Character|CharacterAscendancy|CharacterPlanned)(LineConnector|Orbit\d+)(Normal|Active)$/.test(name)) continue;
  const fileName = Array.isArray(value) ? value[0] : value;
  if (!fileName) continue;
  const src = path.join(treeDir, fileName);
  if (!fs.existsSync(src)) continue;
  const destName = `connectors/${fileName}`;
  fs.copyFileSync(src, path.join(outDir, destName));
  const bytes = fs.readFileSync(src);
  manifest.connectorAssets[name] = {
    file: destName,
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20)
  };
}

const jobPath = path.join(tempDir, 'job.json');
fs.writeFileSync(jobPath, JSON.stringify({ outDir, jobs }), 'utf8');
const py = spawnSync('python', [path.join(root, 'scripts', 'pob2_dds_to_webp.py'), jobPath], { stdio: 'inherit' });
if (py.status !== 0) {
  console.error('DDS → WebP conversion failed');
  process.exit(py.status || 1);
}
const outPath = path.join(root, 'data', 'poe2', 'tree-art.json');
fs.writeFileSync(outPath, `${JSON.stringify(manifest)}\n`, 'utf8');
console.log(`wrote ${path.relative(root, outPath)}: icons ${iconList.length}, overlays ${overlayMap.size} names / ${overlayEntries.length} layers, mastery ${masteryNames.length}, class sheets ${Object.keys(manifest.classGroups).length}, jobs ${jobs.length}; ${(fs.statSync(outPath).size / 1024).toFixed(0)} KiB manifest`);
