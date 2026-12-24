'use strict';

/**
 * Convert Path of Building Community's PoE1 TreeData sprite atlas into
 * the compact art manifest used by the GGG-style canvas, and copy the needed
 * official GGG art sheets into src/renderer/assets/tree-poe1/.
 *
 * PoB is installed in the user's AppData; run:
 *   node scripts/build-poe1-tree-art-manifest.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = path.join(import.meta.dirname, '..');
const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const pobRoot = path.join(appData, 'Path of Building Community', 'TreeData');
const version = process.argv[2] || '3_29';
const srcDir = path.join(pobRoot, version);
const outDir = path.join(root, 'src', 'renderer', 'assets', 'tree-poe1');
const spritesFile = path.join(srcDir, 'sprites.lua');
if (!fs.existsSync(spritesFile)) {
  console.error(`Missing PoB1 ${version} sprites.lua at ${spritesFile}`);
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });
const text = fs.readFileSync(spritesFile, 'utf8');
const start = text.indexOf('    ["sprites"]= {');
if (start < 0) {
  console.error('Could not locate PoB1 sprites table.');
  process.exit(1);
}
const section = text.slice(start);
const groupRe = /\n        \["([^"]+)"\]= \{/g;
const groups = [];
let match;
while ((match = groupRe.exec(section))) {
  groups.push({ name: match[1], pos: match.index + match[0].length });
}
const wanted = new Set([
  'normalActive', 'normalInactive', 'notableActive', 'notableInactive',
  'keystoneActive', 'keystoneInactive', 'mastery', 'frame',
  'groupBackground', 'startNode', 'ascendancy', 'background',
  'masteryConnected', 'masteryActiveSelected', 'masteryInactive', 'masteryActiveEffect',
  'tattooActiveEffect', 'jewel', 'line', 'jewelRadius'
]);
const sheets = {};
const copied = new Set();
for (let i = 0; i < groups.length; i += 1) {
  const group = groups[i];
  if (!wanted.has(group.name) && !/bloodline/i.test(group.name)) continue;
  const chunk = section.slice(group.pos, i + 1 < groups.length ? groups[i + 1].pos : section.length);
  const filename = (chunk.match(/\["filename"\]=\s*"([^"]+)"/) || [])[1] || '';
  const width = Number((chunk.match(/\["w"\]=\s*(\d+)/) || [])[1]);
  const height = Number((chunk.match(/\["h"\]=\s*(\d+)/) || [])[1]);
  const file = filename.split('/').pop().split('?')[0];
  if (!file || !fs.existsSync(path.join(srcDir, file))) {
    console.error(`Missing PoB1 art file for ${group.name}: ${file}`);
    process.exit(1);
  }
  if (!copied.has(file)) {
    fs.copyFileSync(path.join(srcDir, file), path.join(outDir, file));
    copied.add(file);
  }
  const sprites = {};
  const coordsRe = /\n                \["((?:[^"\\]|\\.)+)"\]= \{\s*\["x"\]= ([\d.-]+),\s*\["y"\]= ([\d.-]+),\s*\["w"\]= ([\d.-]+),\s*\["h"\]= ([\d.-]+)/g;
  let entry;
  while ((entry = coordsRe.exec(chunk))) {
    sprites[entry[1]] = [Number(entry[2]), Number(entry[3]), Number(entry[4]), Number(entry[5])];
  }
  sheets[group.name] = { file, width, height, sprites };
}

// Class illustration files live in the TreeData root (not the version folder).
const classBackgrounds = {
  marauder: { file: 'BackgroundStr.png', key: 'BackgroundStr', x: -2750, y: 1600 },
  ranger: { file: 'BackgroundDex.png', key: 'BackgroundDex', x: 2550, y: 1600 },
  witch: { file: 'BackgroundInt.png', key: 'BackgroundInt', x: -250, y: -2200 },
  duelist: { file: 'BackgroundStrDex.png', key: 'BackgroundStrDex', x: -150, y: 2350 },
  templar: { file: 'BackgroundStrInt.png', key: 'BackgroundStrInt', x: -2100, y: -1500 },
  shadow: { file: 'BackgroundDexInt.png', key: 'BackgroundDexInt', x: 2350, y: -1950 }
};
for (const definition of Object.values(classBackgrounds)) {
  const source = path.join(pobRoot, definition.file);
  if (!fs.existsSync(source)) {
    console.error(`Missing class illustration ${source}`);
    process.exit(1);
  }
  fs.copyFileSync(source, path.join(outDir, definition.file));
}

// PoB's BuildArc/BuildConnector read these individual legacy connector
// images from self.assets (loaded from TreeData/3_19/Assets.lua and cached
// in the TreeData root). The 3_29 `line-3.png` atlas is a different,
// multi-arc design that PoB does not use for these quads. Keep the exact
// legacy single-arc images and their actual pixel sizes.
function pngDimensions(file) {
  const header = fs.readFileSync(file);
  if (header.toString('ascii', 1, 4) !== 'PNG') throw new Error(`Not a PNG: ${file}`);
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}
const legacyConnectors = {};
for (const state of ['Normal', 'Intermediate', 'Active']) {
  for (const type of ['LineConnector', ...Array.from({ length: 6 }, (_, i) => `Orbit${i + 1}`)]) {
    const name = type + state;
    const source = path.join(pobRoot, `${name}.png`);
    if (!fs.existsSync(source)) {
      console.error(`Missing PoB1 legacy connector ${source}`);
      process.exit(1);
    }
    const file = `${name}.png`;
    fs.copyFileSync(source, path.join(outDir, file));
    legacyConnectors[name] = { file, ...pngDimensions(source) };
  }
}

// PoB's allocated-jewel radius rings (blue annuli) are the animated
// Shaded*Ring images from its Assets folder. They are not in the 3_29
// jewel-radius atlas that GGG uses for the in-game hover ring.
const jewelRings = {};
for (const name of ['ShadedOuterRing', 'ShadedOuterRingFlipped', 'ShadedInnerRing', 'ShadedInnerRingFlipped']) {
  const source = path.join(pobRoot, '..', 'Assets', `${name}.png`);
  if (!fs.existsSync(source)) {
    console.error(`Missing PoB1 jewel ring ${source}`);
    process.exit(1);
  }
  const file = `${name}.png`;
  fs.copyFileSync(source, path.join(outDir, file));
  jewelRings[name] = file;
}

// PoB's alternate_ascendancies title -> id aliases (e.g. "Chaos Bloodline"
// -> "Trialmaster"); normal ascendancy ids are already their own sprite keys.
const treeLua = fs.readFileSync(path.join(srcDir, 'tree.lua'), 'utf8');
const altStart = treeLua.indexOf('\n    ["alternate_ascendancies"]= {');
const altChunk = altStart >= 0 ? treeLua.slice(altStart, altStart + 30000) : '';
const ascendancyAliases = {};
for (const item of altChunk.matchAll(/\["id"\]= "([^"]+)",\s*\["name"\]= "([^"]+)"/g)) {
  ascendancyAliases[item[2]] = item[1];
}
const manifest = {
  source: `Path of Building Community TreeData ${version} (GGG PoE1 official art)`,
  sheets,
  legacyConnectors,
  jewelRings,
  classBackgrounds,
  ascendancyAliases
};
const out = path.join(root, 'data', 'poe1', 'tree-art.json');
fs.writeFileSync(out, `${JSON.stringify(manifest)}\n`, 'utf8');
console.log(
  `wrote ${path.relative(root, out)} (${Object.entries(sheets).map(([name, sheet]) => `${name}:${Object.keys(sheet.sprites).length}`).join(', ')}; ${copied.size} art files + ${Object.keys(classBackgrounds).length} class backgrounds, ${Math.round(fs.statSync(out).size / 1024)} KiB)`
);
