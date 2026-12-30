import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { wantedAffixGroups } from '../src/renderer/js/regex-core.js';

/**
 * Source-level checks for the Regex Builder's two-column Modifiers area.
 *
 * The renderer module boots against a live DOM, so instead of importing it we
 * extract its pure helpers and click handlers from source and run them with
 * tiny stubs. That keeps the tests honest about ordering/clearing behaviour
 * without pulling Electron or a DOM shim into the node test matrix.
 */

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const js = read('src/renderer/js/regex-builder-window.js');
const css = read('src/renderer/styles/regex-builder.css');

const HANDLER = {
  clearAll: "main.querySelector('#rb-clear-all')?.addEventListener('click', () => {",
  remove: "main.querySelector('#rb-selected-list')?.addEventListener('click', (event) => {",
  want: "main.querySelectorAll('[data-affix]').forEach((button) => button.addEventListener('click', () => {",
  avoid: "main.querySelectorAll('[data-avoid]').forEach((button) => button.addEventListener('click', () => {",
  search: "main.querySelector('#rb-affix-search')?.addEventListener('input', (event) => {"
};

function skipQuoted(source, start) {
  const quote = source[start];
  let index = start + 1;
  while (index < source.length) {
    const char = source[index];
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === quote) return index + 1;
    if (quote === '`' && char === '$' && source[index + 1] === '{') {
      index = matchingDelimiter(source, index + 1);
      continue;
    }
    index += 1;
  }
  throw new Error('Unterminated string literal while extracting renderer source');
}

function matchingDelimiter(source, openIndex) {
  const pairs = { '{': '}', '(': ')', '[': ']' };
  const open = source[openIndex];
  const close = pairs[open];
  assert.ok(close, `Unsupported delimiter ${open}`);
  let depth = 0;
  let index = openIndex;
  while (index < source.length) {
    const char = source[index];
    if (char === "'" || char === '"' || char === '`') {
      index = skipQuoted(source, index);
      continue;
    }
    if (char === '/' && source[index + 1] === '/') {
      const newline = source.indexOf('\n', index + 2);
      index = newline === -1 ? source.length : newline + 1;
      continue;
    }
    if (char === '/' && source[index + 1] === '*') {
      const end = source.indexOf('*/', index + 2);
      index = end === -1 ? source.length : end + 2;
      continue;
    }
    if (char === open) depth += 1;
    else if (char === close) {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
    index += 1;
  }
  throw new Error(`Unbalanced ${open}${close} while extracting renderer source`);
}

function extractFunctionBody(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `function ${name} not found`);
  const brace = source.indexOf(') {', start);
  assert.notEqual(brace, -1, `body of ${name} not found`);
  const open = brace + 2;
  return source.slice(open + 1, matchingDelimiter(source, open) - 1);
}

function extractBlockBody(source, marker) {
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `handler not found: ${marker}`);
  const open = start + marker.length - 1;
  assert.equal(source[open], '{', `marker does not end in an opening brace: ${marker}`);
  return source.slice(open + 1, matchingDelimiter(source, open) - 1);
}

function compile(body, params, returnName) {
  return new Function(`return function ${returnName}(${params.join(', ')}) {\n${body}\n};`)();
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function ruleBody(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `missing CSS rule for ${selector}`);
  return match[1];
}

test('Modifiers area splits into available and added columns', () => {
  assert.match(js, /class="rb-affix-split"/);
  const splitAt = js.indexOf('class="rb-affix-split"');
  const leftAt = js.indexOf('class="rb-affix-col rb-affix-col-left"');
  const listAt = js.indexOf('id="rb-affix-list"');
  const rightAt = js.indexOf('class="rb-affix-col rb-affix-col-right"');
  const countAt = js.indexOf('id="rb-affix-count"');
  const clearAt = js.indexOf('id="rb-clear-all"');
  const selectedAt = js.indexOf('id="rb-selected-list"');
  assert.ok(splitAt > 0 && leftAt > splitAt && listAt > leftAt, 'left column should hold the available list');
  assert.ok(rightAt > listAt && countAt > rightAt && clearAt > rightAt && selectedAt > clearAt, 'right column should hold counts, Clear all and the added list');

  const leftMarkup = js.slice(leftAt, rightAt);
  assert.match(leftMarkup, /id="rb-affix-list"/);
  assert.match(leftMarkup, /data-affix-row="\$\{token\.id\}"/);
  assert.match(leftMarkup, /data-affix="\$\{token\.id\}"/);
  assert.match(leftMarkup, /data-avoid="\$\{token\.id\}"/);
  assert.doesNotMatch(leftMarkup, /id="rb-selected-list"/);

  const sectionEnd = js.indexOf('</section>`', rightAt);
  assert.ok(sectionEnd > selectedAt, 'modifiers section boundary not found');
  const rightMarkup = js.slice(rightAt, sectionEnd);
  assert.match(rightMarkup, /<h4>Added<\/h4>/);
  assert.match(rightMarkup, /id="rb-affix-count"/);
  assert.match(rightMarkup, /id="rb-clear-all"/);
  assert.match(rightMarkup, /id="rb-selected-list"/);
  assert.match(rightMarkup, /selectedListHtml\(selectedEntries\)/);
  assert.doesNotMatch(rightMarkup, /id="rb-affix-list"/);
  assert.doesNotMatch(rightMarkup, /visibleAffixes/);

  // Search, quick-avoid, match mode and hide-T17 stay full width above the split.
  assert.ok(js.indexOf('class="rb-mod-mode"') < splitAt);
  assert.ok(js.indexOf('class="rb-quick-avoid"') < splitAt);
  assert.ok(js.indexOf('class="rb-list-tools"') < splitAt);
  assert.ok(js.indexOf('id="rb-affix-search"') < splitAt);
  assert.ok(js.indexOf('id="rb-hide-t17"') < splitAt);

  assert.match(js, /id="rb-clear-all"[^>]*title="Clear all wanted and avoided modifiers"[^>]*aria-label="Clear all wanted and avoided modifiers"[^>]*>Clear all<\/button>/);
  assert.match(js, /selectedEntries\.length && !state\.templateLocked \? '' : ' disabled'/);
  for (const id of ['rb-affix-list', 'rb-selected-list', 'rb-clear-all', 'rb-affix-count']) {
    assert.equal(js.split(`id="${id}"`).length - 1, 1, `#${id} should be rendered exactly once`);
  }
  assert.match(js, /data-selected-affix="\$\{esc\(token\.id\)\}"/);
  assert.match(js, /data-selected-kind="\$\{kind\}"/);
  assert.match(js, /data-remove-affix="\$\{esc\(token\.id\)\}"/);
  assert.match(js, /data-remove-kind="\$\{kind\}"/);
  assert.match(js, /Nothing added yet/);
  assert.match(js, /availableAffixes\.length \|\| selectedEntries\.length \?/);
});

test('Added rows are built from both wanted and avoided maps, wanted first', () => {
  const body = extractFunctionBody(js, 'selectedAffixEntries');
  assert.doesNotMatch(body, /affixSearch|hideT17|visibleAffixes|availableAffixes/);
  const selectedAffixEntries = compile(body, ['state', 'category', 'affixTokensFor', 'wantedAffixGroups'], 'selectedAffixEntries');
  const tokens = [
    { id: 1, name: 'One', text: 'One', regex: 'one' },
    { id: 2, name: 'Two', text: 'Two', regex: 'two' },
    { id: 3, name: 'Three', text: 'Three', regex: 'three' },
    { id: 4, name: 'Four', text: 'Four', regex: 'four' }
  ];
  const state = {
    affixes: new Map([[4, true], [1, true], [99, true]]),
    avoid: new Map([[2, true], [3, true], [98, true]]),
    affixSearch: 'zzz',
    hideT17: true
  };
  const entries = selectedAffixEntries(state, () => ({ id: 'test' }), () => tokens, wantedAffixGroups);
  assert.deepEqual(
    entries.map(({ token, kind }) => [token.id, kind]),
    [[4, 'want'], [1, 'want'], [2, 'avoid'], [3, 'avoid']]
  );
});

test('Added rows show a badge, name and remove button; empty state is clear', () => {
  const htmlBody = extractFunctionBody(js, 'selectedAffixHtml');
  const affixMarker = compile(extractFunctionBody(js, 'affixMarker'), ['token'], 'affixMarker');
  const renderRow = compile(htmlBody, ['esc', 'affixMarker', '{ token, kind, locked }'], 'selectedAffixHtml');

  const avoided = renderRow(escapeHtml, affixMarker, { token: { id: 2, name: 'of "Testing"', text: 'ignored text', regex: 'te"st' }, kind: 'avoid' });
  assert.match(avoided, /class="rb-selected is-avoid"/);
  assert.match(avoided, /data-selected-affix="2"/);
  assert.match(avoided, /data-selected-kind="avoid"/);
  assert.match(avoided, /data-remove-affix="2"/);
  assert.match(avoided, /data-remove-kind="avoid"/);
  assert.match(avoided, />Avoided</);
  assert.match(avoided, /title="of &quot;Testing&quot;"/);
  assert.match(avoided, /title="te&quot;st"/);
  assert.match(avoided, /title="Remove of &quot;Testing&quot; from avoided"/);
  assert.match(avoided, /aria-label="Remove of &quot;Testing&quot; from avoided"/);
  assert.match(avoided, /×<\/button>/);

  const wanted = renderRow(escapeHtml, affixMarker, { token: { id: 7, name: '', text: 'Long modifier name', regex: 'ln' }, kind: 'want' });
  assert.match(wanted, /class="rb-selected is-want"/);
  assert.match(wanted, /data-selected-affix="7"/);
  assert.match(wanted, /data-selected-kind="want"/);
  assert.match(wanted, /data-remove-affix="7"/);
  assert.match(wanted, />Wanted</);
  assert.match(wanted, />Long modifier name</);
  assert.match(wanted, /from wanted/);

  const listBody = extractFunctionBody(js, 'selectedListHtml');
  const renderList = compile(listBody, ['selectedAffixHtml', 'esc', 'entries'], 'selectedListHtml');
  const rowStub = (entry) => `[${entry.token.id}:${entry.kind}]`;
  assert.match(renderList(rowStub, escapeHtml, []), /rb-selected-empty/);
  assert.match(renderList(rowStub, escapeHtml, []), /Nothing added yet/);
  assert.equal(
    renderList(rowStub, escapeHtml, [{ token: { id: 1 }, kind: 'want' }, { token: { id: 2 }, kind: 'avoid' }]),
    '[1:want][2:avoid]'
  );
});

test('Regex Builder modifiers show a small matte P/S only when the dataset knows the affix type', () => {
  const affixMarker = compile(extractFunctionBody(js, 'affixMarker'), ['token'], 'affixMarker');
  assert.equal(affixMarker({ id: 1 }), '');
  assert.equal(affixMarker({ id: 2, prefix: undefined }), '');
  assert.match(affixMarker({ id: 3, affix: 'prefix' }), /<b class="rb-affix-tag is-prefix" title="Prefix" aria-label="Prefix">P<\/b>/);
  assert.match(affixMarker({ id: 4, affix: 'suffix' }), /<b class="rb-affix-tag is-suffix" title="Suffix" aria-label="Suffix">S<\/b>/);
  assert.match(affixMarker({ id: 5, prefix: true }), /class="rb-affix-tag is-prefix"[^>]*>P<\/b>/);
  assert.match(affixMarker({ id: 6, prefix: false }), /class="rb-affix-tag is-suffix"[^>]*>S<\/b>/);
  assert.match(js, /<strong>\$\{affixMarker\(token\)\}\$\{esc\(token\.name \|\| token\.text\)\}<\/strong>/);
  assert.match(js, /<strong title="\$\{esc\(label\)\}">\$\{affixMarker\(token\)\}\$\{esc\(label\)\}<\/strong>/);
  assert.match(css, /\.rb-affix-tag\s*\{[^}]*font:\s*600 13px\/1/);
  assert.match(css, /\.rb-affix-tag\.is-prefix\s*\{[^}]*var\(--poe-mod-prefix-matte\)/);
  assert.match(css, /\.rb-affix-tag\.is-suffix\s*\{[^}]*var\(--poe-mod-suffix-matte\)/);
});

test('Grouped recipes keep OR alternatives together under explicit AND headings', () => {
  const body = extractFunctionBody(js, 'selectedAffixEntries');
  const selectedAffixEntries = compile(body, ['state', 'category', 'affixTokensFor', 'wantedAffixGroups'], 'selectedAffixEntries');
  const tokens = [1, 2, 3, 4, 5].map((id) => ({ id, name: `Modifier ${id}`, regex: `rx${id}` }));
  const state = {
    affixes: new Map([[1, true], [2, true], [3, true], [4, true]]),
    affixGroups: [{ label: 'Jackpot', ids: [1] }, { label: 'Support', ids: [3, 4] }],
    avoid: new Map([[5, true]]),
    mode: 'any'
  };
  const entries = selectedAffixEntries(state, () => ({ id: 'tablet' }), () => tokens, wantedAffixGroups);
  assert.deepEqual(entries.map((entry) => [entry.token.id, entry.kind, entry.groupLabel || '', Boolean(entry.groupAny)]), [
    [1, 'want', 'Required', false],
    [2, 'want', 'Required', false],
    [3, 'want', 'Support', true],
    [4, 'want', 'Support', true],
    [5, 'avoid', '', false]
  ]);
  assert.equal(entries.filter((entry) => entry.kind === 'want' && entry.groupLabel === 'Required').every((entry) => entry.groupKey === 'want-required'), true);

  const listBody = extractFunctionBody(js, 'selectedListHtml');
  const renderList = compile(listBody, ['selectedAffixHtml', 'esc', 'entries'], 'selectedListHtml');
  const row = (entry) => `[${entry.token.id}:${entry.kind}]`;
  const html = renderList(row, escapeHtml, entries);
  assert.equal((html.match(/class="rb-rule-group"/g) || []).length, 2);
  assert.match(html, /<div class="rb-rule-group"><strong>Required<\/strong><span>required<\/span><\/div>\[1:want\]\[2:want\]/);
  assert.match(html, /<div class="rb-rule-group"><strong>Support<\/strong><span>any one matches<\/span><button class="rb-group-target[^>]*>Add here<\/button><\/div>\[3:want\]\[4:want\]/);
  assert.ok(html.endsWith('[5:avoid]'), 'avoid entries stay after wanted groups without a rule heading');
});

test('Tablet recipes expose grouped subcategories and mark the loaded recipe', () => {
  const presetHtml = compile(extractFunctionBody(js, 'presetHtml'), ['preset', 'state', 'esc'], 'presetHtml');
  const presetsHtml = compile(extractFunctionBody(js, 'presetsHtml'), ['active', 'state', 'esc', 'presetHtml'], 'presetsHtml');
  const active = {
    presets: [
      { id: 'u', group: 'Universal', label: 'Universal', hint: 'U' },
      { id: 'r1', group: 'Ritual', label: 'Ritual one', hint: 'R' },
      { id: 'r2', group: 'Ritual', label: 'Ritual two', hint: 'R' },
      { id: 'b', group: 'Breach', label: 'Breach', hint: 'B' }
    ]
  };
  const state = { preset: 'r1', presetGroup: 'Ritual' };
  const ritual = presetsHtml(active, state, escapeHtml, (preset) => presetHtml(preset, state, escapeHtml));
  for (const group of ['all', 'Universal', 'Ritual', 'Breach']) assert.match(ritual, new RegExp(`data-preset-group="${group}"`));
  assert.equal((ritual.match(/data-preset="r\d"/g) || []).length, 2, 'only the chosen subcategory is shown');
  assert.equal(ritual.includes('data-preset="b"'), false);
  assert.match(ritual, /class="rb-preset is-active" data-preset="r1"/);
  assert.match(ritual, /data-preset-group="Ritual"[^>]*aria-pressed="true"[^>]*>Ritual</);
  state.presetGroup = 'all';
  const all = presetsHtml(active, state, escapeHtml, (preset) => presetHtml(preset, state, escapeHtml));
  assert.equal((all.match(/data-preset="/g) || []).length, 4);
  state.presetGroup = 'missing';
  assert.equal((presetsHtml(active, state, escapeHtml, (preset) => presetHtml(preset, state, escapeHtml)).match(/data-preset="/g) || []).length, 4, 'unknown tab falls back to all');
  assert.match(js, /main\.querySelectorAll\('\[data-preset-group\]'\)/);
  assert.match(js, /id="rb-template-toggle"/);
  assert.match(js, /aria-expanded="\$\{state\.showPresets\}"/);
  assert.match(js, /state\.showPresets \? presetsHtml\(active\) : ''/, 'template cards stay behind a closed picker by default');
  assert.match(js, /state\.showPresets = !state\.showPresets/);
  assert.match(js, /state\.showPresets = false/);
  assert.match(js, /state\.presetGroup = 'Universal'/);
  assert.match(css, /\.rb-preset-tabs\s*\{/);
  assert.match(css, /\.rb-template-toggle\s*\{/);
  assert.match(ruleBody('.rb-preset.is-active'), /--brass-soft/);
  assert.match(ruleBody('.rb-rule-group'), /font:\s*600 13px/);
  assert.match(css, /\.rb-group-mode-note\s*\{/);
});

test('Built-in recipes are read-only until Edit a copy creates an unsaved editable copy', () => {
  const presetHtml = compile(extractFunctionBody(js, 'presetHtml'), ['preset', 'state', 'esc'], 'presetHtml');
  const lockedHtml = presetHtml({ id: 'built-in', label: 'Ritual Jackpot', hint: 'Read-only', wantGroups: [{ label: 'Jackpot', ids: [941099] }] }, { preset: 'built-in' }, escapeHtml);
  assert.match(lockedHtml, /class="rb-preset is-active is-template"/);
  assert.match(lockedHtml, /title="Built-in read-only template/);
  assert.match(lockedHtml, /<em class="rb-preset-lock">Read-only template<\/em>/);
  const editableHtml = presetHtml({ id: 'old', label: 'Old preset', hint: 'Editable' }, { preset: '' }, escapeHtml);
  assert.doesNotMatch(editableHtml, /is-template|rb-preset-lock/);

  const editCopy = compile(extractFunctionBody(js, 'editTemplateCopy'), ['state', 'category', 'autoName', 'renderMain', 'note'], 'editTemplateCopy');
  const state = { templateLocked: true, preset: 'ritual-jackpot', name: '', copySource: '', editingId: 'old-id', editingName: 'Old', affixGroups: [] };
  const notes = [];
  let rendered = 0;
  const result = editCopy(
    state,
    () => ({ presets: [{ id: 'ritual-jackpot', label: 'Ritual Jackpot' }] }),
    () => 'Tablets · Ritual Jackpot',
    () => { rendered += 1; },
    (message) => notes.push(message)
  );
  assert.equal(result, true);
  assert.equal(state.templateLocked, false);
  assert.equal(state.copySource, 'Ritual Jackpot');
  assert.equal(state.preset, '', 'the editable copy is no longer the built-in template');
  assert.equal(state.name, 'Tablets · Ritual Jackpot (copy)');
  assert.equal(state.editingId, '', 'the copy has not been saved yet');
  assert.equal(rendered, 1);
  assert.match(notes[0], /original template is unchanged/);
  assert.equal(editCopy(state, () => ({ presets: [] }), () => '', () => { rendered += 1; }, () => {}), false, 'a second click cannot recopy an unlocked state');
  assert.equal(rendered, 1);

  assert.match(js, /Built-in template · read-only/);
  assert.match(js, /Editing a new copy of <strong>/);
  assert.match(js, /id="rb-edit-copy" type="button">Edit a copy<\/button>/);
  assert.match(js, /id="rb-save" type="button">Save copy<\/button>/);
  assert.match(js, /state\.templateLocked \? '<div class="rb-editing-bar rb-template-lock-bar"/);
  assert.match(js, /input\[data-core\], #rb-base, #rb-name, \[data-type\], \[data-affix-mode\], \[data-quick-avoid\], \[data-socket\], #rb-custom/);
  assert.match(js, /state\.templateLocked\s*\? '<span class="rb-affix-seg rb-affix-lock"/);
  assert.match(js, /const savingTemplateCopy = state\.templateLocked \|\| Boolean\(state\.copySource\)/);
  assert.match(js, /Saved an editable copy to/);
  assert.match(css, /\.rb-preset-lock\s*\{/);
  assert.match(css, /\.rb-affix-lock\s*\{/);
});

test('Counters, Clear all state and the added list refresh without a full render', () => {
  const refreshBody = extractFunctionBody(js, 'refreshPreview');
  const refreshPreview = compile(refreshBody, ['buildRegex', 'document', 'selectedAffixEntries', 'autoName'], 'refreshPreview');
  const runRefresh = (entries) => {
    const elements = {
      'rb-preview': { textContent: '' },
      'rb-length': { textContent: '', classList: { toggle() {} } },
      'rb-affix-count': { textContent: '' },
      'rb-clear-all': { disabled: true },
      'rb-name': { placeholder: '' }
    };
    refreshPreview(
      () => 'abc',
      { getElementById: (id) => elements[id] || null },
      () => entries,
      () => 'Generated name'
    );
    return elements;
  };

  const withSelection = runRefresh([
    { token: { id: 1 }, kind: 'want' },
    { token: { id: 2 }, kind: 'want' },
    { token: { id: 3 }, kind: 'avoid' }
  ]);
  assert.equal(withSelection['rb-preview'].textContent, 'abc');
  assert.equal(withSelection['rb-length'].textContent, '3/250');
  assert.equal(withSelection['rb-affix-count'].textContent, '2 wanted · 1 avoided');
  assert.equal(withSelection['rb-clear-all'].disabled, false);

  const empty = runRefresh([]);
  assert.equal(empty['rb-affix-count'].textContent, '0 wanted · 0 avoided');
  assert.equal(empty['rb-clear-all'].disabled, true);

  const listBody = extractFunctionBody(js, 'renderSelectedList');
  const renderSelectedList = compile(listBody, ['document', 'selectedListHtml', 'selectedAffixEntries'], 'renderSelectedList');
  const target = { innerHTML: '' };
  renderSelectedList(
    { getElementById: (id) => (id === 'rb-selected-list' ? target : null) },
    (entries) => `rendered:${entries.length}`,
    () => [{ token: { id: 1 }, kind: 'want' }]
  );
  assert.equal(target.innerHTML, 'rendered:1');
  assert.doesNotThrow(() => renderSelectedList({ getElementById: () => null }, () => 'unused', () => []));
});

test('Clear all clears wanted, avoided and recipe-group state, then syncs both columns', () => {
  const body = extractBlockBody(js, HANDLER.clearAll);
  const runClear = new Function('state', 'main', 'syncModifierRow', 'renderSelectedList', 'refreshPreview', body);
  const core = { rare: true };
  const types = new Set(['expedition']);
  const sockets = { links: 4 };
  const state = {
    affixes: new Map([[1, true], [3, true]]),
    affixGroups: [{ label: 'Anchor', ids: [1, 3] }],
    avoid: new Map([[2, true]]),
    affixSearch: 'regen',
    custom: 'Breach',
    core,
    types,
    sockets,
    mode: 'all',
    hideT17: true,
    name: 'keep me',
    preset: 'p1'
  };
  const rows = [{ dataset: { affixRow: '1' } }, { dataset: { affixRow: '2' } }, { dataset: { affixRow: '3' } }];
  const selectorCalls = [];
  const calls = [];
  const main = {
    querySelectorAll: (selector) => {
      selectorCalls.push(selector);
      return rows;
    }
  };
  runClear(
    state,
    main,
    (row) => calls.push(['sync', row]),
    () => calls.push('list'),
    () => calls.push('preview')
  );

  assert.equal(state.affixes.size, 0, 'wanted map should be cleared');
  assert.equal(state.avoid.size, 0, 'avoided map should be cleared');
  assert.deepEqual(state.affixGroups, [], 'recipe groups should not survive Clear all');
  assert.deepEqual(selectorCalls, ['[data-affix-row]']);
  assert.deepEqual(calls, [['sync', rows[0]], ['sync', rows[1]], ['sync', rows[2]], 'list', 'preview']);
  assert.equal(state.affixSearch, 'regen', 'search text must survive Clear all');
  assert.equal(state.custom, 'Breach', 'extra text must survive Clear all');
  assert.equal(state.core, core);
  assert.deepEqual(state.core, { rare: true });
  assert.equal(state.types, types);
  assert.equal(state.sockets, sockets);
  assert.equal(state.mode, 'all');
  assert.equal(state.hideT17, true);
  assert.equal(state.name, 'keep me');
  assert.equal(state.preset, 'p1');

  const emptyState = { affixes: new Map(), avoid: new Map() };
  let touched = 0;
  runClear(
    emptyState,
    { querySelectorAll: () => { touched += 1; return []; } },
    () => { touched += 1; },
    () => { touched += 1; },
    () => { touched += 1; }
  );
  assert.equal(touched, 0, 'Clear all should be inert when nothing is selected');
});

test('Remove removes one modifier from both maps and syncs its left row', () => {
  const body = extractBlockBody(js, HANDLER.remove);
  const runRemove = new Function('state', 'main', 'syncModifierRow', 'renderSelectedList', 'refreshPreview', 'event', body);
  const state = {
    affixes: new Map([[1, true], [2, true]]),
    avoid: new Map([[2, true], [3, true]])
  };
  const row2 = { dataset: { affixRow: '2' } };
  const selectors = [];
  const main = {
    querySelector: (selector) => {
      selectors.push(selector);
      return row2;
    }
  };
  const synced = [];
  const renders = [];
  const closest = [];
  const event = {
    target: {
      closest: (selector) => {
        closest.push(selector);
        return selector === '[data-remove-affix]' ? { dataset: { removeAffix: '2' } } : null;
      }
    }
  };
  runRemove(
    state,
    main,
    (row) => synced.push(row),
    () => renders.push('list'),
    () => renders.push('preview'),
    event
  );

  assert.deepEqual([...state.affixes.keys()], [1]);
  assert.deepEqual([...state.avoid.keys()], [3]);
  assert.deepEqual(closest, ['[data-target-affix-group]', '[data-remove-affix]']);
  assert.deepEqual(selectors, ['[data-affix-row="2"]']);
  assert.deepEqual(synced, [row2]);
  assert.deepEqual(renders, ['list', 'preview']);

  // Clicking the panel background, or a bogus id, changes nothing.
  const inertState = { affixes: new Map([[1, true]]), avoid: new Map([[3, true]]) };
  let inertTouched = 0;
  runRemove(
    inertState,
    { querySelector: () => { inertTouched += 1; return null; } },
    () => { inertTouched += 1; },
    () => { inertTouched += 1; },
    () => { inertTouched += 1; },
    { target: { closest: () => null } }
  );
  runRemove(
    inertState,
    { querySelector: () => { inertTouched += 1; return null; } },
    () => { inertTouched += 1; },
    () => { inertTouched += 1; },
    () => { inertTouched += 1; },
    { target: { closest: () => ({ dataset: { removeAffix: 'nope' } }) } }
  );
  assert.equal(inertTouched, 0);
  assert.deepEqual([...inertState.affixes.keys()], [1]);
  assert.deepEqual([...inertState.avoid.keys()], [3]);

  const syncBody = extractBlockBody(js, 'const syncModifierRow = (row) => {');
  const runSync = new Function('state', 'row', syncBody);
  const toggles = [];
  const classList = (tag) => ({ toggle: (name, active) => toggles.push([tag, name, active]) });
  const wantButton = { classList: classList('want') };
  const avoidButton = { classList: classList('avoid') };
  const leftRow = {
    dataset: { affixRow: '2' },
    classList: classList('row'),
    querySelector: (selector) => (selector === '[data-affix]' ? wantButton : avoidButton)
  };
  runSync({ affixes: new Map([[2, true]]), avoid: new Map() }, leftRow);
  assert.deepEqual(toggles, [
    ['row', 'is-on', true],
    ['row', 'is-avoid', false],
    ['want', 'is-active', true],
    ['avoid', 'is-active', false]
  ]);
});

test('Want/Avoid toggles update the added list and preview without re-rendering main', () => {
  const wantBody = extractBlockBody(js, HANDLER.want);
  const avoidBody = extractBlockBody(js, HANDLER.avoid);
  assert.doesNotMatch(wantBody, /renderMain/);
  assert.doesNotMatch(avoidBody, /renderMain/);
  assert.match(wantBody, /renderSelectedList\(\)/);
  assert.match(wantBody, /refreshPreview\(\)/);
  assert.match(avoidBody, /renderSelectedList\(\)/);
  assert.match(avoidBody, /refreshPreview\(\)/);

  const runWant = new Function('state', 'button', 'syncModifierRow', 'renderSelectedList', 'refreshPreview', wantBody);
  const wantRow = { dataset: { affixRow: '5' } };
  const wantState = { affixes: new Map(), avoid: new Map([[5, true], [6, true]]) };
  const wantSynced = [];
  const wantRenders = [];
  const wantButton = {
    dataset: { affix: '5' },
    closest: (selector) => {
      assert.equal(selector, '.rb-affix');
      return wantRow;
    }
  };
  runWant(wantState, wantButton, (row) => wantSynced.push(row), () => wantRenders.push('list'), () => wantRenders.push('preview'));
  assert.deepEqual([...wantState.affixes.keys()], [5]);
  assert.equal(wantState.avoid.has(5), false);
  assert.equal(wantState.avoid.has(6), true);
  assert.deepEqual(wantSynced, [wantRow]);
  assert.deepEqual(wantRenders, ['list', 'preview']);
  runWant(wantState, wantButton, (row) => wantSynced.push(row), () => wantRenders.push('list'), () => wantRenders.push('preview'));
  assert.equal(wantState.affixes.has(5), false);
  assert.equal(wantState.avoid.has(5), false);
  assert.equal(wantSynced.length, 2);
  assert.deepEqual(wantRenders, ['list', 'preview', 'list', 'preview']);

  const runAvoid = new Function('state', 'button', 'syncModifierRow', 'renderSelectedList', 'refreshPreview', avoidBody);
  const avoidRow = { dataset: { affixRow: '5' } };
  const avoidState = { affixes: new Map([[5, true], [6, true]]), avoid: new Map() };
  const avoidSynced = [];
  const avoidRenders = [];
  const avoidButton = { dataset: { avoid: '5' }, closest: () => avoidRow };
  runAvoid(avoidState, avoidButton, (row) => avoidSynced.push(row), () => avoidRenders.push('list'), () => avoidRenders.push('preview'));
  assert.equal(avoidState.avoid.has(5), true);
  assert.equal(avoidState.affixes.has(5), false);
  assert.equal(avoidState.affixes.has(6), true);
  assert.deepEqual(avoidSynced, [avoidRow]);
  assert.deepEqual(avoidRenders, ['list', 'preview']);

  // Search only hides left rows; it never touches the added list or the preview.
  const searchBody = extractBlockBody(js, HANDLER.search);
  assert.doesNotMatch(searchBody, /renderMain|renderSelectedList|refreshPreview/);
  const runSearch = new Function('state', 'main', 'event', searchBody);
  const rows = [
    { textContent: 'of Flames Area has patches of Ignited Ground', hidden: false },
    { textContent: 'of Obstruction Monsters take reduced Extra Damage', hidden: false }
  ];
  const searchState = { affixSearch: '' };
  const searchMain = {
    querySelectorAll: (selector) => {
      assert.equal(selector, '[data-affix-row]');
      return rows;
    }
  };
  runSearch(searchState, searchMain, { target: { value: 'flames' } });
  assert.equal(searchState.affixSearch, 'flames');
  assert.deepEqual(rows.map((row) => row.hidden), [false, true]);
  runSearch(searchState, searchMain, { target: { value: '' } });
  assert.deepEqual(rows.map((row) => row.hidden), [false, false]);
});

test('The four mode buttons switch between flat matching and grouped Add targets', () => {
  const body = extractBlockBody(js, "main.querySelectorAll('[data-affix-mode]').forEach((button) => button.addEventListener('click', () => {");
  const beginGroupEditingBody = compile(extractFunctionBody(js, 'beginGroupEditing'), ['target', 'state'], 'beginGroupEditing');
  const runMode = new Function('state', 'button', 'beginGroupEditing', 'renderMain', body);
  let renders = 0;
  const state = { mode: 'any', affixes: new Map([[1, true], [2, true]]), affixGroups: [], groupTarget: '', anyGroupIndex: -1 };
  const beginGroupEditing = (target) => beginGroupEditingBody(target, state);
  runMode(state, { dataset: { affixMode: 'required' } }, beginGroupEditing, () => { renders += 1; });
  assert.equal(state.mode, 'any', 'entering grouped editing keeps the existing flat semantics');
  assert.deepEqual(state.affixGroups, [{ label: '', role: 'any', ids: [1, 2] }]);
  assert.equal(state.groupTarget, 'required');
  assert.equal(state.anyGroupIndex, -1, 'a Required target does not need an Any-one target yet');
  assert.equal(renders, 1);
  runMode(state, { dataset: { affixMode: 'anyone' } }, beginGroupEditing, () => { renders += 1; });
  assert.equal(state.groupTarget, 'anyone');
  assert.equal(state.anyGroupIndex, 0);
  assert.deepEqual(state.affixGroups, [{ label: '', role: 'any', ids: [1, 2] }], 'target changes never rewrite existing rules');
  runMode(state, { dataset: { affixMode: 'all' } }, beginGroupEditing, () => { renders += 1; });
  assert.equal(state.mode, 'all');
  assert.deepEqual(state.affixGroups, []);
  assert.equal(state.groupTarget, '');
  assert.equal(state.anyGroupIndex, -1);
  assert.equal(renders, 3);
  assert.match(js, /data-affix-mode="required"[^>]*title="New Add picks become separate required modifiers"/);
  assert.match(js, /data-affix-mode="anyone"[^>]*title="New Add picks become alternatives/);
  assert.match(js, /groupedEditing\s*\? `<span class="rb-affix-seg"><button type="button" class="rb-seg-add/);
  assert.match(js, /data-add-affix="\$\{token\.id\}"/);
});

test('Add goes to the chosen Required or Any one matches destination without duplicates', () => {
  const addGroupedAffixBody = compile(extractFunctionBody(js, 'addGroupedAffix'), ['id', 'state'], 'addGroupedAffix');
  const add = (state, id) => addGroupedAffixBody(id, state);
  const state = {
    groupTarget: 'required',
    anyGroupIndex: -1,
    affixes: new Map([[1, true]]),
    affixGroups: [{ label: 'Existing OR', role: 'any', ids: [1] }],
    avoid: new Map([[8, true]])
  };
  assert.equal(add(state, 2), true);
  assert.deepEqual(state.affixGroups, [{ label: 'Existing OR', role: 'any', ids: [1] }, { label: '', role: 'required', ids: [2] }], 'Required creates a separate AND requirement');
  assert.equal(state.affixes.has(2), true);
  assert.equal(add(state, 2), false, 'already selected is not added twice');

  state.groupTarget = 'anyone';
  state.anyGroupIndex = 0;
  assert.equal(add(state, 3), true);
  assert.deepEqual(state.affixGroups[0].ids, [1, 3], 'Any one matches appends an OR alternative to the active group');
  assert.equal(state.affixGroups.length, 2);

  const fresh = {
    groupTarget: 'anyone',
    anyGroupIndex: -1,
    affixes: new Map([[4, true]]),
    affixGroups: [{ label: '', role: 'required', ids: [4] }],
    avoid: new Map([[9, true]])
  };
  assert.equal(add(fresh, 5), true);
  assert.deepEqual(fresh.affixGroups, [{ label: '', role: 'required', ids: [4] }, { label: '', role: 'any', ids: [5] }], 'no existing OR group creates the first Any one matches group');
  assert.equal(fresh.anyGroupIndex, 1);
  assert.equal(fresh.avoid.has(9), true, 'an unrelated avoid stays untouched');
  assert.equal(add({ ...fresh, groupTarget: '' }, 6), false, 'flat mode never uses grouped Add');
});

test('CSS splits the area into two columns with independent, matching scroll areas', () => {
  const split = ruleBody('.rb-affix-split');
  assert.match(split, /display:\s*grid/);
  // Equal columns: both the available list and the added list carry long
  // quoted regex fragments, so the narrow right column used to truncate them.
  assert.match(split, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1fr\)/);
  assert.match(split, /gap:\s*10px/);
  assert.match(split, /align-items:\s*start/);

  const scroll = ruleBody('.rb-affix-list, .rb-selected-list');
  assert.match(scroll, /max-height:\s*300px/);
  assert.match(scroll, /overflow-y:\s*auto/);
  assert.match(scroll, /overflow-x:\s*hidden/);

  const rightPanel = ruleBody('.rb-affix-col-right');
  assert.match(rightPanel, /border:/);
  assert.match(rightPanel, /background:/);
  assert.match(ruleBody('.rb-selected-head'), /justify-content:\s*space-between/);
  assert.match(ruleBody('.rb-selected.is-want .rb-selected-badge'), /--brass-bright|--brass-line/);
  // Avoid uses the shared danger token now (theme-aware), not a hard-coded rose.
  assert.match(ruleBody('.rb-selected.is-avoid .rb-selected-badge'), /color:\s*var\(--danger\)/);
  assert.match(ruleBody('.rb-selected.is-avoid .rb-selected-badge'), /color-mix\(in srgb, var\(--danger\) 55%, transparent\)/);
  assert.match(ruleBody('.rb-selected-remove'), /width:\s*24px/);
  assert.match(ruleBody('.rb-selected-remove'), /height:\s*24px/);

  // Keep rows from forcing horizontal scroll inside the narrower left column.
  assert.match(ruleBody('.rb-affix'), /min-width:\s*0/);
  assert.match(ruleBody('.rb-affix code'), /text-overflow:\s*ellipsis/);
  assert.match(ruleBody('.rb-selected-copy'), /min-width:\s*0/);

  // New labels stay readable (nothing below 10px).
  for (const selector of [
    '.rb-col-head h4, .rb-selected-title h4',
    '.rb-clear-all',
    '.rb-selected-badge',
    '.rb-selected-copy strong',
    '.rb-selected-copy code',
    '.rb-selected-remove',
    '.rb-selected-empty'
  ]) {
    const rule = ruleBody(selector);
    const fontDeclarations = [...rule.matchAll(/(?:^|;)\s*font(?:-size)?\s*:\s*([^;]+)/g)].map((match) => match[1]);
    assert.ok(fontDeclarations.length > 0, `${selector} should declare a font size`);
    for (const declaration of fontDeclarations) {
      for (const size of declaration.matchAll(/(\d+(?:\.\d+)?)px/g)) {
        assert.ok(Number(size[1]) >= 10, `${selector} uses ${size[1]}px, below 10px`);
      }
    }
  }

  // Narrow windows stack the columns instead of squeezing them.
  const mediaStart = css.indexOf('@media (max-width: 900px)');
  assert.notEqual(mediaStart, -1, 'missing narrow-window media query');
  const media = css.slice(mediaStart);
  assert.match(media, /\.rb-affix-split\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(media, /\.rb-affix-list,\s*\.rb-selected-list\s*\{[^}]*max-height:\s*240px/);
});
