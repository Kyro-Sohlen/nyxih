import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Alternate normalized game-data source: repoe-fork/poe2. Prefer a direct
// client export (`scripts/export-poe2-game-data.ps1`, which records the Steam
// build id and the exact client version) when freshness matters. This script
// now:
//  - honours an output directory (arg or POE2_GAME_DATA_DIR) instead of always
//    overwriting data/poe2/game,
//  - fetches every file the PoE2 matrix build needs (including skill_gems and
//    unique_details) and the .min copies used by the audits,
//  - records source commit, version and per-file hashes in meta.json.
const REPO = 'repoe-fork/poe2';
const OUT = path.resolve(process.argv[2] || process.env.POE2_GAME_DATA_DIR || 'data/poe2/game');
const MODULES = ['base_items', 'item_classes', 'uniques', 'mods', 'stats', 'skill_gems', 'unique_details'];
const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const headers = { 'User-Agent': 'Nyxih data build' };

fs.mkdirSync(OUT, { recursive: true });
const meta = {
  source: REPO,
  sourceCommit: null,
  commitDate: null,
  downloaded: new Date().toISOString(),
  method: 'repoe-fork/poe2 raw JSON (normalized community export)',
  files: []
};

try {
  const commits = await fetch(`https://api.github.com/repos/${REPO}/commits?per_page=1`, { headers }).then((response) => response.json());
  meta.sourceCommit = commits?.[0]?.sha || null;
  meta.commitDate = commits?.[0]?.commit?.committer?.date || null;
} catch {
  /* provenance is best effort */
}

for (const module of MODULES) {
  for (const suffix of ['.json', '.min.json']) {
    const file = `${module}${suffix}`;
    const url = `https://raw.githubusercontent.com/${REPO}/master/data/${file}`;
    const response = await fetch(url, { headers });
    if (!response.ok) {
      if (suffix === '.json') console.log('skip', file, response.status);
      continue;
    }
    const body = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(path.join(OUT, file), body);
    meta.files.push({ file, bytes: body.length, sha256: sha256(body) });
    console.log('saved', file, body.length);
  }
}

const versionResponse = await fetch(`https://raw.githubusercontent.com/${REPO}/master/exported-version.txt`, { headers });
if (versionResponse.ok) {
  meta.gameVersion = (await versionResponse.text()).trim();
  fs.writeFileSync(path.join(OUT, 'version.txt'), `${meta.gameVersion}\n`);
}
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('game version', meta.gameVersion || 'unknown', 'commit', meta.sourceCommit);
console.log('note: repoe version strings can differ from the client patch label; a direct client export records Steam build id + exact version.');
