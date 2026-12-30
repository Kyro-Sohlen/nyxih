import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const store = require('../src/main/atlas-store.js');
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const tree = JSON.parse(read('data/poe2/atlas/tree.json'));

test('Atlas plans keep a league, a longer public description and a validated copied-plan provenance', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-atlas-league-'));
  try {
    const sourceId = 'ts_0123456789abcdef01234567';
    const saved = store.save(dir, {
      schema: 1,
      patch: tree.patch,
      id: 'league-plan',
      name: 'League plan',
      description: 'D'.repeat(1200),
      league: '  Conquerors of Wraeclast  ',
      nodes: [],
      choices: {},
      setup: {},
      publicSource: { id: sourceId, updatedAt: '2026-12-30T01:30:00.000Z', copiedAt: '2026-12-30T01:00:00.000Z' }
    });
    assert.equal(saved.ok, true);
    let plan = store.read(dir).plans.find((entry) => entry.id === 'league-plan');
    assert.ok(plan);
    assert.equal(plan.description.length, 1200);
    assert.equal(plan.league, 'Conquerors of Wraeclast');
    assert.deepEqual(plan.publicSource, { id: sourceId, updatedAt: '2026-12-30T01:30:00.000Z', copiedAt: '2026-12-30T01:00:00.000Z' });

    assert.equal(store.save(dir, { ...plan, description: 'E'.repeat(1201) }).ok, false, 'descriptions stop at 1200 characters');
    assert.equal(store.save(dir, { ...plan, league: 'L'.repeat(81) }).ok, false, 'league names stop at 80 characters');
    assert.equal(store.save(dir, { ...plan, id: 'invalid-source', publicSource: { id: 'not-a-public-id' } }).ok, true);
    plan = store.read(dir).plans.find((entry) => entry.id === 'invalid-source');
    assert.equal(plan.publicSource, undefined, 'untrusted provenance cannot smuggle fields into a plan');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('all in-app confirmations use the shared Nyxih-blue dialog instead of window.confirm', () => {
  const sources = [
    ['src/renderer/js/atlas.js', 'src/renderer/atlas.html'],
    ['src/renderer/js/builds.js', 'src/renderer/builds.html'],
    ['src/renderer/js/search.js', 'src/renderer/search.html']
  ];
  for (const [script, htmlFile] of sources) {
    const js = read(script);
    const html = read(htmlFile);
    assert.doesNotMatch(js, /window\.confirm\(|window\.alert\(/);
    assert.match(js, /NyxihConfirm\.showConfirmDialog\(/);
    assert.match(html, /href="\.\/styles\/confirm-dialog\.css"/);
    assert.match(html, /src="\.\/js\/confirm-dialog\.js"/);
    assert.ok(html.indexOf('confirm-dialog.js') < html.indexOf(script.replace('src/renderer/', './')), `${htmlFile}: shared dialog loads before its app script`);
  }
  const dialog = read('src/renderer/js/confirm-dialog.js');
  assert.match(dialog, /window\.NyxihConfirm = \{ showConfirmDialog \}/);
  assert.match(dialog, /document\.body\.appendChild\(dialog\)/);
  assert.match(dialog, /dialog\.showModal\(\)/);
  assert.match(dialog, /aria-labelledby/);
  const css = read('src/renderer/styles/confirm-dialog.css');
  assert.match(css, /\.nyxih-confirm-dialog\s*\{/);
  assert.match(css, /#182838/);
  assert.match(css, /#5684b1/);
  assert.match(read('src/renderer/js/atlas.js'), /title: `Delete “\$\{current\.name \|\| 'Untitled strategy'\}”\?`/);
});

test('the installer asks where to install, carries Nyxih-blue bitmap branding and the update splash is blue', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.build.nsis.oneClick, false);
  assert.equal(pkg.build.nsis.allowToChangeInstallationDirectory, true);
  assert.equal(pkg.build.nsis.installerHeader, 'build/installerHeader.bmp');
  assert.equal(pkg.build.nsis.installerSidebar, 'build/installerSidebar.bmp');
  assert.equal(pkg.build.nsis.uninstallerSidebar, 'build/installerSidebar.bmp');
  for (const [file, width, height] of [['build/installerHeader.bmp', 150, 57], ['build/installerSidebar.bmp', 164, 314]]) {
    const bitmap = fs.readFileSync(new URL(`../${file}`, import.meta.url));
    assert.equal(bitmap.toString('ascii', 0, 2), 'BM');
    assert.equal(bitmap.readInt32LE(18), width, `${file} width`);
    assert.equal(Math.abs(bitmap.readInt32LE(22)), height, `${file} height`);
  }
  const html = read('src/renderer/update.html');
  assert.match(html, /#1b3d5e/);
  assert.match(html, /#4079b0/);
  assert.match(html, /#88bfea/);
  assert.doesNotMatch(html, /#b79a68|#e0c68f/);
  assert.match(html, /Updating Nyxih/);
  assert.match(html, /window\.__updateSplash/);
});
