import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');

test('GGG policy notes reflect the documented OAuth and endpoint requirements', () => {
  const notes = read('Documentation/TOS-NOTES.md');
  assert.match(notes, /re-read 2026-12-28/);
  assert.match(notes, /public OAuth client if interacting with our APIs/);
  assert.match(notes, /only resources in the API Reference or Data\s+Exports are supported/i);
  assert.match(notes, /new OAuth application\s+registrations are currently closed/i);
  assert.match(notes, /added this \[Endgame Castles endpoint\][\s\S]{0,180}documented public endpoint/);
  assert.match(notes, /Currency Exchange[\s\S]{0,80}documented under|documented under[\s\S]{0,80}Currency Exchange/i);
  assert.match(notes, /website-session endpoints/);
  assert.match(notes, /trade website endpoints remain outside/);
  assert.doesNotMatch(notes, /website character, trade and Conquerors paths above are\s+not listed/);
});

test('public notices and security docs do not repeat stale policy claims', () => {
  const notice = read('NOTICE.md');
  const security = read('SECURITY.md');
  const warp = read('docs/WAR-ATLAS.md');
  const services = read('docs/SERVICES.md');
  assert.match(notice, /public OAuth client for API\s+applications/);
  assert.match(notice, /War Atlas and\s+Currency Exchange use documented public endpoints/);
  assert.doesNotMatch(notice, /website\/account\/Conquerors paths\s+are not in GGG's documented API/);
  assert.match(security, /No registered GGG OAuth API client/);
  assert.doesNotMatch(security, /Nyxih runs\s+no OAuth flow/);
  assert.match(warp, /GGG added it to its API Reference on\s+2026-12-18/);
  assert.doesNotMatch(warp, /not documented as a\s+stable API/);
  assert.match(services, /separate War Atlas\s+backend reads GGG's documented public Endgame Castles endpoint/);
});

test('NOTICE lists the Electron version actually locked for release', () => {
  const lock = JSON.parse(read('package-lock.json'));
  const version = lock.packages['node_modules/electron'].version;
  assert.match(read('NOTICE.md'), new RegExp(`\\| Electron \\| ${version.replaceAll('.', '\\.')} \\|`));
});
