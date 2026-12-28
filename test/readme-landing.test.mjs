import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

test('README stays a short user-facing overview with the full feature set', () => {
  assert.ok(readme.split('\n').length <= 140, 'README keeps to a readable landing-page length');
  assert.ok(Buffer.byteLength(readme) < 12000, 'README stays below 12 KB');
  assert.equal((readme.match(/^## Status:/gm) || []).length, 1, 'release history lives in the changelog, not the README');
  for (const heading of ['What Nyxih does', 'Install on Windows', 'Privacy and safety', 'Verify your download', 'Licence, credits & safety']) {
    assert.match(readme, new RegExp(`^## ${heading}$`, 'm'), heading);
  }
  for (const feature of ['Price Check', 'Trade Search', 'Builds', 'Atlas Planner', 'Campaign Companion', 'War Atlas', 'Services', 'Compare', 'Market Info', 'themes', 'hotkeys']) {
    assert.match(readme, new RegExp(feature, 'i'), feature);
  }
});

test('README leads with privacy, safety and GitHub provenance', () => {
  assert.match(readme, /No telemetry\. No ads\. No Nyxih account or email required\./);
  assert.match(readme, /No game-memory reading, code injection, packet capture or automated gameplay\./);
  assert.match(readme, /`Client\.txt`/);
  assert.match(readme, /OCR locally/);
  assert.match(readme, /No GGG password is requested or stored\./);
  assert.match(readme, /No GGG cookies or session are sent to Nyxih Services\./);
  assert.match(readme, /%APPDATA%\\Nyxih/);
  assert.match(readme, /Documents\\Nyxih/);
  assert.match(readme, /GitHub artifact attestations/);
  assert.match(readme, /gh attestation verify \.\\Nyxih-1\.0\.1307-setup\.exe --repo Kyro-Sohlen\/nyxih/);
  assert.match(readme, /unsigned/i);
});

test('README relative links and images point to files that exist', () => {
  const targets = [
    ...[...readme.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]),
    ...[...readme.matchAll(/<img[^>]+src="([^"]+)"/g)].map((match) => match[1])
  ].filter((target) => !/^(?:https?:|mailto:|#)/.test(target));
  assert.ok(targets.length >= 10);
  for (const target of targets) {
    assert.ok(fs.existsSync(path.resolve(root, target)), `README link exists: ${target}`);
  }
});
