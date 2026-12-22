import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildHighlightRegex, patternFromText, MAX_REGEX_LENGTH } = require(
  '../src/renderer/js/rapid-buy-regex.js'
);

/** Emulate Path of Exile's stash search: each quoted token is tried per line, and every token must match. */
function matchesStashRegex(regex, itemText) {
  const tokens = [...String(regex).matchAll(/"([^"]*)"/g)].map((match) => new RegExp(match[1], 'i'));
  if (!tokens.length) return false;
  const lines = String(itemText).replace(/\r/g, '').split('\n');
  return tokens.every((token) => lines.some((line) => token.test(line)));
}

test('trade stat templates become matching numeric-wildcard regexes', () => {
  const pattern = patternFromText('+#% to Fire Resistance');
  assert.equal(pattern.includes('[0-9.()-]+'), true);
  assert.equal(new RegExp(pattern, 'i').test('+25% to Fire Resistance'), true);
  assert.equal(new RegExp(pattern, 'i').test('Cold Resistance'), false);
  assert.equal(new RegExp(patternFromText('Adds # to # Physical Damage'), 'i').test('Adds 8 to 14 Physical Damage'), true);
  assert.equal(
    new RegExp(patternFromText('Adds # to # Lightning Damage'), 'i').test('Adds 1 to 5(4-6) Lightning Damage'),
    true
  );
});

test('used trade stats map to the listing stat ids and produce a compact AND regex', () => {
  const stats = [
    { id: 'explicit.stat_fire', text: '+#% to Fire Resistance' },
    { id: 'explicit.stat_life', text: '# to maximum Life' }
  ];
  const listing = {
    typeLine: 'Breach Tablet',
    mods: [
      { statId: 'explicit.stat_fire', text: '+34% to Fire Resistance' },
      { statId: 'explicit.stat_life', text: '86 to maximum Life' }
    ]
  };
  const result = buildHighlightRegex({ stats, listing });
  assert.equal(result.matchedStats, 2);
  assert.equal(result.regex.length <= MAX_REGEX_LENGTH, true);
  assert.equal(matchesStashRegex(result.regex, '+34% to Fire Resistance\n86 to maximum Life'), true);
  assert.equal(result.regex.includes('""'), false, 'AND terms need an unquoted space between them');
  assert.equal(new RegExp(result.terms[0], 'i').test(listing.mods[0].text), true);
  assert.equal(new RegExp(result.terms[1], 'i').test(listing.mods[1].text), true);
});

test('the dagger highlight handles roll ranges and a mod wrapped across lines', () => {
  const stats = [
    { id: 'explicit.stat_ambush', text: 'Ambushing Hits with this Weapon inflict Corrupted Blood on Hit equal to #% of Damage dealt' },
    { id: 'explicit.stat_lightning', text: 'Adds # to # Lightning Damage' }
  ];
  const listing = {
    mods: [
      {
        statId: 'explicit.stat_ambush',
        text: 'Ambushing Hits with this Weapon inflict Corrupted Blood on Hit equal to 25% of Damage dealt'
      },
      { statId: 'explicit.stat_lightning', text: 'Adds 1 to 5 Lightning Damage' }
    ]
  };
  const result = buildHighlightRegex({ stats, listing });
  const copiedItem = [
    'Humming Bloodletting Dagger',
    'Physical Damage: 13-34',
    'Lightning Damage: 1-5 (lightning)',
    'Critical Hit Chance: 15.00%',
    'Attacks per Second: 1.70',
    'Ambushing Hits with this Weapon inflict Corrupted Blood on',
    'Hit equal to 25(21-37)% of Damage dealt',
    'Adds 1 to 5(4-6) Lightning Damage',
    'Note: ~b/o 1 regal'
  ].join('\n');
  assert.equal(result.matchedStats, 2);
  assert.equal(result.regex.length <= MAX_REGEX_LENGTH, true);
  assert.equal(matchesStashRegex(result.regex, copiedItem), true);
  assert.equal(result.regex.includes('"[0-9.()-]+%"'), true);
  assert.equal(result.regex.includes('""'), false);
  assert.equal(matchesStashRegex(result.regex, copiedItem.replaceAll('(21-37)', '').replaceAll('(4-6)', '')), true);
});

test('a refreshed listing roll gets its own highlight regex from the same used stats', () => {
  const stats = [{ id: 'explicit.stat_life', text: '# to maximum Life' }];
  const first = buildHighlightRegex({
    stats,
    listing: { mods: [{ statId: 'explicit.stat_life', text: '86 to maximum Life' }] }
  });
  const refreshed = buildHighlightRegex({
    stats,
    listing: { mods: [{ statId: 'explicit.stat_life', text: '104 to maximum Life' }] }
  });
  assert.equal(new RegExp(first.terms[0], 'i').test('86 to maximum Life'), true);
  assert.equal(new RegExp(first.terms[0], 'i').test('104 to maximum Life'), true);
  assert.equal(new RegExp(refreshed.terms[0], 'i').test('104 to maximum Life'), true);
});

test('falls back to concrete mods or the item type when stats are pseudo/unmatched', () => {
  const fromMod = buildHighlightRegex({
    stats: [{ id: 'pseudo.stat_total_res', text: '#% total to Fire Resistance' }],
    listing: { mods: [{ statId: 'explicit.stat_fire', text: '+34% to Fire Resistance' }] }
  });
  assert.equal(matchesStashRegex(fromMod.regex, '+34% to Fire Resistance'), true);
  assert.equal(fromMod.matchedStats, 0);

  const fromType = buildHighlightRegex({ stats: [], listing: { typeLine: 'Breach Tablet', mods: [] } });
  assert.equal(matchesStashRegex(fromType.regex, 'Breach Tablet'), true);
});
