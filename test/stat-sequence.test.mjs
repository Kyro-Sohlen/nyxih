import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildIndex, resolveMod } = require('../src/main/trade/stats.js');
const {
  resolveModSequence,
  sequenceFamily,
  ambiguousUnannotatedFamily,
  joinSequence,
  isStrongMatch,
  MAX_SEQUENCE_LINES
} = require('../src/main/trade/stat-sequence.js');
const { parseItem } = require('../src/main/trade/item-parser.js');
const { priceCheck } = require('../src/main/trade/client.js');
const { buildQuery } = require('../src/main/trade/query.js');

const POE2_CACHE = path.join(process.cwd(), '.smoke', 'cache');
const POE1_CACHE = path.join(process.cwd(), 'test', '.cache');
const hasPoe2Cache = fs.existsSync(path.join(POE2_CACHE, 'trade-stats-poe2.json'));
const hasPoe1Cache = fs.existsSync(path.join(POE1_CACHE, 'trade-stats-poe1.json'));
const needsPoe2 = { skip: hasPoe2Cache ? false : 'requires the local PoE2 trade-stat cache' };
const needsPoe1 = { skip: hasPoe1Cache ? false : 'requires the local PoE1 trade-stat cache' };

const previewPoe2 = (itemText) =>
  priceCheck({
    itemText,
    league: 'Conquerors of Wraeclast',
    game: 'poe2',
    previewOnly: true,
    cacheDir: POE2_CACHE
  });

const previewPoe1 = (itemText) =>
  priceCheck({
    itemText,
    league: 'Standard',
    game: 'poe1',
    previewOnly: true,
    cacheDir: POE1_CACHE
  });

// EE2's default-filter rules can hide a resolved row from the visible filter
// list. Resolve the parsed lines against the same cached official index so the
// matcher coverage is kept even when the UI row is hidden.
let poe2StatIndex;
function resolvePoe2Item(parsed) {
  if (!poe2StatIndex) {
    const cached = JSON.parse(
      fs.readFileSync(path.join(POE2_CACHE, 'trade-stats-poe2.json'), 'utf8')
    );
    poe2StatIndex = buildIndex(cached.groups).byText;
  }
  return resolveModSequence(parsed.item.mods, {
    resolveLine: (mod) => ({
      mod,
      stat: resolveMod(mod, poe2StatIndex, mod.type, { game: 'poe2' })
    }),
    resolveSpan: (mod) => ({
      mod,
      stat: resolveMod(mod, poe2StatIndex, mod.type, { game: 'poe2', exactOnly: true })
    })
  });
}

/* ---------------- matcher unit tests ---------------- */

function indexFrom(entries, extraGroups = []) {
  return buildIndex([{ id: 'explicit', entries }, ...extraGroups]).byText;
}

function resolveOne(index, mod, { exactOnly = false } = {}) {
  return {
    mod,
    stat: resolveMod(mod, index, mod.type || 'explicit', {
      game: 'poe2',
      exactOnly
    })
  };
}

test('greedy matcher consumes an official multi-line span and keeps unmatched lines in order', () => {
  const index = indexFrom([
    { id: 'explicit.stat_test_span', text: 'First line #\nSecond line #' },
    { id: 'explicit.stat_test_single', text: 'Historic' },
    { id: 'explicit.stat_test_other', text: 'Unrelated # stat' }
  ]);
  const mods = [
    { text: 'Historic', type: 'explicit', values: [] },
    { text: 'First line 12', type: 'explicit', values: [12] },
    { text: 'Second line 34', type: 'explicit', values: [34] },
    { text: 'Unmatched flavour sentence', type: 'explicit', values: [] },
    { text: 'Unrelated 5 stat', type: 'explicit', values: [5] }
  ];
  const out = resolveModSequence(mods, {
    resolveLine: (mod) => resolveOne(index, mod),
    resolveSpan: (mod) => resolveOne(index, mod, { exactOnly: true })
  });

  assert.equal(out.length, 4, 'two lines became one entry; unmatched lines are not dropped');
  assert.equal(out[0].stat.id, 'explicit.stat_test_single');
  assert.equal(out[1].stat.id, 'explicit.stat_test_span');
  assert.equal(out[1].stat.confidence, 'exact');
  assert.equal(out[1].mod.text, 'First line 12\nSecond line 34');
  assert.deepEqual(out[1].mod.values, [12, 34], 'printed values from every consumed line are kept');
  assert.deepEqual(out[1].mod.sequence, { lines: 2 });
  assert.equal(out[2].stat, null);
  assert.equal(out[2].mod.text, 'Unmatched flavour sentence', 'an unmatched line stays visible as itself');
  assert.equal(out[3].stat.id, 'explicit.stat_test_other');
});

test('a fuzzy single-line guess does not preempt a longer exact official match', () => {
  const index = indexFrom([
    { id: 'explicit.stat_test_fuzzy', text: 'Alpha # Beta Gamma Delta Epsilon' },
    { id: 'explicit.stat_test_span', text: 'Alpha # Beta Gamma Delta\nZeta #' }
  ]);
  const mods = [
    { text: 'Alpha 10 Beta Gamma Delta', type: 'explicit', values: [10] },
    { text: 'Zeta 20', type: 'explicit', values: [20] }
  ];
  const single = resolveOne(index, mods[0]);
  assert.equal(single.stat?.confidence, 'fuzzy', 'the first line alone is only a fuzzy guess');

  const out = resolveModSequence(mods, {
    resolveLine: (mod) => resolveOne(index, mod),
    resolveSpan: (mod) => resolveOne(index, mod, { exactOnly: true })
  });
  assert.equal(out.length, 1);
  assert.equal(out[0].stat.id, 'explicit.stat_test_span');
  assert.equal(out[0].stat.confidence, 'exact');
  assert.match(out[0].mod.text, /Zeta 20/);
});

test('only an exact official match may join parser-guessed unannotated explicit/implicit lines', () => {
  const mods = [
    { text: 'First #', type: 'explicit', values: [7] },
    { text: 'Second without a number', type: 'implicit', values: [] }
  ];
  const matching = indexFrom([
    { id: 'explicit.stat_test_span', text: 'First #\nSecond without a number' }
  ]);
  const out = resolveModSequence(mods, {
    resolveLine: (mod) => resolveOne(matching, mod),
    resolveSpan: (mod) => resolveOne(matching, mod, { exactOnly: true })
  });
  assert.equal(out.length, 1);
  assert.equal(out[0].stat.id, 'explicit.stat_test_span');
  assert.equal(out[0].stat.type, 'explicit');

  const noMatch = resolveModSequence(mods, {
    resolveLine: (mod) => resolveOne(indexFrom([]), mod),
    resolveSpan: (mod) => resolveOne(indexFrom([]), mod, { exactOnly: true })
  });
  assert.equal(noMatch.length, 2, 'without an official match the two guessed families stay separate');
  assert.ok(noMatch.every((entry) => entry.stat === null));
});

test('offline aliases are guesses too: only an official/exact single line stops the span search', () => {
  assert.equal(isStrongMatch(null), false);
  assert.equal(isStrongMatch({ confidence: 'fuzzy' }), false);
  assert.equal(isStrongMatch({ confidence: 'ocr-fuzzy' }), false);
  assert.equal(isStrongMatch({ confidence: 'local' }), false, 'a PoB alias is not official-index evidence');
  assert.equal(isStrongMatch({ confidence: 'exact' }), true);

  const mods = [
    { text: 'First half', type: 'implicit', values: [] },
    { text: 'second half', type: 'implicit', values: [] }
  ];
  const out = resolveModSequence(mods, {
    resolveLine: () => ({ mod: mods[0], stat: { id: 'alias.stat', confidence: 'local' } }),
    resolveSpan: (joined) => ({
      mod: joined,
      stat: { id: 'explicit.stat_joined', text: 'Official joined text', confidence: 'exact' }
    })
  });
  assert.equal(out.length, 1);
  assert.equal(out[0].stat.id, 'explicit.stat_joined');
  assert.equal(out[0].mod.sequence.lines, 2);
});

test('span families respect annotated clipboard families and never cross them', () => {
  assert.deepEqual(sequenceFamily([
    { text: 'a', type: 'explicit' },
    { text: 'b', type: 'explicit' }
  ]), { type: 'explicit', annotated: false });
  assert.equal(sequenceFamily([
    { text: 'a', type: 'explicit' },
    { text: 'b', type: 'implicit' }
  ]), null, 'two unannotated families never join by guesswork');
  assert.deepEqual(
    ambiguousUnannotatedFamily([
      { text: 'a', type: 'explicit' },
      { text: 'b', type: 'implicit' }
    ]),
    { type: 'explicit', annotated: false },
    'only the matcher may try parser-guessed mixed unannotated lines against the official index'
  );

  // The suffix may be printed only on the final line; its family is authoritative.
  assert.deepEqual(sequenceFamily([
    { text: 'a', type: 'explicit' },
    { text: 'b', type: 'desecrated', annotated: true }
  ]), { type: 'desecrated', annotated: true });
  assert.equal(sequenceFamily([
    { text: 'a', type: 'desecrated', annotated: true },
    { text: 'b', type: 'implicit', annotated: true }
  ]), null, 'two conflicting annotated families never join');
  assert.equal(sequenceFamily([
    { text: 'a', type: 'rune', annotated: true },
    { text: 'b', type: 'crafted', annotated: true }
  ]), null);
  assert.equal(sequenceFamily([
    { text: 'a', type: 'explicit', condition: 'While ...' },
    { text: 'b', type: 'explicit' }
  ]), null, 'conditional context lines are not stat spans');
  assert.deepEqual(sequenceFamily([
    { text: 'a', type: 'explicit', unscalable: true },
    { text: 'b', type: 'explicit' }
  ]), { type: 'explicit', annotated: false },
  'Unscalable Value marks a presence-only roll after suffix removal, not an unmatched span');
  assert.equal(sequenceFamily([
    { text: 'a', type: 'unknown' },
    { text: 'b', type: 'unknown' }
  ]), null, 'unknown headers stay visibly unresolved');
});

test('annotated families are strict end-to-end: a desecrated span never borrows the explicit twin', () => {
  const groups = [
    {
      id: 'explicit',
      entries: [
        {
          id: 'explicit.stat_test_span',
          text: 'First line #\nSecond line without a number'
        }
      ]
    }
  ];
  const index = buildIndex(groups).byText;
  const mods = [
    { text: 'First line 7', type: 'explicit', values: [7] },
    { text: 'Second line without a number', type: 'desecrated', annotated: true, values: [] }
  ];
  const out = resolveModSequence(mods, {
    resolveLine: (mod) => resolveOne(index, mod),
    resolveSpan: (mod) => resolveOne(index, mod, { exactOnly: true })
  });
  assert.equal(out.length, 2);
  assert.ok(out.every((entry) => entry.stat === null), 'no explicit fallback is allowed for a desecrated span');

  // With the same combined text in the annotated family, the join succeeds there.
  const withDesecrated = buildIndex([
    ...groups,
    {
      id: 'desecrated',
      entries: [
        {
          id: 'desecrated.stat_test_span',
          text: 'First line #\nSecond line without a number'
        }
      ]
    }
  ]).byText;
  const joined = resolveModSequence(mods, {
    resolveLine: (mod) => resolveOne(withDesecrated, mod),
    resolveSpan: (mod) => resolveOne(withDesecrated, mod, { exactOnly: true })
  });
  assert.equal(joined.length, 1);
  assert.equal(joined[0].stat.id, 'desecrated.stat_test_span');
  assert.equal(joined[0].stat.type, 'desecrated');

  // An annotated implicit span must not enter the PoE2 implicit→rune fallback.
  // Even when a rune-group twin of the joined text exists, the annotation wins.
  const withRune = buildIndex([
    ...groups,
    {
      id: 'rune',
      entries: [
        {
          id: 'rune.stat_test_span',
          text: 'First line #\nSecond line without a number'
        }
      ]
    }
  ]).byText;
  const implicitMods = [
    { text: 'First line 7', type: 'explicit', values: [7] },
    { text: 'Second line without a number', type: 'implicit', annotated: true, values: [] }
  ];
  const implicitOut = resolveModSequence(implicitMods, {
    resolveLine: (mod) => resolveOne(withRune, mod),
    resolveSpan: (mod) => resolveOne(withRune, mod, { exactOnly: true })
  });
  assert.equal(implicitOut.length, 2);
  assert.ok(
    implicitOut.every((entry) => entry.stat === null),
    'an annotated implicit span must not fall back to an explicit or rune stat'
  );
});

test('joined spans keep printed values and drop layout-only bands inherited from one line', () => {
  const family = { type: 'explicit', annotated: false };
  const joined = joinSequence(
    [
      {
        text: 'First #',
        display: 'First 5',
        type: 'explicit',
        values: [5],
        bounds: { min: 1, max: 10 },
        boundsFromLayout: true
      },
      { text: 'Second #', display: 'Second 9', type: 'explicit', values: [9], bounds: { min: 2, max: 12 } }
    ],
    family
  );
  assert.equal(joined.text, 'First #\nSecond #');
  assert.equal(joined.display, 'First 5 Second 9');
  assert.deepEqual(joined.values, [5, 9]);
  assert.deepEqual(joined.bounds, { min: 2, max: 12 });
  assert.equal(joined.sequence.lines, 2);
  assert.equal(MAX_SEQUENCE_LINES >= 8, true);
  const annotated = joinSequence(
    [
      { text: 'First #', type: 'explicit', label: 'unique', values: [5] },
      { text: 'Second #', type: 'desecrated', annotated: true, label: 'desecrated', values: [] }
    ],
    { type: 'desecrated', annotated: true }
  );
  assert.equal(annotated.label, 'desecrated', 'an authoritative suffix overrides an earlier header label');
  const unscalable = joinSequence(
    [
      { text: 'First line', type: 'explicit', values: [], unscalable: false },
      { text: 'Last line', type: 'explicit', values: [], unscalable: true }
    ],
    { type: 'explicit', annotated: false }
  );
  assert.equal(unscalable.unscalable, true, 'the final line marks the whole joined stat as presence-only');
});

/* ---------------- real official-data regressions ---------------- */

const tributeItem = (uniqueName, firstLine, conquest, extra = []) =>
  [
    'Item Class: Jewels',
    'Rarity: Unique',
    uniqueName,
    'Timeless Jewel',
    '--------',
    'Limited to: 1 Historic',
    '--------',
    'Item Level: 83',
    '--------',
    firstLine,
    `Passives in radius are Conquered by the ${conquest}`,
    ...extra,
    'Historic',
    '--------'
  ].join('\n');

test(
  'Undying Hate: all five Abyssal tributes resolve through the official index; Historic stays visible and unticked',
  needsPoe2,
  async () => {
    const variants = [
      ['Kulemak', '25'],
      ['Amanamu', '24'],
      ['Kurgal', '26'],
      ['Ulaman', '28'],
      ['Tecrod', '27']
    ];
    for (const [name, option] of variants) {
      const raw = tributeItem(
        'Undying Hate',
        `Glorifying the defilement of 9765 souls in tribute to ${name}`,
        'Abyssals',
        ['Desecration makes this item unstable']
      );
      const preview = await previewPoe2(raw);
      assert.equal(preview.ok, true);
      const combined = preview.filters.find((filter) => filter.id.startsWith('explicit.stat_3418580811'));
      assert.equal(combined?.id, `explicit.stat_3418580811|${option}`, name);
      assert.match(combined.text, new RegExp(name), 'the selected tribute name comes from the official index');
      assert.equal(combined.roll, 9765);
      assert.deepEqual(
        preview.filters.map((filter) => filter.id),
        [`explicit.stat_3418580811|${option}`, 'explicit.stat_3787436548'],
        `${name}: the variant conquest row and the fixed Historic row are both visible`
      );
      assert.equal(combined.enabled, true, 'the variant row is enabled with every unique modifier');
      assert.equal(preview.filters.find((filter) => filter.id === 'explicit.stat_3787436548').enabled, true);
      assert.deepEqual(preview.unmatched, []);
    }
  }
);

test(
  'Heroic Tragedy: all three Kalguur lines resolve through the official index; Historic stays visible and ticked',
  needsPoe2,
  async () => {
    const variants = [
      ['Olroth', '23'],
      ['Vorana', '21'],
      ['Medved', '22']
    ];
    for (const [name, option] of variants) {
      const raw = tributeItem(
        'Heroic Tragedy',
        `Remembrancing 6179 songworthy deeds by the line of ${name}`,
        'Kalguur'
      );
      const preview = await previewPoe2(raw);
      assert.equal(preview.ok, true);
      const combined = preview.filters.find((filter) => filter.id.startsWith('explicit.stat_3418580811'));
      assert.equal(combined?.id, `explicit.stat_3418580811|${option}`, name);
      assert.match(combined.text, new RegExp(name));
      assert.equal(combined.roll, 6179);
      assert.deepEqual(
        preview.filters.map((filter) => filter.id),
        [`explicit.stat_3418580811|${option}`, 'explicit.stat_3787436548']
      );
      assert.equal(preview.filters.find((filter) => filter.id === 'explicit.stat_3787436548').enabled, true);
      assert.deepEqual(preview.unmatched, []);
      const body = buildQuery(preview.item, preview.filters, {
        game: 'poe2',
        category: preview.category,
        exactBase: preview.exactBase
      });
      const sent = body.query.stats.flatMap((group) => group.filters || []);
      assert.deepEqual(sent.find((entry) => entry.id === `explicit.stat_3418580811|${option}`).value, {
        min: 6179
      });
    }
  }
);

test(
  'Megalomaniac: plain numberless Allocates lines stay parsed, resolve as optionized explicit stats and stay enabled',
  needsPoe2,
  async () => {
    const raw = [
      'Item Class: Jewels',
      'Rarity: Unique',
      'Megalomaniac',
      'Diamond',
      '--------',
      'Limited to: 1',
      '--------',
      'Item Level: 82',
      '--------',
      'Allocates Heavy Drinker',
      'Allocates Cooked',
      'Allocates Bloodletting',
      '--------',
      'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.'
    ].join('\n');
    const parsed = parseItem(raw, { game: 'poe2' });
    assert.equal(parsed.ok, true);
    assert.deepEqual(
      parsed.item.mods.map((mod) => mod.text),
      ['Allocates Heavy Drinker', 'Allocates Cooked', 'Allocates Bloodletting'],
      'numberless unique allocation lines are not dropped by the parser'
    );

    const preview = await previewPoe2(raw);
    assert.equal(preview.ok, true);
    assert.deepEqual(
      preview.filters.map((filter) => filter.id),
      [
        'explicit.stat_2954116742|15617',
        'explicit.stat_2954116742|56776',
        'explicit.stat_2954116742|54990'
      ]
    );
    assert.deepEqual(
      preview.filters.map((filter) => filter.text),
      ['Allocates Heavy Drinker', 'Allocates Cooked', 'Allocates Bloodletting']
    );
    assert.ok(preview.filters.every((filter) => filter.enabled), 'all resolved jewel filters stay enabled');
    assert.deepEqual(preview.unmatched, []);
  }
);

test(
  'The Black Doubt: a wrapped unique modifier printed as two lines is consumed as one official stat',
  needsPoe2,
  async () => {
    const raw = [
      'Item Class: Body Armours',
      'Rarity: Unique',
      'The Black Doubt',
      "Hexer's Robe",
      '--------',
      'Quality: +20% (augmented)',
      'Energy Shield: 250 (augmented)',
      '--------',
      'Requires: Level 65, 100 Int',
      '--------',
      'Item Level: 82',
      '--------',
      '80% increased Energy Shield',
      '+20 to Intelligence',
      '+15% to Cold Resistance',
      'Damage over Time bypasses your Energy Shield',
      'While not on Full Life, Sacrifice 10% of maximum Mana per Second to Recover that much Life'
    ].join('\n');
    const parsed = parseItem(raw, { game: 'poe2' });
    assert.equal(parsed.ok, true);
    assert.deepEqual(
      parsed.item.mods.map((mod) => mod.text),
      [
        '80% increased Energy Shield',
        '+20 to Intelligence',
        '+15% to Cold Resistance',
        'Damage over Time bypasses your Energy Shield',
        'While not on Full Life, Sacrifice 10% of maximum Mana per Second to Recover that much Life'
      ],
      'the parser keeps the wrapped lines separate for the resolver to join'
    );

    const resolved = resolvePoe2Item(parsed);
    const combined = resolved.find((entry) => entry.stat?.id === 'explicit.stat_2894895028');
    assert.ok(combined, 'the official two-line stat id is resolved');
    assert.equal(combined.mod.sequence?.lines, 2, 'the two printed lines are joined as one stat');
    assert.deepEqual(combined.mod.values, [10], 'the roll printed on the second line is kept');
    assert.match(
      combined.mod.text,
      /Damage over Time bypasses your Energy Shield\nWhile not on Full Life/
    );

    const preview = await previewPoe2(raw);
    assert.equal(preview.ok, true);
    // The unique now exposes its Energy Shield base-stat row too. EE2 hides a
    // constant-roll unique explicit row (no roll bounds) is now visible too;
    // the three variable explicit rows remain ticked in the small unique window.
    assert.deepEqual(
      preview.filters.map((filter) => filter.id),
      [
        'armour.es',
        'explicit.stat_4015621042',
        'explicit.stat_328541901',
        'explicit.stat_4220027924',
        'explicit.stat_2894895028'
      ]
    );
    assert.ok(preview.filters.filter((filter) => filter.id !== 'explicit.stat_2894895028').every((filter) => filter.enabled));
    const wrapped = preview.filters.find((filter) => filter.id === 'explicit.stat_2894895028');
    assert.ok(wrapped, 'the resolved wrapped stat is visible as a searchable fixed row');
    assert.equal(wrapped.enabled, true, 'the fixed wrapped stat is ticked like every unique modifier');
    assert.equal(wrapped.roll, 10);
    assert.equal(
      preview.filters.some((filter) => filter.text === 'Damage over Time bypasses your Energy Shield'),
      false,
      'the first line was consumed by the span, not searched on its own'
    );
    assert.deepEqual(preview.unmatched, []);
  }
);

test(
  'PoE2 annotated spans: a desecrated two-line stat resolves in its family; the pseudo preset remaps it to the explicit twin',
  needsPoe2,
  async () => {
    const desecrated = [
      'Item Class: Jewels',
      'Rarity: Rare',
      'Grim Loop',
      'Diamond',
      '--------',
      'Item Level: 80',
      '--------',
      'Players are Marked for Death for 4 seconds',
      'after killing a Rare or Unique monster (desecrated)',
      '--------',
      'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.'
    ].join('\n');
    const parsedDesecrated = parseItem(desecrated, { game: 'poe2' });
    assert.deepEqual(
      parsedDesecrated.item.mods.map((mod) => [mod.type, mod.annotated]),
      [['explicit', false], ['desecrated', true]],
      'the suffix belongs to the second line only'
    );
    assert.deepEqual(
      resolvePoe2Item(parsedDesecrated).map((entry) => entry.stat?.id),
      ['desecrated.stat_436406826'],
      'the annotated span resolves inside the desecrated family'
    );
    const previewDesecrated = await previewPoe2(desecrated);
    assert.equal(previewDesecrated.ok, true);
    assert.deepEqual(
      previewDesecrated.filters.map((filter) => filter.id),
      ['explicit.stat_436406826'],
      'EE2 remaps a desecrated row to its explicit twin when one exists'
    );
    assert.equal(previewDesecrated.filters[0].roll, 4);
    assert.equal(
      previewDesecrated.filters[0].enabled,
      false,
      'the PoE2 pseudo preset leaves ordinary explicit rows unticked'
    );
    assert.equal(previewDesecrated.filters[0].label, 'desecrated');
    assert.deepEqual(previewDesecrated.unmatched, []);

    // The same official text exists only in the explicit family. The raw
    // resolver stays strict, but EE2's PoE2 pseudo preset converts a
    // desecrated row to the explicit family (initUiModFilters) before it
    // resolves, so this span reaches the explicit twin through that remap.
    const crossFamily = [
      'Item Class: Jewels',
      'Rarity: Rare',
      'Grim Loop',
      'Diamond',
      '--------',
      'Item Level: 80',
      '--------',
      'Spells fire 4 additional Projectiles',
      'Spells fire Projectiles in a circle (desecrated)',
      '--------',
      'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.'
    ].join('\n');
    const parsedCross = parseItem(crossFamily, { game: 'poe2' });
    assert.deepEqual(
      resolvePoe2Item(parsedCross).map((entry) => entry.stat?.id ?? null),
      [null, null],
      'without the preset family remap the annotated span does not borrow the explicit twin'
    );
    const previewCross = await previewPoe2(crossFamily);
    assert.equal(previewCross.ok, true);
    assert.deepEqual(
      previewCross.filters.map((filter) => filter.id),
      ['explicit.stat_1013492127'],
      'the desecrated-to-explicit preset remap resolves the combined stat'
    );
    assert.equal(previewCross.filters[0].label, 'desecrated');
    assert.equal(previewCross.filters[0].roll, 4);
    assert.equal(previewCross.filters[0].enabled, false);
    assert.deepEqual(previewCross.unmatched, []);
  }
);

test(
  'a wrapped rune modifier resolves its three printed lines as one official rune stat',
  needsPoe2,
  async () => {
    const raw = [
      'Item Class: Gloves',
      'Rarity: Rare',
      'Grim Touch',
      'Silk Gloves',
      '--------',
      'Quality: +20% (augmented)',
      'Evasion Rating: 100 (augmented)',
      '--------',
      'Item Level: 80',
      '--------',
      '{ Rune Modifier — Damage }',
      'Alternating every 5 seconds:',
      'Take 10% more Damage from Hits',
      'Take 5% more Damage over time',
      '--------',
      'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.'
    ].join('\n');
    const preview = await previewPoe2(raw);
    assert.equal(preview.ok, true);
    const rune = preview.filters.find((filter) => filter.id === 'rune.stat_258955603');
    assert.ok(rune, 'the official three-line rune stat is used');
    assert.match(rune.text, /Alternating every 5 seconds:\nTake #% more Damage from Hits\nTake #% more Damage over time/);
    assert.equal(rune.roll, 7, 'both printed roll values are captured');
    assert.equal(preview.filters.some((filter) => filter.id === 'explicit.stat_258955603'), false);
    assert.deepEqual(preview.unmatched, []);
  }
);

test(
  'PoE1 Inpulsa\'s Broken Heart: half-line offline aliases defer to the official combined stat',
  needsPoe1,
  async () => {
    const raw = [
      'Item Class: Body Armours',
      'Rarity: Unique',
      "Inpulsa's Broken Heart",
      'Sadist Garb',
      '--------',
      'Item Level: 85',
      '--------',
      '+80 to maximum Life',
      '+50% to Lightning Resistance',
      '20% increased Damage if you have Shocked an Enemy Recently',
      '25% increased Effect of Shock',
      'Shocked Enemies you Kill Explode, dealing 6% of',
      'their Life as Lightning Damage which cannot Shock',
      'Unaffected by Shock'
    ].join('\n');
    const preview = await previewPoe1(raw);
    assert.equal(preview.ok, true);
    const combined = preview.filters.filter((filter) => filter.id === 'explicit.stat_2706994884');
    assert.equal(combined.length, 1, 'the two half-lines become one filter, not two duplicate alias rows');
    assert.equal(combined[0].roll, 6);
    assert.match(combined[0].text, /dealing #% of\ntheir Life as Lightning Damage which cannot Shock/);
    assert.deepEqual(preview.unmatched, []);
  }
);

test(
  'PoE1 The Taming: advanced wrapped lines are joined only by the official-stat matcher',
  needsPoe1,
  async () => {
    const raw = [
      'Item Class: Rings',
      'Rarity: Unique',
      'The Taming',
      'Prismatic Ring',
      '--------',
      'Item Level: 78',
      '--------',
      '{ Unique Modifier — Damage, Elemental — 20% Increased }',
      '40(30-40)% increased Elemental Damage with Hits and Ailments for',
      'each type of Elemental Ailment on Enemy',
      '--------',
      'Corrupted'
    ].join('\n');
    const parsed = parseItem(raw, { game: 'poe1' });
    assert.equal(parsed.item.mods.length, 2, 'the parser no longer guesses which lines form one stat');
    const preview = await previewPoe1(raw);
    assert.equal(preview.ok, true);
    const combined = preview.filters.find((filter) => filter.id === 'explicit.stat_2605663324');
    assert.ok(combined, 'the official two-line stat id is used');
    assert.equal(combined.roll, 40);
    assert.match(combined.text, /Hits and Ailments for\neach type of Elemental Ailment on Enemy/);
    assert.deepEqual(preview.unmatched, []);
  }
);

test(
  'a Corrupted Timeless Jewel with parser-guessed mixed families still resolves its official combined stat',
  needsPoe2,
  async () => {
    const raw = [
      'Item Class: Jewels',
      'Rarity: Unique',
      'Undying Hate',
      'Timeless Jewel',
      '--------',
      'Limited to: 1 Historic',
      'Radius: Very Large',
      '--------',
      'Item Level: 83',
      '--------',
      'Glorifying the defilement of 23566 souls in tribute to Kulemak',
      'Passives in radius are Conquered by the Abyssals',
      'Desecration makes this item unstable',
      'Historic',
      '--------',
      'Corrupted'
    ].join('\n');
    const preview = await previewPoe2(raw);
    assert.equal(preview.ok, true);
    assert.deepEqual(
      preview.filters.map((filter) => filter.id),
      ['explicit.stat_3418580811|25', 'explicit.stat_3787436548'],
      'a partial parser/layout family guess must not block the exact three-line official variant stat'
    );
    assert.equal(preview.filters.find((filter) => filter.id === 'explicit.stat_3787436548').enabled, true);
    assert.equal(preview.filters[0].roll, 23566);
    assert.equal(preview.filters[0].label, 'explicit');
    assert.deepEqual(preview.unmatched, []);
    const body = buildQuery(preview.item, preview.filters, {
      game: 'poe2',
      category: preview.category,
      exactBase: preview.exactBase
    });
    const sent = body.query.stats.flatMap((group) => group.filters || []);
    assert.deepEqual(sent.find((entry) => entry.id === 'explicit.stat_3418580811|25').value, {
      min: 23566
    });
  }
);

test(
  'Greentusk: the final Unscalable Value line does not block its three-line official unique stat',
  needsPoe2,
  async () => {
    const raw = fs.readFileSync(
      new URL('./fixtures/items/greentusk.txt', import.meta.url),
      'utf8'
    );
    const parsed = parseItem(raw, { game: 'poe2' });
    assert.equal(parsed.ok, true);
    assert.deepEqual(
      parsed.item.mods.slice(-3).map((mod) => mod.text),
      [
        'Engage applies Parried on Hit while in Off-hand',
        'Hits do not remove the Parried Debuff while in your Main Hand',
        'All Hits count as Consuming the Parried Debuff while in your Main Hand'
      ],
      'all three printed lines stay in the parsed item'
    );
    assert.deepEqual(
      parsed.item.mods.slice(-3).map((mod) => Boolean(mod.unscalable)),
      [false, false, true]
    );

    const resolved = resolvePoe2Item(parsed);
    const combined = resolved.find((entry) => entry.stat?.id === 'explicit.stat_1811098987');
    assert.ok(combined, 'the official three-line Parried stat is resolved');
    assert.equal(combined.mod.sequence?.lines, 3, 'the three printed lines become one stat');
    assert.equal(
      combined.mod.unscalable,
      true,
      'the final Unscalable Value line makes the whole joined stat presence-only'
    );
    assert.match(
      combined.stat.text,
      /^Engage applies Parried on Hit while in Off-hand\s+Hits do not remove the Parried Debuff while in your Main Hand\s+All Hits count as Consuming the Parried Debuff while in your Main Hand$/
    );

    const preview = await previewPoe2(raw);
    assert.equal(preview.ok, true);
    assert.deepEqual(preview.unmatched, []);
    // The joined Parried stat has no roll bounds; it is still visible,
    // searchable and ticked with every other unique modifier.
    assert.deepEqual(
      preview.filters.map((filter) => filter.id),
      [
        'socket.count',
        'weapon.pdps',
        'weapon.aps',
        'weapon.crit',
        'implicit.stat_2427429583',
        'enchant.stat_1509134228',
        'explicit.stat_1940865751',
        'explicit.stat_210067635',
        'explicit.stat_3261801346',
        'explicit.stat_1811098987'
      ]
    );
    const parried = preview.filters.find((filter) => filter.id === 'explicit.stat_1811098987');
    assert.equal(parried?.enabled, true);
    assert.equal(parried?.presence, true);
    const enabledNonProperties = preview.filters.filter((filter) => !filter.property && filter.enabled);
    assert.deepEqual(
      enabledNonProperties.map((filter) => filter.id),
      [
        'implicit.stat_2427429583',
        'enchant.stat_1509134228',
        'explicit.stat_1940865751',
        'explicit.stat_210067635',
        'explicit.stat_3261801346',
        'explicit.stat_1811098987'
      ],
      'all five numeric unique rows and the fixed presence row start enabled on Greentusk'
    );
    assert.deepEqual(
      enabledNonProperties.map((filter) => filter.min),
      [2, 18, 12, 12, 16, null],
      'each numeric unique row starts at its exact roll; the fixed presence row has no numeric threshold'
    );
    assert.deepEqual(
      preview.filters.filter((filter) => filter.property).map((filter) => [filter.id, filter.enabled, filter.min]),
      [
        ['socket.count', true, 1],
        ['weapon.pdps', true, 49.41],
        ['weapon.aps', true, 1.62],
        ['weapon.crit', true, 5]
      ],
      'all rolled weapon properties also start enabled at their exact values'
    );
    assert.equal(
      preview.filters.find((filter) => filter.id === 'socket.count')?.enabled,
      true,
      'the corrupted socket count property stays enabled'
    );
    for (const line of [
      'Engage applies Parried on Hit while in Off-hand',
      'Hits do not remove the Parried Debuff while in your Main Hand',
      'All Hits count as Consuming the Parried Debuff while in your Main Hand'
    ]) {
      assert.equal(preview.filters.some((filter) => filter.text === line), false);
    }

    // The fixed row is a presence-only stat: selecting it must not invent a
    // numeric threshold.
    const body = buildQuery(preview.item, [
      { id: 'explicit.stat_1811098987', min: null, max: null }
    ], {
      game: 'poe2',
      category: preview.category,
      exactBase: preview.exactBase
    });
    const sent = body.query.stats.flatMap((group) => group.filters || []);
    const entry = sent.find((filter) => filter.id === 'explicit.stat_1811098987');
    assert.ok(entry);
    assert.equal(entry.disabled, false);
    assert.equal(entry.value, undefined, 'a numberless presence stat must not require a roll');
  }
);
