import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POE2_CATEGORIES,
  TABLET_TYPES,
  buildRegex,
  parseSavedRegex,
  wantedAffixGroups
} from '../src/renderer/js/regex-core.js';
import POE2_AFFIXES from '../src/renderer/js/regex-affixes-poe2.js';

const tablet = POE2_CATEGORIES.find((entry) => entry.id === 'tablet');
const tabletTokens = POE2_AFFIXES.find((entry) => entry.name === 'tablet').tokens;
const byId = new Map(tabletTokens.map((token) => [token.id, token]));
const byRegex = new Map(tabletTokens.map((token) => [token.regex, token]));

function terms(regex) {
  return [...regex.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1]);
}

function matches(regex, lines) {
  return terms(regex).every((term) => {
    const hide = term.startsWith('!');
    const pattern = new RegExp(hide ? term.slice(1) : term, 'i');
    const hit = lines.some((line) => pattern.test(line));
    return hide ? !hit : hit;
  });
}

function presetState(preset) {
  const affixes = new Map();
  for (const group of preset.wantGroups || []) {
    for (const id of group.ids) {
      assert.ok(byId.has(id), `${preset.id}: tablet token ${id} must exist`);
      affixes.set(id, true);
    }
  }
  return {
    category: 'tablet',
    core: { base: 'Tablet', baseToggle: true, ...(preset.core || {}) },
    types: new Set(preset.types || []),
    affixes,
    affixGroups: (preset.wantGroups || []).map((group) => ({ label: group.label, ids: group.ids.slice() })),
    avoid: new Map(),
    hideT17: false,
    sockets: { links: 0, r: 0, g: 0, b: 0 },
    affixSearch: '',
    mode: preset.mode || 'any',
    custom: '',
    extraRaw: []
  };
}

function sampleLine(token) {
  return token.text.replace(/#/g, '37');
}

function typeLine(preset) {
  const key = preset.types?.[0];
  const label = TABLET_TYPES.find(([entry]) => entry === key)?.[1] || '';
  return label ? `${label} Tablet` : '';
}

test('tablet recipes use real Tablet tokens and each active group is an AND-of-OR requirement', () => {
  assert.equal(byId.size, 97);
  assert.ok(tablet.presets.length >= 19);
  assert.deepEqual([...new Set(tablet.presets.map((preset) => preset.group))], ['Universal', 'Ritual', 'Delirium', 'Breach', 'Temple', 'Abyss', 'Expedition']);
  assert.equal(new Set(tablet.presets.map((preset) => preset.id)).size, tablet.presets.length, 'recipe ids are unique');
  assert.ok(tablet.presets.every((preset) => preset.group && preset.label && preset.hint && preset.wantGroups?.length), 'every recipe is named, grouped, described and populated');

  for (const preset of tablet.presets) {
    const state = presetState(preset);
    const regex = buildRegex({ active: tablet, state, affixTokens: tabletTokens, gameProfile: 'poe2' });
    assert.ok(regex.length > 0 && regex.length <= 250, `${preset.id}: ${regex.length}/250`);
    const groupCount = wantedAffixGroups(state).filter((group) => group.explicit).length;
    const expectedTerms = (preset.types?.length ? 2 : 1) + groupCount; // base + optional type + one quoted term per rule group
    assert.equal(terms(regex).length, expectedTerms, `${preset.id}: one quoted alternation per group`);

    const base = typeLine(preset) || 'Tablet';
    const positive = [base, ...preset.wantGroups.map((group) => sampleLine(byId.get(group.ids[0])))];
    assert.equal(terms(regex)[0], 'Tablet');
    if (preset.types?.length) assert.ok(new RegExp(terms(regex)[1], 'i').test(base), `${preset.id}: type term matches its base`);
    assert.ok(matches(regex, positive), `${preset.id}: one modifier from every group satisfies the recipe`);

    for (let index = 0; index < preset.wantGroups.length; index += 1) {
      const missing = positive.filter((_line, lineIndex) => lineIndex !== index + 1);
      if (preset.wantGroups.length > 1) assert.equal(matches(regex, missing), false, `${preset.id}: omitting a required group does not match`);
      for (const id of preset.wantGroups[index].ids.slice(1)) {
        const alternative = [...positive];
        alternative[index + 1] = sampleLine(byId.get(id));
        assert.ok(matches(regex, alternative), `${preset.id}: ${id} is an OR alternative in its group`);
      }
    }
  }
});

test('Tablet group terms use the existing PoE AND-of-quoted-OR syntax and round-trip', () => {
  const preset = tablet.presets.find((entry) => entry.id === 'tablet-ritual-jackpot-support');
  const state = presetState(preset);
  const regex = buildRegex({ active: tablet, state, affixTokens: tabletTokens, gameProfile: 'poe2' });
  assert.equal(regex, '"Tablet" "tual" "allow" "be om|ferri|ling favours at|sacri"');
  assert.equal(matches(regex, ['Ritual Tablet', 'Ritual Altars in Map allow rerolling Favours an additional time']), false, 'the jackpot alone is not enough');
  assert.ok(matches(regex, ['Ritual Tablet', 'Ritual Altars in Map allow rerolling Favours an additional time', 'Ritual Favours in Map have 20% increased chance to be Omens']));
  assert.ok(matches(regex, ['Ritual Tablet', 'Ritual Altars in Map allow rerolling Favours an additional time', 'Deferring Favours at Ritual Altars in Map costs 15% reduced Tribute']));
  assert.equal(matches(regex, ['Ritual Tablet', 'Ritual Favours in Map have 20% increased chance to be Omens']), false, 'support alone is not enough');

  const parsed = parseSavedRegex({ regex, tokensFor: (active) => active.id === 'tablet' ? tabletTokens : [], preferredProfile: 'poe2', preferredCategoryId: 'tablet' });
  assert.equal(parsed.exact, true);
  assert.equal(parsed.profile, 'poe2');
  assert.equal(parsed.categoryId, 'tablet');
  assert.equal(parsed.state.affixGroups.length, 2);
  assert.deepEqual(parsed.state.affixGroups[0].ids, [941099]);
  assert.deepEqual(parsed.state.affixGroups[1].ids, [941100, 941044, 941096, 941094]);
  const rebuilt = buildRegex({ active: tablet, state: parsed.state, affixTokens: tabletTokens, gameProfile: 'poe2' });
  assert.equal(rebuilt, regex);
});

test('wantedAffixGroups keeps legacy Any/All and adds manually wanted modifiers as required extras', () => {
  const base = { affixes: new Map([[1, true], [2, true]]), mode: 'any' };
  assert.deepEqual(wantedAffixGroups(base).map((group) => group.ids), [[1, 2]]);
  assert.deepEqual(wantedAffixGroups({ ...base, affixGroups: [] }).map((group) => group.ids), [[1, 2]]);
  assert.deepEqual(wantedAffixGroups({ ...base, mode: 'all' }).map((group) => group.ids), [[1], [2]]);
  const explicit = wantedAffixGroups({ affixes: new Map([[1, true], [2, true], [3, true], [4, true]]), mode: 'any', affixGroups: [{ label: 'Anchor', ids: [1, 2] }, { label: 'Support', ids: [2, 3] }] });
  assert.deepEqual(explicit.map((group) => [group.label, group.ids, group.explicit]), [
    ['Anchor', [1, 2], true],
    ['Support', [3], true],
    ['Also required', [4], true]
  ], 'duplicate ids do not satisfy two groups; uncovered manual picks become their own group');
  assert.deepEqual(explicit.map((group) => group.role), ['any', 'any', 'required'], 'an OR group stays an OR group even when only one alternative remains');
  assert.deepEqual(wantedAffixGroups({ affixes: new Map([[1, true]]), mode: 'any', affixGroups: [{ label: 'Support', role: 'any', ids: [1] }] }).map((group) => group.role), ['any']);
  assert.deepEqual(wantedAffixGroups({ affixes: new Map(), mode: 'any', affixGroups: [{ ids: [99] }] }), []);
});

test('unknown references fail loudly in recipe tests, not in users’ selection', () => {
  for (const preset of tablet.presets) {
    for (const group of preset.wantGroups || []) {
      assert.ok(group.ids.length > 0, `${preset.id} has an empty group`);
      for (const id of group.ids) assert.match(String(byId.get(id)?.regex || ''), /\S/, `${preset.id}: ${id}`);
    }
  }
  for (const regex of ['be om', 'ferri', 'ling favours at', 'sacri', 'allow']) assert.ok(byRegex.has(regex));
});
