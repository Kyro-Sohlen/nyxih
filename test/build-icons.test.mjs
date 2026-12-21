import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { resolveBuildIcons } = await import('../src/main/build-icons.js');

test('Builds paper-doll icons use bundled PoE2 base and unique art first', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-build-icons-'));
  try {
    const result = await resolveBuildIcons(
      [
        { rarity: 'rare', name: 'Test Helm', baseType: 'Ancestral Tiara' },
        { rarity: 'unique', name: "Zerphi's Serape", baseType: 'Reckoner Jacket' },
        { rarity: 'rare', name: 'Unknown', baseType: 'Not A Real Base' }
      ],
      { game: 'poe2', league: '', cacheDir }
    );
    assert.equal(result.ok, true);
    assert.equal(result.icons[0], 'nyxih-icon://base/ancestral-tiara.png');
    assert.equal(result.icons[1], 'nyxih-icon://base/zerphi-s-serape.png');
    assert.equal(result.icons[2], null);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('previously cached price-check art is reused by the Builds paper doll', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-build-icons-cache-'));
  try {
    const icon =
      'https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvUmluZ3MvUHJpc21hdGljUmluZyIsInciOjEsImgiOjEsInNjYWxlIjoxfV0/abc/PrismaticRing.png';
    fs.writeFileSync(
      path.join(cacheDir, 'base-icons.json'),
      JSON.stringify({ icons: { 'poe1|Covens|prismatic ring': icon } })
    );
    const result = await resolveBuildIcons(
      [{ rarity: 'rare', name: 'Example Ring', baseType: 'Prismatic Ring' }],
      { game: 'poe1', league: '', cacheDir }
    );
    assert.equal(result.icons[0], icon);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});
