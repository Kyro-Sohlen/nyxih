import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { resolveBuildIcons } = await import('../src/main/build-icons.js');

test('Builds paper-doll icons prefer the bundled high-resolution PoE2 art', async () => {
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
    assert.equal(
      result.icons[0],
      'https://cdn.poe2db.tw/image/Art/2DItems/Armours/Helmets/Basetypes/HelmetInt08.webp'
    );
    assert.equal(
      result.icons[1],
      'https://cdn.poe2db.tw/image/Art/2DItems/Armours/BodyArmours/Uniques/ZerphisSerape.webp'
    );
    assert.equal(result.icons[2], null);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('accented unique names keep their high-resolution PoE2 art instead of the legacy low-res fallback', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-build-icons-fold-'));
  try {
    const result = await resolveBuildIcons(
      [{ rarity: 'unique', name: 'Mjölner', baseType: 'Torment Club' }],
      { game: 'poe2', league: '', cacheDir }
    );
    assert.equal(result.ok, true);
    assert.equal(
      result.icons[0],
      'https://cdn.poe2db.tw/image/Art/2DItems/Weapons/OneHandWeapons/OneHandMaces/Uniques/Mjolner.webp'
    );
    assert.equal(result.icons[0].startsWith('nyxih-icon://'), false);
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
      JSON.stringify({ icons: { 'poe1|Covens|test ring base': icon } })
    );
    const result = await resolveBuildIcons(
      [{ rarity: 'rare', name: 'Example Ring', baseType: 'Test Ring Base' }],
      { game: 'poe1', league: '', cacheDir }
    );
    assert.equal(result.icons[0], icon);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('bundled PoE1 visual identities resolve base and unique art without a Trade lookup', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-build-icons-poe1-'));
  try {
    const result = await resolveBuildIcons(
      [
        { rarity: 'rare', name: 'Sorrow Goad', baseType: 'Kinetic Wand' },
        { rarity: 'unique', name: 'The Unblinking Eye', baseType: 'Harlequin Mask' },
        { rarity: 'unique', name: 'Doppelganger Guise', baseType: 'Sadist Garb' }
      ],
      { game: 'poe1', league: '', cacheDir }
    );
    assert.equal(result.ok, true);
    assert.equal(
      result.icons[0],
      'https://web.poecdn.com/image/Art/2DItems/Weapons/OneHandWeapons/Wands/Wand3.png'
    );
    assert.equal(
      result.icons[1],
      'https://web.poecdn.com/image/Art/2DItems/Armours/Helmets/Ghostshawl.png'
    );
    assert.equal(
      result.icons[2],
      'https://web.poecdn.com/image/Art/2DItems/Armours/BodyArmours/CollectorsGarbDiff.png'
    );
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});
