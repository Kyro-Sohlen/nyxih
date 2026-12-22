'use strict';

/**
 * Convert Path of Building's TreeData 1_0 sprite coordinate table into the
 * compact JSON consumed by the Builds art canvas. The actual art sheets are
 * copied next to the renderer under src/renderer/assets/tree-poe2/ (official
 * GGG tree art distributed with PoB). Run:
 *   node scripts/build-tree-art-manifest.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const treeLua = path.join(
  root,
  '.tools',
  'poe2-pob-v0.26.0',
  'src',
  'TreeData',
  '1_0',
  'tree.lua'
);
if (!fs.existsSync(treeLua)) {
  console.error('Missing PoB TreeData/1_0/tree.lua. Cannot rebuild the tree art manifest.');
  process.exit(1);
}
const text = fs.readFileSync(treeLua, 'utf8');
const start = text.indexOf('\n\tspriteCoords={');
const end = text.indexOf('\n\ttree="Default"', start);
if (start < 0 || end < 0) {
  console.error('Could not locate spriteCoords in tree.lua.');
  process.exit(1);
}
const section = text.slice(start, end);
const sheetRe = /\n\t\t(?:\["([^"]+)"\]|([A-Za-z0-9_.-]+))=\{/g;
const sheets = [];
let match;
while ((match = sheetRe.exec(section))) {
  sheets.push({ name: match[1] || match[2], start: match.index + match[0].length });
}
const dims = {
  'skills.webp': [1176, 1606],
  'frame.webp': [603, 571],
  'group-background.webp': [4000, 2000],
  'mastery-effect-active.webp': [1952, 1928],
  'background-druid.webp': [3000, 3000],
  'background-duelist.webp': [3000, 3000],
  'background-huntress.webp': [3000, 3000],
  'background-mercenary.webp': [3000, 3000],
  'background-monk.webp': [3000, 3000],
  'background-ranger.webp': [3000, 3000],
  'background-shadow.webp': [3000, 3000],
  'background-sorceress.webp': [3000, 3000],
  'background-warrior.webp': [3000, 3000],
  'background-witch.webp': [4500, 3000]
};
const skip = new Set(['background.webp']);
const outSheets = {};
const classBackgrounds = {};
for (let i = 0; i < sheets.length; i += 1) {
  const sheet = sheets[i];
  if (skip.has(sheet.name) || !dims[sheet.name]) continue;
  const nextStart = i + 1 < sheets.length ? sheets[i + 1].start : section.length;
  const chunk = section.slice(sheet.start, nextStart);
  const entries = [
    ...chunk.matchAll(
      /\n\t{3}(?:\["((?:[^"\\]|\\.)*)"\]|([A-Za-z0-9_.-]+))=\{([^}]+)\}/g
    )
  ];
  const sprites = {};
  for (const entry of entries) {
    const key = entry[1] || entry[2];
    const body = entry[3];
    const x = Number((body.match(/\bx=(-?\d+)/) || [])[1]);
    const y = Number((body.match(/\by=(-?\d+)/) || [])[1]);
    const w = Number((body.match(/\bw=(\d+)/) || [])[1]);
    const h = Number((body.match(/\bh=(\d+)/) || [])[1]);
    if ([x, y, w, h].every(Number.isFinite)) sprites[key] = [x, y, w, h];
  }
  const [width, height] = dims[sheet.name];
  if (sheet.name.startsWith('background-')) {
    const key = sheet.name.slice('background-'.length, -'.webp'.length);
    const byClass = {};
    for (const [name, rect] of Object.entries(sprites)) {
      const classKey = name.includes(':') ? name.split(':').pop() : name;
      byClass[classKey] = rect;
    }
    classBackgrounds[key] = { file: sheet.name, width, height, sprites: byClass };
    continue;
  }
  const key =
    sheet.name === 'skills.webp'
      ? 'skills'
      : sheet.name === 'frame.webp'
        ? 'frame'
        : sheet.name === 'group-background.webp'
          ? 'groupBackground'
          : 'mastery';
  outSheets[key] = { file: sheet.name, width, height, sprites };
}
const manifest = {
  source: 'Path of Building v0.26.0 TreeData/1_0 (official GGG passive tree art sheets)',
  sheets: outSheets,
  classBackgrounds
};
const out = path.join(root, 'data', 'poe2', 'tree-art.json');
fs.writeFileSync(out, `${JSON.stringify(manifest)}\n`, 'utf8');
console.log(
  `wrote ${path.relative(root, out)} (${Object.entries(outSheets)
    .map(([key, sheet]) => `${key}:${Object.keys(sheet.sprites).length}`)
    .join(', ')}, backgrounds:${Object.keys(classBackgrounds).length}, ${Math.round(fs.statSync(out).size / 1024)} KiB)`
);
