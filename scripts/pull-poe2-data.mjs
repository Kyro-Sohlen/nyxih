import fs from 'node:fs';
import path from 'node:path';

// LEGACY SOURCE — guarded on purpose.
//
// This script pulls repoe-fork/pob-data's `pob-data/poe2` folder, which is now
// generated from game exports rather than Path of Building's hand-maintained
// src/Data. It has no 1.0 unique layouts (the 56 expected definitions come from
// data/poe2/unique-definitions-1.0.json) and its trade hashes are not PoB's
// authoritative hashes; overwriting data/poe2/pob with it can silently reduce
// trade-stat coverage. The supported PoB input path is the PoB-PoE2 v0.26.0
// snapshot conversion described in docs/POE2-DATA-AUDIT-2026-12-16.md.
const ALLOW = process.env.POE2_ALLOW_REPOE_PULL === '1';
if (!ALLOW) {
  console.error(
    [
      'pull-poe2-data: refusing to overwrite data/poe2/pob from repoe-fork/pob-data.',
      'That upstream is a game-derived snapshot, not Path of Building src/Data: it has no 1.0 unique layouts and is not the trade-hash source.',
      'Use the pinned PoB-PoE2 v0.26.0 snapshot (data/poe2/pob) and rebuild with:',
      '  node scripts/build-poe2-matrix-db.mjs',
      '  node scripts/audit-poe2-matrix.mjs',
      'If you really want the legacy pull, re-run with POE2_ALLOW_REPOE_PULL=1.'
    ].join('\n')
  );
  process.exit(1);
}

const REPO = 'repoe-fork/pob-data';
const ROOT = 'pob-data/poe2';
const OUT = path.resolve(process.argv[2] || process.env.POE2_POB_DATA_DIR || 'data/poe2/pob');

const treeResponse = await fetch(`https://api.github.com/repos/${REPO}/git/trees/master?recursive=1`, {
  headers: { 'User-Agent': 'Nyxih' }
});
const tree = await treeResponse.json();
const wanted = (tree.tree || []).filter((entry) => {
  if (entry.type !== 'blob' || !entry.path.startsWith(`${ROOT}/`)) return false;
  const relative = entry.path.slice(ROOT.length + 1);
  if (relative.startsWith('Bases/') || relative.startsWith('Uniques/')) return relative.endsWith('.json');
  if (relative === 'Gems.json' || relative === 'ClusterJewels.json' || relative === 'Rares.json') return true;
  return /^Mod.*\.json$/.test(relative) && relative !== 'ModCache.json';
});

fs.mkdirSync(OUT, { recursive: true });
const meta = { source: REPO, commit: null, downloaded: new Date().toISOString(), files: [] };
const commit = await fetch(`https://api.github.com/repos/${REPO}/commits?path=${ROOT}&per_page=1`, {
  headers: { 'User-Agent': 'Nyxih' }
}).then((response) => response.json());
meta.commit = commit?.[0]?.sha || null;
meta.commitDate = commit?.[0]?.commit?.committer?.date || null;

for (const entry of wanted) {
  const relative = entry.path.slice(ROOT.length + 1);
  const local = path.join(OUT, relative);
  fs.mkdirSync(path.dirname(local), { recursive: true });
  const response = await fetch(`https://raw.githubusercontent.com/${REPO}/master/${entry.path}`, {
    headers: { 'User-Agent': 'Nyxih' }
  });
  if (!response.ok) {
    console.log('skip', entry.path, response.status);
    continue;
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(local, buffer);
  meta.files.push({ file: relative, bytes: buffer.length });
  console.log('saved', relative, buffer.length);
}

fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('meta', meta.commit, meta.commitDate, meta.files.length);
