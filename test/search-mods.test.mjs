import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { mapSearchMods, mapSocketedItems } = require('../src/main/trade/search-mods.js');

// Trimmed from a real PoE2 trade fetch (Skinning Knife, 2026-12). The API now
// returns explicitMods/implicitMods/runeMods as objects carrying GGG's affix
// metadata, which is what makes the hover tiers/ranges possible.
const RAW = {
  runeMods: [
    {
      description: 'Adds 1 to 10 [Lightning|Lightning] Damage',
      domain: 'rune',
      hash: 'stat.rune.stat_3336890334'
    },
    {
      description: '[ShamanOnlyMods|Bonded]: 30% increased [BuffMagnitude|Magnitude] of [Shock|Shock] you inflict',
      domain: 'rune',
      hash: 'stat.rune.stat_2430860292'
    }
  ],
  implicitMods: [
    {
      description: 'Gain 10 Life per enemy killed',
      domain: 'implicit',
      hash: 'stat.implicit.stat_3695891184',
      mods: [{ magnitudes: [{ min: '8', max: '12' }] }]
    }
  ],
  explicitMods: [
    {
      description: '19% increased [Physical] Damage',
      domain: 'explicit',
      hash: 'stat.explicit.stat_1509134228',
      mods: [{ name: "Squire's", tier: 'P8', level: 8, magnitudes: [{ min: '15', max: '19' }] }]
    },
    {
      description: 'Adds 1 to 17 [Lightning|Lightning] Damage',
      domain: 'explicit',
      hash: 'stat.explicit.stat_3336890334',
      mods: [{ name: 'Buzzing', tier: 'P9', level: 8, magnitudes: [{ min: '1', max: '1' }, { min: '13', max: '19' }] }]
    },
    {
      description: '+28 to [Accuracy|Accuracy] Rating',
      domain: 'explicit',
      hash: 'stat.explicit.stat_691932474',
      mods: [
        { name: 'of Shining', tier: 'S3', level: 8, magnitudes: [{ min: '10', max: '20' }] },
        { name: "Squire's", tier: 'P8', level: 8, magnitudes: [{ min: '16', max: '20' }] }
      ]
    },
    {
      description: '14% increased [Critical|Critical Hit] Chance',
      domain: 'explicit',
      hash: 'stat.explicit.stat_2375316951',
      mods: [{ name: 'of Menace', tier: 'S6', magnitudes: [{ min: '10', max: '16' }] }]
    }
  ]
};

test('trade fetched mods keep GGG order, cleaned text and affix metadata', () => {
  const rows = mapSearchMods(RAW);
  assert.deepEqual(
    rows.map((row) => [row.type, row.text]),
    [
      ['rune', 'Adds 1 to 10 Lightning Damage'],
      ['rune', 'Bonded: 30% increased Magnitude of Shock you inflict'],
      ['implicit', 'Gain 10 Life per enemy killed'],
      ['explicit', '19% increased Physical Damage'],
      ['explicit', 'Adds 1 to 17 Lightning Damage'],
      ['explicit', '+28 to Accuracy Rating'],
      ['explicit', '14% increased Critical Hit Chance']
    ]
  );
  assert.equal(rows[3].key, '#% increased Physical Damage');
  assert.equal(rows[0].statId, 'rune.stat_3336890334');
  assert.equal(rows[2].statId, 'implicit.stat_3695891184');
  assert.equal(rows[3].statId, 'explicit.stat_1509134228');
  assert.equal(rows[5].statId, 'explicit.stat_691932474');
  assert.equal(rows[6].statId, 'explicit.stat_2375316951');
  assert.equal(rows[3].affixes[0].name, "Squire's");
  assert.equal(rows[3].affixes[0].tier, 'P8');
  assert.equal(rows[3].affixes[0].level, 8);
  assert.deepEqual(rows[3].affixes[0].magnitudes, [{ min: 15, max: 19 }]);
  // A hybrid accuracy line carries both contributing affixes in source order.
  assert.deepEqual(
    rows[5].affixes.map((entry) => [entry.tier, entry.name, entry.level]),
    [
      ['S3', 'of Shining', 8],
      ['P8', "Squire's", 8]
    ]
  );
  assert.equal(rows[6].affixes[0].level, null);
  assert.equal(rows[0].affixes.length, 0);
});

test('legacy string mods and PoE1 magnitude-only metadata still map', () => {
  const rows = mapSearchMods({
    explicitMods: ['+40 to maximum Life'],
    implicitMods: [
      { description: '+12 to Dexterity', mods: [{ magnitudes: [{ min: '10', max: '15' }] }] }
    ]
  });
  assert.deepEqual(
    rows.map((row) => [row.type, row.text]),
    [
      ['implicit', '+12 to Dexterity'],
      ['explicit', '+40 to maximum Life']
    ]
  );
  assert.deepEqual(rows[0].affixes[0].magnitudes, [{ min: 10, max: 15 }]);
  assert.equal(rows[0].affixes[0].tier, '');
  assert.equal(rows[1].affixes.length, 0);
  assert.equal(rows[0].statId, '');
  assert.equal(rows[1].statId, '');
});

test('search result mapping uses the metadata mapper rather than slicing mods', () => {
  const fs = require('node:fs');
  const service = fs.readFileSync(new URL('../src/main/trade/search-service.js', import.meta.url), 'utf8');
  assert.match(service, /require\('\.\/search-mods'\)/);
  assert.match(service, /mods:\s*mapSearchMods\(listing\.rawItem\)/);
  assert.doesNotMatch(service, /\(listing\.mods \|\| \[\]\)\.slice\(0, 8\)/);
  assert.match(service, /runes:\s*mapSocketedItems\(entry\.item \|\| \{\}\)/);
  assert.match(service, /runes:\s*listing\.runes \|\| \[\]/);
});

test('socketed runes and soul cores map to their icon and name', () => {
  const runes = mapSocketedItems({
    socketedItems: [
      {
        name: '',
        typeLine: 'Lesser Storm Rune',
        baseType: 'Lesser Storm Rune',
        icon: 'https://web.poecdn.com/gen/image/rune.png'
      },
      {
        name: '',
        typeLine: "Citaqualotl's Soul Core of Foulness",
        icon: 'https://web.poecdn.com/gen/image/soulcore.png'
      },
      { typeLine: '' }
    ]
  });
  assert.deepEqual(
    runes.map((rune) => [rune.typeLine, rune.kind, rune.icon]),
    [
      ['Lesser Storm Rune', 'rune', 'https://web.poecdn.com/gen/image/rune.png'],
      ["Citaqualotl's Soul Core of Foulness", 'soulcore', 'https://web.poecdn.com/gen/image/soulcore.png']
    ]
  );
  assert.deepEqual(mapSocketedItems({}), []);
});

test('granted skills, bonded mods, abyssal and fractured flags map to the right rows', () => {
  const rows = mapSearchMods({
    grantedSkills: [
      {
        name: 'Grants Skill',
        values: [['Level 18 Impaling Blade', 25]],
        icon: 'https://web.poecdn.com/gen/image/skill.png',
        domain: 'skill',
        hash: 'stat.skill.triggered_impaling_blade_on_stun'
      }
    ],
    runeMods: [
      {
        description: 'Bonded: 30% increased [Ignite|Ignite] [BuffMagnitude|Magnitude]',
        domain: 'rune'
      }
    ],
    bondedMods: [
      {
        description: 'Bonded: 20% increased Effect of Fully Broken Armour',
        domain: 'rune'
      }
    ],
    implicitMods: [{ description: 'Ambushing Hits with this Weapon Break 1869 Armour', domain: 'implicit' }],
    desecratedMods: [{ description: '+15% to Chaos Resistance', domain: 'desecrated' }],
    explicitMods: [
      {
        description: '[Trigger] Impaling Blade when you Heavy Stun an enemy',
        domain: 'fractured',
        flags: { fractured: true, forgemarked: true }
      },
      {
        description: '+50 to maximum Life',
        domain: 'fractured',
        flags: { fractured: true }
      },
      {
        description: '+20% to Fire Resistance',
        domain: 'crafted',
        flags: { crafted: true }
      },
      { description: '+10 to Strength', domain: 'explicit' }
    ]
  });
  assert.deepEqual(
    rows.map((row) => [row.type, row.text]),
    [
      ['rune', 'Bonded: 30% increased Ignite Magnitude'],
      ['bonded', 'Bonded: 20% increased Effect of Fully Broken Armour'],
      ['grant', 'Grants Skill: Level 18 Impaling Blade'],
      ['implicit', 'Ambushing Hits with this Weapon Break 1869 Armour'],
      ['desecrated', '+15% to Chaos Resistance'],
      ['fractured', '+50 to maximum Life'],
      ['crafted', '+20% to Fire Resistance'],
      ['explicit', '+10 to Strength']
    ]
  );
  // The trigger line is replaced by the granted-skill row.
  assert.ok(!rows.some((row) => /Trigger Impaling Blade/i.test(row.text)));
  const grant = rows.find((row) => row.type === 'grant');
  assert.equal(grant.icon, 'https://web.poecdn.com/gen/image/skill.png');
  assert.equal(grant.skill, 'Impaling Blade');
  // Bonded mods are tagged so the UI can give them the rune/implicit origin.
  assert.equal(rows[0].bonded, true);
  assert.equal(rows[1].bonded, true);

  // Granted-skill gems live in socketedItems too, but are not rune sockets.
  assert.deepEqual(
    mapSocketedItems({
      socketedItems: [
        { typeLine: 'Impaling Blade', icon: 'gem.png' },
        { typeLine: 'Lesser Storm Rune', icon: 'rune.png' }
      ]
    }).map((rune) => [rune.typeLine, rune.kind, rune.icon]),
    [['Lesser Storm Rune', 'rune', 'rune.png']]
  );
});
