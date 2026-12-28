import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const workflow = fs.readFileSync(
  new URL('../.github/workflows/release.yml', import.meta.url),
  'utf8'
);

test('release workflow attests the built binaries after building and before publishing', () => {
  assert.match(
    workflow,
    /permissions:\s*\n\s*contents: write\s*\n\s*id-token: write\s*\n\s*attestations: write/
  );
  const build = workflow.indexOf('- name: Build portable and installer');
  const verify = workflow.indexOf('- name: Verify updater metadata');
  const attest = workflow.indexOf('- name: Attest build provenance');
  const attach = workflow.indexOf('- name: Attach to release');
  assert.ok(build >= 0 && verify > build, 'build step exists');
  assert.ok(attest > verify && attach > attest, 'attestation runs after verifying and before attaching');
  const step = workflow.slice(attest, attach);
  assert.match(step, /uses: actions\/attest@v4/);
  for (const artifact of [
    'dist/Nyxih-*-portable.exe',
    'dist/Nyxih-*-setup.exe',
    'dist/Nyxih-*-setup.exe.blockmap',
    'dist/latest.yml'
  ]) {
    assert.ok(step.includes(artifact), `attestation covers ${artifact}`);
  }
});
