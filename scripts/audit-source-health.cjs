'use strict';

/**
 * Source health audit.
 *
 * Guards the classes of bugs found in the window/theme pass:
 * - syntax errors
 * - renderer APIs missing from preload or IPC
 * - broken HTML asset links
 * - missing docs links
 * - duplicate function declarations
 * - hardcoded blue surface colours outside tokens
 * - theme stylesheets that contain layout declarations instead of colour tokens
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const problems = [];
const warn = (message) => problems.push(message);
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

function walk(dir, filter = () => true) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(rel, filter));
    else if (filter(rel)) out.push(rel);
  }
  return out;
}

// --- syntax ---------------------------------------------------------------
for (const file of walk('src', (name) => name.endsWith('.js'))) {
  const result = spawnSync(process.execPath, ['--check', path.join(ROOT, file)], { stdio: 'ignore' });
  if (result.status !== 0) warn(`syntax: ${file}`);
}

// --- bridge / IPC coverage ------------------------------------------------
const preload = read('src/preload/preload.js');
const exposed = new Set([...preload.matchAll(/^\s{2}([A-Za-z_$][\w$]*):/gm)].map((match) => match[1]));
const calls = new Map();
for (const file of walk('src/renderer', (name) => name.endsWith('.js') && !name.endsWith('overlay-bundles.js'))) {
  const text = read(file);
  for (const match of text.matchAll(/window\.nyxih\.([A-Za-z_$][\w$]*)/g)) {
    if (!calls.has(match[1])) calls.set(match[1], new Set());
    calls.get(match[1]).add(file);
  }
}
for (const name of calls.keys()) {
  if (!exposed.has(name)) warn(`renderer API not exposed: ${name} (${[...calls.get(name)].join(', ')})`);
}

const mainText = walk('src/main', (name) => name.endsWith('.js')).map(read).join('\n');
const invokes = new Set([...preload.matchAll(/invoke\(['"]([^'"]+)['"]/g)].map((match) => match[1]));
const sends = new Set([...preload.matchAll(/send\(['"]([^'"]+)['"]/g)].map((match) => match[1]));
const handlers = new Set([...mainText.matchAll(/ipcMain\.handle\(['"]([^'"]+)['"]/g)].map((match) => match[1]));
const listeners = new Set([...mainText.matchAll(/ipcMain\.(?:on|once)\(['"]([^'"]+)['"]/g)].map((match) => match[1]));
for (const channel of invokes) if (!handlers.has(channel)) warn(`preload invoke missing handler: ${channel}`);
for (const channel of sends) if (!listeners.has(channel)) warn(`preload send missing listener: ${channel}`);

// --- HTML assets and docs links ------------------------------------------
for (const file of walk('src/renderer', (name) => name.endsWith('.html'))) {
  const text = read(file);
  for (const match of text.matchAll(/(?:src|href)="(\.\/[^"#?]+)"/g)) {
    if (!fs.existsSync(path.join(ROOT, path.dirname(file), match[1]))) {
      warn(`missing HTML asset: ${file} -> ${match[1]}`);
    }
  }
}
const readme = read('README.md');
for (const match of readme.matchAll(/\]\((docs\/[^)]+)\)/g)) {
  if (!fs.existsSync(path.join(ROOT, match[1]))) warn(`missing docs link: ${match[1]}`);
}

// --- duplicate functions --------------------------------------------------
for (const file of walk('src', (name) => name.endsWith('.js') && !name.endsWith('overlay-bundles.js'))) {
  const names = [...read(file).matchAll(/(?:^|\n)\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)].map((match) => match[1]);
  const counts = names.reduce((map, name) => map.set(name, (map.get(name) || 0) + 1), new Map());
  for (const [name, count] of counts) if (count > 1) warn(`duplicate function ${name} in ${file}`);
}

// --- palette/theme purity -------------------------------------------------
const blueSurfaces = [
  '#090b0e', '#090a0d', '#0d1015', '#0d0f14', '#0a0c0f', '#10141a', '#080a0d',
  '#06080a', '#11141a', '#11131a', '#141920', '#16191f', '#0b0f14', '#0b0e12', '#202329'
];
for (const file of walk('src/renderer/styles', (name) => name.endsWith('.css') && !name.endsWith('/tokens.css'))) {
  const text = read(file);
  for (const colour of blueSurfaces) {
    if (text.includes(colour)) warn(`hardcoded surface colour ${colour} outside tokens: ${file}`);
  }
}
const tokens = read('src/renderer/styles/tokens.css');
const brassBlock = tokens.match(/\.theme-brass\s*\{([\s\S]*?)\}/);
if (!brassBlock) {
  warn('missing .theme-brass variable block');
} else {
  for (const declaration of brassBlock[1].split(';')) {
    const name = declaration.split(':')[0].trim();
    if (name && !name.startsWith('--')) warn(`theme block contains non-variable declaration: ${name}`);
  }
}

// --- report ---------------------------------------------------------------
if (problems.length) {
  console.error(`Source health audit found ${problems.length} issue(s):`);
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log('Source health audit passed: syntax, bridge/IPC, assets, docs, duplicate funcs and theme purity.');
