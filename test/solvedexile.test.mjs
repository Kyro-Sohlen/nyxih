import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';

const {
  decodeSolvedCode,
  parseSolvedExileUrl,
  decodePobInput
} = await import('../src/main/pob.js');
const {
  parseSolvedExileBuild,
  cleanSolvedItemText
} = await import('../src/renderer/js/solvedexile-parser.js');

function sampleBuild() {
  return {
    v: 1,
    game: 2,
    build: {
      level: 88,
      className: 'Monk',
      ascendName: 'Acolyte of Chayula',
      mainSocketGroup: 1,
      extra: { attrs: { targetVersion: '0_1' } }
    },
    trees: {
      active: 2,
      specs: [
        { title: 'Leveling', treeVersion: '1_0', nodes: [1, 2], masteries: {} },
        {
          title: 'Endgame',
          treeVersion: '1_0',
          nodes: [1, 2, 3],
          weaponSets: { 1: [1], 2: [2], 3: [3] },
          masteries: { 4: 52395 },
          sockets: [{ nodeId: 1, itemId: 1 }]
        }
      ]
    },
    items: {
      activeSet: 2,
      list: [
        {
          id: 1,
          raw: 'Rarity: RARE\nExample Helm\nJade Tiara\nItem Level: 74\nUnique ID: abc\nRune ID: Metadata/Items/SoulCores/X\nPrefix: {range:0.5}SoulInfluence\nImplicits: 1\n{enchant}{rune}{tags:defences}SoulCore +13% to Chaos Resistance\n{tags:defences}{mod:prefixes1}+10% to maximum Life'
        },
        {
          id: 2,
          raw: 'Rarity: UNIQUE\nMjölner\nTorment Club\nUnique ID: xyz\nItem Level: 79\nImplicits: 0\n+1 to Level of all Lightning Skill Gems'
        }
      ],
      sets: [
        { id: 1, title: 'Leveling', slots: [{ name: 'Weapon 1', itemId: 1 }] },
        {
          id: 2,
          title: 'Endgame',
          slots: [
            { name: 'Weapon 1', itemId: 2 },
            { name: 'Helmet', itemId: 1 },
            { name: 'Ring 1', itemId: 0 }
          ]
        }
      ]
    },
    skills: {
      activeSet: 2,
      sets: [
        {
          id: 1,
          title: 'Leveling',
          groups: [
            {
              enabled: true,
              label: '',
              gems: [
                {
                  nameSpec: 'Shrapnel Trap',
                  gemId: 'Metadata/Items/Gems/SkillGemShrapnelTrap',
                  level: 2,
                  quality: 0,
                  enabled: true
                }
              ]
            }
          ]
        },
        {
          id: 2,
          title: 'Endgame',
          groups: [
            {
              enabled: true,
              label: 'Main',
              gems: [
                {
                  nameSpec: 'Cluster Trap',
                  gemId: 'Metadata/Items/Gems/SkillGemClusterTrap',
                  level: 18,
                  quality: 20,
                  enabled: true
                },
                {
                  nameSpec: 'Brutality II',
                  gemId: 'Metadata/Items/Gems/SupportGemBrutalityTwo',
                  level: 1,
                  quality: 0,
                  enabled: true
                }
              ]
            }
          ]
        }
      ]
    }
  };
}

function sampleSummary() {
  return {
    life: 2500,
    es: 311,
    mana: 295,
    spirit: 20,
    dps: 12345,
    resFire: 75,
    resCold: 72,
    resLightning: 75,
    resChaos: -2,
    ehp: 9000,
    armour: 100,
    evasion: 200,
    level: 88,
    className: 'Acolyte of Chayula',
    ascendancy: 'Acolyte of Chayula'
  };
}

function encodeSolved(value) {
  return `SEJ1:${zlib.gzipSync(Buffer.from(JSON.stringify(value), 'utf8')).toString('base64url')}`;
}

test('SolvedExile preview hash refs and share paths resolve to handle/slug', () => {
  const userLink =
    'https://app.solvedexile.com/preview#b=captainlance9%2Fchayula-chaos-dagger-master-of-shades';
  assert.deepEqual(
    { ...parseSolvedExileUrl(userLink), url: undefined },
    {
      kind: 'vanity',
      handle: 'captainlance9',
      slug: 'chayula-chaos-dagger-master-of-shades',
      url: undefined
    }
  );
  assert.equal(parseSolvedExileUrl('https://app.solvedexile.com/u/SomeOne/Endgame').handle, 'someone');
  assert.equal(parseSolvedExileUrl('https://app.solvedexile.com/b/abc123').kind, 'short');
  assert.equal(parseSolvedExileUrl('https://example.com/preview#b=x/y'), null);
});

test('SolvedExile SEJ1 gzip JSON decodes and maps into the Builds view model', () => {
  const sample = sampleBuild();
  const code = encodeSolved(sample);
  const decoded = decodeSolvedCode(code);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.solved.build.className, 'Monk');

  const build = parseSolvedExileBuild(decoded.solved, { summary: sampleSummary() });
  assert.equal(build.game, 'poe2');
  assert.equal(build.build.className, 'Monk');
  assert.equal(build.build.ascendClassName, 'Acolyte of Chayula');
  assert.equal(build.build.level, 88);
  assert.equal(build.build.stats.Life, 2500);
  assert.equal(build.build.stats.EnergyShield, 311);
  assert.equal(build.build.stats.TotalDPS, 12345);
  assert.equal(build.build.stats.FireResist, 75);
  assert.equal(build.build.stats.EffectiveHP, 9000);
  assert.equal(build.activeItemSetId, '2');
  assert.equal(build.activeSkillSetId, '2');
  assert.equal(build.activeTreeSpecId, '2');
  assert.equal(build.itemSets[1].slots.length, 2);
  assert.equal(build.itemSets[1].slots[0].raw.includes('Mjölner'), true);
  assert.equal(build.itemSets[1].slots[0].raw.includes('Unique ID'), false);
  assert.equal(build.itemSets[1].slots[1].raw.includes('+10% to maximum Life'), true);
  assert.equal(build.itemSets[1].slots[1].raw.includes('{tags:'), false);
  assert.equal(build.skillSets[1].groups[0].gems[0].name, 'Cluster Trap');
  assert.equal(build.skillSets[1].groups[0].gems[0].quality, 20);
  assert.equal(build.skillSets[1].groups[0].gems[1].support, true);
  assert.equal(build.treeSpecs[1].nodeCount, 3);
  assert.deepEqual(build.treeSpecs[1].weaponSetNodeIds, { 1: [1], 2: [2], 3: [3] });
  assert.equal(build.treeSpecs[1].masteryCount, 1);
  assert.equal(build.treeSpecs[1].jewels.length, 1);
  assert.match(build.treeSpecs[1].jewels[0].raw, /Example Helm/);
  assert.equal(build.notes, '');
});

test('SolvedExile item annotations are stripped without losing the base or modifiers', () => {
  const cleaned = cleanSolvedItemText(
    'Rarity: UNIQUE\nKalandra\'s Touch\nRing\nUnique ID: abc\nBase ID: x\nImplicits: 0\nReflects opposite Ring\nMirrored'
  );
  assert.equal(cleaned, "Rarity: UNIQUE\nKalandra's Touch\nRing\nImplicits: 0\nReflects opposite Ring\nMirrored");
  const detailed = cleanSolvedItemText('Rarity: RARE\nBrimstone Knuckle\nSirenscale Gloves\nImplicits: 1\nBonded: test\n+32 to maximum Energy Shield');
  assert.equal(detailed.includes('Implicits: 1'), true, 'tooltip section header is preserved for gear details');
  assert.equal(detailed.includes('+32 to maximum Energy Shield'), true);
  assert.equal(cleanSolvedItemText('{a:{b:1}}{tags:x}+1 to Strength').includes('{'), false);
});

test('SolvedExile links fetch the public share RPC and decode its SEJ1 code', async () => {
  const sample = sampleBuild();
  const code = encodeSolved(sample);
  const calls = [];
  const result = await decodePobInput(
    'https://app.solvedexile.com/preview#b=captainlance9%2Fchayula-chaos-dagger-master-of-shades',
    {
      async fetchImpl(url, options) {
        calls.push({ url, body: JSON.parse(options.body), headers: options.headers });
        return {
          ok: true,
          status: 200,
          async json() {
            return [
              {
                name: 'Chayula Chaos Dagger Master of Shades',
                code,
                summary: sampleSummary(),
                updated_at: '2026-12-21T14:06:16.453521+00:00',
                guide_url: 'https://mobalytics.gg/poe-2/builds/chaos-dagger-chayula-shade-master'
              }
            ];
          }
        };
      }
    }
  );
  assert.equal(result.ok, true);
  assert.equal(result.format, 'solved');
  assert.equal(result.source, 'solvedexile');
  assert.equal(result.name, 'Chayula Chaos Dagger Master of Shades');
  assert.equal(result.meta.summary.ehp, 9000);
  assert.equal(result.url.includes('captainlance9'), true);
  assert.equal(calls[0].url, 'https://auth.solvedexile.com/rest/v1/rpc/get_shared_build_by_handle');
  assert.deepEqual(calls[0].body, {
    p_handle: 'captainlance9',
    p_slug: 'chayula-chaos-dagger-master-of-shades'
  });
  assert.equal(calls[0].headers.apikey.startsWith('sb_publishable_'), true);
  assert.equal(result.solved.build.className, 'Monk');
});

test('SolvedExile short links use get_shared_build and raw SEJ1 codes decode locally', async () => {
  const sample = sampleBuild();
  const code = encodeSolved(sample);
  const calls = [];
  const linked = await decodePobInput('https://app.solvedexile.com/b/abc123', {
    async fetchImpl(url, options) {
      calls.push({ url, body: JSON.parse(options.body) });
      return {
        ok: true,
        status: 200,
        async json() {
          return [{ name: 'Short build', code }];
        }
      };
    }
  });
  assert.equal(linked.ok, true);
  assert.equal(calls[0].url, 'https://auth.solvedexile.com/rest/v1/rpc/get_shared_build');
  assert.deepEqual(calls[0].body, { p_slug: 'abc123' });
  const direct = await decodePobInput(code);
  assert.equal(direct.ok, true);
  assert.equal(direct.format, 'solved');
  assert.equal(direct.source, 'solvedexile-code');
});

test('SolvedExile missing shares and unsupported versions fail with readable messages', async () => {
  const missing = await decodePobInput('https://app.solvedexile.com/u/nobody/no-such-build', {
    async fetchImpl() {
      return { ok: true, status: 200, async json() { return []; } };
    }
  });
  assert.equal(missing.ok, false);
  assert.match(missing.message, /does not exist|unpublished/i);
  const future = decodeSolvedCode(
    encodeSolved({ ...sampleBuild(), v: 99 })
  );
  assert.equal(future.ok, false);
  assert.match(future.message, /not supported/i);
});
