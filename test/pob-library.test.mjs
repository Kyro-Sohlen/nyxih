import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const {
  scanPobLibrary,
  readPobLibraryBuild,
  settingsBuildPath,
  rememberManualBuildPath,
  rememberManualExe,
  manualBuildPaths
} = await import(
  '../src/main/pob-library.js'
);
const XML = '<?xml version="1.0"?><PathOfBuilding2><Build level="90" className="Monk"></Build></PathOfBuilding2>';

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-pob-library-'));
}

function put(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

test('PoB scanner discovers PoE1 and PoE2 Documents build folders and reads selected XML', async () => {
  const root = tempRoot();
  try {
    const docs = path.join(root, 'Documents');
    const poe2 = path.join(docs, 'Path of Building (PoE2)', 'Builds');
    const poe1 = path.join(docs, 'Path of Building', 'Builds');
    put(path.join(poe2, 'Endgame', 'Chaos Dagger.xml'), XML);
    put(path.join(poe2, 'Leveling.xml'), XML);
    put(path.join(poe1, 'Old Build.xml'), XML);
    const result = await scanPobLibrary({
      documentsDir: docs,
      userDataDir: path.join(root, 'userdata'),
      appDataDir: '',
      localAppDataDir: '',
      detectRunning: false,
      manualExePaths: [],
      runningExePaths: []
    });
    assert.equal(result.ok, true);
    assert.equal(result.sources.length, 2);
    assert.equal(result.builds.length, 3);
    assert.equal(result.builds.some((build) => build.label === 'Endgame/Chaos Dagger'), true);
    assert.equal(result.builds.some((build) => build.label === 'Leveling'), true);
    assert.equal(result.builds.find((build) => build.label === 'Old Build').sourceLabel, 'Path of Building');
    const build = result.builds.find((entry) => entry.label === 'Endgame/Chaos Dagger');
    const read = readPobLibraryBuild(build.id);
    assert.equal(read.ok, true);
    assert.match(read.xml, /PathOfBuilding2/);
    assert.equal(read.label, 'Endgame/Chaos Dagger');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('PoB Settings.xml buildPath override is honored', async () => {
  const root = tempRoot();
  try {
    const docs = path.join(root, 'Documents');
    const userDir = path.join(docs, 'Path of Building (PoE2)');
    const custom = path.join(root, 'portable-builds');
    put(path.join(custom, 'Custom Location.xml'), XML);
    put(
      path.join(userDir, 'Settings.xml'),
      `<PathOfBuilding2><Misc buildPath="${custom.replace(/&/g, '&amp;')}" /></PathOfBuilding2>`
    );
    const result = await scanPobLibrary({
      documentsDir: docs,
      userDataDir: path.join(root, 'userdata'),
      appDataDir: '',
      localAppDataDir: '',
      detectRunning: false,
      manualExePaths: [],
      runningExePaths: []
    });
    assert.equal(result.builds.length, 1);
    assert.equal(result.builds[0].label, 'Custom Location');
    assert.equal(result.builds[0].sourceLabel, 'Path of Building (PoE2)');
    assert.equal(result.sources[0].buildPath, path.resolve(custom));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('locating Path of Building.exe finds a portable build folder and ignores temp builds', async () => {
  const root = tempRoot();
  try {
    const portable = path.join(root, 'Programs', 'Path of Building (PoE2)');
    const exe = path.join(portable, 'Path of Building.exe');
    put(exe, 'MZ fake executable');
    put(path.join(portable, 'Builds', 'Portable Build.xml'), XML);
    put(path.join(portable, 'Builds', '~~temp~~.xml'), XML);
    const result = await scanPobLibrary({
      documentsDir: path.join(root, 'NoDocuments'),
      userDataDir: path.join(root, 'userdata'),
      appDataDir: '',
      localAppDataDir: '',
      detectRunning: false,
      manualExePaths: [exe],
      runningExePaths: []
    });
    assert.equal(result.sources.length, 1);
    assert.equal(result.sources[0].label, 'Path of Building (PoE2)');
    assert.equal(result.sources[0].exePath, exe);
    assert.equal(result.builds.length, 1);
    assert.equal(result.builds[0].label, 'Portable Build');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Settings.xml parser handles missing Misc/buildPath without throwing', () => {
  const root = tempRoot();
  try {
    const file = path.join(root, 'Settings.xml');
    put(file, '<PathOfBuilding2><Misc /></PathOfBuilding2>');
    assert.equal(settingsBuildPath(file), '');
    assert.equal(settingsBuildPath(path.join(root, 'missing.xml')), '');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('manual Builds folder is remembered, scanned directly, and excluded from Auto-detect', async () => {
  const root = tempRoot();
  try {
    const userDataDir = path.join(root, 'userdata');
    const custom = path.join(root, 'My PoB Builds');
    put(path.join(custom, 'Folder Build.xml'), XML);
    rememberManualBuildPath(userDataDir, custom);
    rememberManualExe(userDataDir, path.join(root, 'Path of Building.exe'));
    assert.deepEqual(manualBuildPaths(userDataDir), [custom]);
    const scanned = await scanPobLibrary({
      documentsDir: '',
      userDataDir,
      appDataDir: '',
      localAppDataDir: '',
      detectRunning: false,
      manualExePaths: [],
      runningExePaths: []
    });
    assert.equal(scanned.builds.some((build) => build.label === 'Folder Build'), true);
    assert.equal(scanned.sources.some((source) => source.label === 'Selected builds folder'), true);
    assert.equal(scanned.sources.some((source) => source.manual), true);
    const auto = await scanPobLibrary({
      documentsDir: '',
      userDataDir,
      appDataDir: '',
      localAppDataDir: '',
      detectRunning: false,
      includeManual: false,
      manualExePaths: [],
      runningExePaths: []
    });
    assert.equal(auto.sources.length, 0);
    assert.equal(auto.builds.length, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
