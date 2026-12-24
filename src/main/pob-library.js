'use strict';

/**
 * Read-only discovery of Path of Building's saved build library.
 *
 * PoB keeps installed builds under Documents\Path of Building\Builds (PoE1)
 * or Documents\Path of Building (PoE2)\Builds. A portable / relocated setup
 * can point somewhere else: Settings.xml stores <Misc buildPath="..."> and a
 * portable build keeps Settings.xml + Builds next to Path of Building.exe.
 * Nyxih only reads .xml files from a resolved library folder; it never writes
 * to PoB's files.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const USER_FOLDERS = [
  { folder: 'Path of Building (PoE2)', game: 'poe2', label: 'Path of Building (PoE2)' },
  { folder: 'Path of Building', game: 'poe1', label: 'Path of Building' },
  { folder: 'Path of Building Community', game: 'poe1', label: 'Path of Building Community' },
  { folder: 'Path of Building Community (PoE2)', game: 'poe2', label: 'Path of Building Community (PoE2)' }
];
const MANUAL_FILE = 'pob-library.json';
const MAX_BUILD_BYTES = 8 * 1024 * 1024;
const MAX_FILES = 2500;
const lastBuilds = new Map();

function exists(target) {
  try {
    return Boolean(target) && fs.existsSync(target);
  } catch {
    return false;
  }
}

function isDirectory(target) {
  try {
    return Boolean(target) && fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

function decodeXmlAttribute(value) {
  return String(value || '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number(decimal)));
}

/** Read <Misc buildPath="..."> from PoB's Settings.xml; empty when absent. */
function settingsBuildPath(settingsFile) {
  try {
    const text = fs.readFileSync(settingsFile, 'utf8');
    const misc = /<Misc\b[^>]*>/i.exec(text)?.[0] || '';
    const match = /\bbuildPath\s*=\s*(["'])(.*?)\1/i.exec(misc);
    return match ? decodeXmlAttribute(match[2]).trim() : '';
  } catch {
    return '';
  }
}

function gameFromPath(value) {
  return /(?:poe\s*2|poe2|\(PoE2\))/i.test(String(value || '')) ? 'poe2' : 'poe1';
}

function labelFromExe(exePath) {
  const dir = path.basename(path.dirname(exePath));
  if (/poe\s*2|poe2/i.test(exePath)) return 'Path of Building (PoE2)';
  return /path of building/i.test(dir) ? dir : 'Path of Building';
}

function manualPaths(userDataDir) {
  try {
    const value = JSON.parse(fs.readFileSync(path.join(userDataDir, MANUAL_FILE), 'utf8'));
    return Array.isArray(value.exePaths) ? value.exePaths.filter((entry) => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

function manualBuildPaths(userDataDir) {
  try {
    const value = JSON.parse(fs.readFileSync(path.join(userDataDir, MANUAL_FILE), 'utf8'));
    return Array.isArray(value.buildPaths) ? value.buildPaths.filter((entry) => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

function writeManualLibrary(userDataDir, exePaths, buildPaths) {
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(
      path.join(userDataDir, MANUAL_FILE),
      JSON.stringify({ exePaths, buildPaths }, null, 2),
      'utf8'
    );
  } catch {
    /* locating a PoB library is best-effort */
  }
}

function rememberManualExe(userDataDir, exePath) {
  const current = manualPaths(userDataDir);
  const next = [exePath, ...current.filter((entry) => entry.toLowerCase() !== exePath.toLowerCase())].slice(0, 8);
  writeManualLibrary(userDataDir, next, manualBuildPaths(userDataDir));
  return next;
}

function rememberManualBuildPath(userDataDir, folderPath) {
  const current = manualBuildPaths(userDataDir);
  const next = [folderPath, ...current.filter((entry) => entry.toLowerCase() !== folderPath.toLowerCase())].slice(0, 8);
  writeManualLibrary(userDataDir, manualPaths(userDataDir), next);
  return next;
}

function candidateExePaths({ localAppDataDir, appDataDir, programDirs = [], manual = [] }) {
  const paths = [...manual];
  const add = (base, rest) => {
    if (!base) return;
    paths.push(path.join(base, ...rest));
  };
  const exeNames = ['Path of Building.exe', 'PathOfBuilding.exe', 'Path of Building-PoE2.exe'];
  for (const root of [localAppDataDir]) {
    if (!root) continue;
    for (const folder of [
      'Programs\\Path of Building Community (PoE2)',
      'Programs\\Path of Building Community',
      'Programs\\Path of Building',
      'Programs\\Path of Building (PoE2)',
      'Path of Building Community (PoE2)',
      'Path of Building Community',
      'Path of Building',
      'Path of Building (PoE2)'
    ]) {
      for (const exeName of exeNames) add(root, [folder, exeName]);
    }
  }
  if (appDataDir) {
    for (const folder of [
      'Path of Building Community (PoE2)',
      'Path of Building Community',
      'Path of Building',
      'Path of Building (PoE2)'
    ]) {
      for (const exeName of exeNames) add(appDataDir, [folder, exeName]);
    }
  }
  for (const root of programDirs) {
    if (!root) continue;
    for (const folder of [
      'Path of Building Community (PoE2)',
      'Path of Building Community',
      'Path of Building',
      'Path of Building (PoE2)'
    ]) {
      for (const exeName of exeNames) add(root, [folder, exeName]);
    }
  }
  return [...new Set(paths.map((value) => path.resolve(value)))];
}

function runningPobExePaths() {
  return new Promise((resolve) => {
    const script =
      "$ErrorActionPreference='SilentlyContinue'; Get-Process | Where-Object { $_.Path -and ($_.Path -match 'Path of Building|PathOfBuilding') } | Select-Object -ExpandProperty Path -Unique";
    try {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script],
        { timeout: 3500, windowsHide: true, maxBuffer: 64 * 1024 },
        (error, stdout) => {
          if (error || !stdout) return resolve([]);
          resolve(
            String(stdout)
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter((line) => line.toLowerCase().endsWith('.exe') && exists(line))
          );
        }
      );
    } catch {
      resolve([]);
    }
  });
}

function walkBuildFiles(root) {
  const files = [];
  const queue = [{ dir: root, depth: 0 }];
  while (queue.length && files.length < MAX_FILES) {
    const { dir, depth } = queue.shift();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name.startsWith('~~')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth < 10) queue.push({ dir: full, depth: depth + 1 });
      } else if (entry.isFile() && /\.xml$/i.test(entry.name)) {
        let stat;
        try {
          stat = fs.statSync(full);
        } catch {
          continue;
        }
        if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_BUILD_BYTES) continue;
        files.push({ path: full, size: stat.size, modifiedAt: stat.mtimeMs });
        if (files.length >= MAX_FILES) break;
      }
    }
  }
  return files;
}

function addUserDir(map, dir, game, label, exePath = '') {
  if (!dir) return;
  let resolved;
  try {
    resolved = path.resolve(dir);
  } catch {
    return;
  }
  if (!isDirectory(resolved)) return;
  const key = resolved.toLowerCase();
  const current = map.get(key);
  if (!current) {
    map.set(key, { dir: resolved, game, label, exePath });
  } else if (exePath && !current.exePath) {
    current.exePath = exePath;
  }
}

/**
 * @param {{documentsDir?:string, localAppDataDir?:string, appDataDir?:string, userDataDir?:string,
 *   programDirs?:string[], manualExePaths?:string[], runningExePaths?:string[],
 *   manualBuildPaths?:string[], includeManual?:boolean, detectRunning?:boolean}} options
 */
async function scanPobLibrary(options = {}) {
  const {
    documentsDir = '',
    localAppDataDir = '',
    appDataDir = '',
    userDataDir = '',
    programDirs = [],
    manualExePaths: suppliedManual = [],
    runningExePaths: suppliedRunning = [],
    manualBuildPaths: suppliedManualFolders = [],
    includeManual = true,
    detectRunning = false
  } = options;
  const manualFileRoot = userDataDir || appDataDir;
  const manual = [
    ...new Set([...suppliedManual, ...(includeManual ? manualPaths(manualFileRoot || '') : [])])
  ];
  const manualFolders = [
    ...new Set([...suppliedManualFolders, ...(includeManual ? manualBuildPaths(manualFileRoot || '') : [])])
  ];
  const running = [...new Set([...suppliedRunning, ...(detectRunning ? await runningPobExePaths() : [])])];
  const exeCandidates = candidateExePaths({
    localAppDataDir,
    appDataDir,
    programDirs,
    manual: [...manual, ...running]
  });
  const exePaths = exeCandidates.filter((candidate) => exists(candidate));
  const dirs = new Map();

  if (documentsDir) {
    for (const definition of USER_FOLDERS) {
      addUserDir(dirs, path.join(documentsDir, definition.folder), definition.game, definition.label);
    }
  }
  for (const exePath of exePaths) {
    const exeDir = path.dirname(exePath);
    if (isDirectory(path.join(exeDir, 'Builds')) || exists(path.join(exeDir, 'Settings.xml'))) {
      addUserDir(dirs, exeDir, gameFromPath(exePath), labelFromExe(exePath), exePath);
    }
  }

  const sources = [];
  const builds = [];
  lastBuilds.clear();
  const seenBuilds = new Set();
  for (const info of dirs.values()) {
    const settingsFile = path.join(info.dir, 'Settings.xml');
    let buildPath = settingsBuildPath(settingsFile);
    if (buildPath) {
      buildPath = path.isAbsolute(buildPath) ? path.resolve(buildPath) : path.resolve(info.dir, buildPath);
    } else {
      buildPath = path.join(info.dir, 'Builds');
    }
    if (!isDirectory(buildPath)) continue;
    const sourceId = buildPath.toLowerCase();
    const files = walkBuildFiles(buildPath);
    const source = {
      id: sourceId,
      label: info.label,
      game: info.game,
      userDir: info.dir,
      buildPath,
      exePath: info.exePath || '',
      settingsFile: exists(settingsFile) ? settingsFile : '',
      buildCount: files.length
    };
    sources.push(source);
    for (const file of files) {
      const id = file.path;
      if (seenBuilds.has(id)) continue;
      seenBuilds.add(id);
      let relative = path.relative(buildPath, file.path).replace(/\\/g, '/').replace(/\.xml$/i, '');
      if (!relative) relative = path.basename(file.path, path.extname(file.path));
      const build = {
        id,
        path: file.path,
        sourceId,
        sourceLabel: info.label,
        game: info.game,
        label: relative,
        fileName: path.basename(file.path),
        modifiedAt: file.modifiedAt,
        size: file.size
      };
      builds.push(build);
      lastBuilds.set(id, build);
    }
  }
  for (const folder of manualFolders) {
    if (!isDirectory(folder)) continue;
    const buildPath = path.resolve(folder);
    const sourceId = buildPath.toLowerCase();
    if (sources.some((source) => source.id === sourceId)) continue;
    const files = walkBuildFiles(buildPath);
    const source = {
      id: sourceId,
      label: 'Selected builds folder',
      game: gameFromPath(buildPath),
      userDir: path.dirname(buildPath),
      buildPath,
      exePath: '',
      settingsFile: '',
      buildCount: files.length,
      manual: true
    };
    sources.push(source);
    for (const file of files) {
      if (seenBuilds.has(file.path)) continue;
      seenBuilds.add(file.path);
      let relative = path.relative(buildPath, file.path).replace(/\\/g, '/').replace(/\.xml$/i, '');
      if (!relative) relative = path.basename(file.path, path.extname(file.path));
      const build = {
        id: file.path,
        path: file.path,
        sourceId,
        sourceLabel: source.label,
        game: source.game,
        label: relative,
        fileName: path.basename(file.path),
        modifiedAt: file.modifiedAt,
        size: file.size
      };
      builds.push(build);
      lastBuilds.set(build.id, build);
    }
  }
  builds.sort((left, right) => right.modifiedAt - left.modifiedAt || left.label.localeCompare(right.label));
  sources.sort((left, right) => right.buildCount - left.buildCount || left.label.localeCompare(right.label));
  return { ok: true, sources, builds, exePaths, scannedAt: Date.now() };
}

function readPobLibraryBuild(id) {
  const build = lastBuilds.get(String(id || ''));
  if (!build) return { ok: false, message: 'That saved Path of Building file was not in the latest library scan. Refresh the list and try again.' };
  try {
    const stat = fs.statSync(build.path);
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_BUILD_BYTES) {
      return { ok: false, message: 'That saved build file is empty or too large to read.' };
    }
    const xml = fs.readFileSync(build.path, 'utf8');
    return {
      ok: true,
      id: build.id,
      xml,
      path: build.path,
      label: build.label,
      game: build.game,
      modifiedAt: build.modifiedAt,
      sourceId: build.sourceId
    };
  } catch (error) {
    return { ok: false, message: error?.message || 'That saved build file could not be read.' };
  }
}

module.exports = {
  scanPobLibrary,
  readPobLibraryBuild,
  settingsBuildPath,
  rememberManualExe,
  rememberManualBuildPath,
  manualBuildPaths,
  manualPaths
};
