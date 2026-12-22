import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildHighlightRegex, patternFromText, MAX_REGEX_LENGTH } = require(
  '../src/renderer/js/rapid-buy-regex.js'
);

test('trade stat templates become matching numeric-wildcard regexes', () => {
  const pattern = patternFromText('+#% to Fire Resistance');
  assert.match(pattern, /\[0-9\]\+/);
  assert.equal(new RegExp(pattern, 'i').test('+25% to Fire Resistance'), true);
  assert.equal(new RegExp(pattern, 'i').test('Cold Resistance'), false);
  assert.equal(new RegExp(patternFromText('Adds # to # Physical Damage'), 'i').test('Adds 8 to 14 Physical Damage'), true);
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
  const firstQuote = result.regex.indexOf('"');
  const secondQuote = result.regex.indexOf('"', firstQuote + 1);
  assert.notEqual(firstQuote, -1);
  assert.equal(result.regex.slice(firstQuote, secondQuote + 1).includes('Fire Resistance'), true);
  assert.equal(result.regex.includes('maximum Life'), true);
  assert.equal(new RegExp(result.terms[0], 'i').test(listing.mods[0].text), true);
  assert.equal(new RegExp(result.terms[1], 'i').test(listing.mods[1].text), true);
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
  assert.match(fromMod.regex, /Fire Resistance/);
  assert.equal(fromMod.matchedStats, 0);

  const fromType = buildHighlightRegex({ stats: [], listing: { typeLine: 'Breach Tablet', mods: [] } });
  assert.match(fromType.regex, /Breach Tablet/);
});
