import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module from 'node:module';

/**
 * Regex categories live beside the user's regex files as a hidden manifest,
 * with each regex JSON carrying its category. The library module only needs
 * Electron's `app.getPath`, so stub that and exercise the real file I/O in a
 * throwaway library folder.
 */
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-regex-categories-'));
const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === 'electron') {
    return { app: { getPath: (name) => path.join(temp, name) } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const library = await import('../src/main/library.js');
library.configure(path.join(temp, 'library'));
const regexDir = path.join(temp, 'library', 'Regex');

function readFile(name) {
  return JSON.parse(fs.readFileSync(path.join(regexDir, name), 'utf8'));
}

test.after(() => {
  Module._load = originalLoad;
  fs.rmSync(temp, { recursive: true, force: true });
});

test('regex categories: create, assign, rename and delete without losing regexes', () => {
  const alpha = library.save('regex', { name: 'Alpha', body: 'alpha' });
  assert.equal(alpha.category, '');
  assert.deepEqual(library.regexCategories(), []);

  assert.deepEqual(library.saveRegexCategory({ name: 'Maps' }), {
    ok: true,
    categories: ['Maps'],
    name: 'Maps',
    created: true
  });
  assert.throws(() => library.saveRegexCategory({ name: 'maps' }), /already exists/i, 'duplicate names are case-insensitive');

  // Assigning an existing category canonicalises its casing; an unknown one is
  // added to the manifest automatically.
  const beta = library.save('regex', { name: 'Beta', body: 'beta', category: 'maps' });
  assert.equal(beta.category, 'Maps');
  const gamma = library.save('regex', { name: 'Gamma', body: 'gamma', category: 'Bosses' });
  assert.equal(gamma.category, 'Bosses');
  assert.deepEqual(library.regexCategories(), ['Maps', 'Bosses']);

  // The manifest is hidden from the regex list.
  assert.deepEqual(
    library.list('regex').map((item) => [item.name, item.category]).sort(),
    [
      ['Alpha', ''],
      ['Beta', 'Maps'],
      ['Gamma', 'Bosses']
    ]
  );
  assert.ok(fs.existsSync(path.join(regexDir, '.nyxih-categories.json')));

  // Rename updates both the manifest and every regex file.
  const renamed = library.saveRegexCategory({ name: 'Endgame Maps', oldName: 'Maps' });
  assert.equal(renamed.ok, true);
  assert.equal(renamed.renamed, 1);
  assert.deepEqual(library.regexCategories(), ['Endgame Maps', 'Bosses']);
  assert.equal(readFile('Beta.json').category, 'Endgame Maps');

  // A rename onto another existing category is rejected and changes nothing.
  assert.throws(
    () => library.saveRegexCategory({ name: 'Bosses', oldName: 'Endgame Maps' }),
    /already exists/i
  );
  assert.equal(readFile('Beta.json').category, 'Endgame Maps');

  // Deleting a category moves its regexes to Uncategorized and keeps the files.
  const removed = library.deleteRegexCategory('Bosses');
  assert.equal(removed.moved, 1);
  assert.deepEqual(library.regexCategories(), ['Endgame Maps']);
  assert.equal(readFile('Gamma.json').category, undefined);
  assert.equal(fs.existsSync(path.join(regexDir, 'Gamma.json')), true);

  // Empty categories can be created and survive without regexes; they can also
  // be renamed and deleted.
  library.saveRegexCategory({ name: 'Empty' });
  assert.deepEqual(library.regexCategories(), ['Endgame Maps', 'Empty']);
  library.saveRegexCategory({ name: 'Still Empty', oldName: 'Empty' });
  assert.deepEqual(library.regexCategories(), ['Endgame Maps', 'Still Empty']);
  library.deleteRegexCategory('Still Empty');
  assert.deepEqual(library.regexCategories(), ['Endgame Maps']);

  // Deleting the last category leaves every regex file intact and uncategorized.
  library.deleteRegexCategory('Endgame Maps');
  assert.deepEqual(library.regexCategories(), []);
  assert.equal(library.list('regex').every((item) => !item.category), true);
  assert.equal(library.list('regex').length, 3);
});

test('saving over an existing regex id updates the file instead of creating a copy', () => {
  const created = library.save('regex', {
    name: 'Editable waystones',
    body: '"Waystone" "y: r"',
    category: 'Maps'
  });
  assert.equal(library.list('regex').length, 4);

  const updated = library.save('regex', {
    id: created.id,
    name: 'Editable waystones',
    body: '"Waystone" "y: r" "m rar.*([6-9][0-9]|5[1-9]|50|[1-9][0-9]{2,})%"',
    category: 'Endgame'
  });
  assert.equal(updated.id, created.id);
  assert.equal(updated.body, '"Waystone" "y: r" "m rar.*([6-9][0-9]|5[1-9]|50|[1-9][0-9]{2,})%"');
  assert.equal(updated.category, 'Endgame');
  assert.equal(library.list('regex').length, 4, 'no duplicate file is created');
  assert.equal(readFile('Editable waystones.json').category, 'Endgame');

  const renamed = library.save('regex', {
    id: updated.id,
    name: 'Editable maps (renamed)',
    body: updated.body,
    category: 'Endgame'
  });
  assert.equal(renamed.id, 'Editable maps (renamed).json');
  assert.equal(fs.existsSync(path.join(regexDir, 'Editable waystones.json')), false, 'old file was renamed away');
  assert.equal(library.list('regex').length, 4, 'rename still does not duplicate');
  library.remove('regex', renamed.id);
  assert.equal(library.list('regex').length, 3);
});

test('regex palette narrows to a stacked, independently scrolling layout below ~280px', () => {
  const html = fs.readFileSync(new URL('../src/renderer/regex-palette.html', import.meta.url), 'utf8');
  const script = fs.readFileSync(new URL('../src/renderer/js/regex-palette.js', import.meta.url), 'utf8');

  // Above 280px the two-pane layout is unchanged: fixed 124px category rail
  // plus the flexible regex list, both scrolling vertically without sideways
  // overflow. Body is the query container (full window width) so the break
  // point lines up with the width the user resizes to in the standalone
  // window and in the one-DOM overlay host.
  assert.match(
    html,
    /body\s*\{[\s\S]*?overflow:\s*hidden;[\s\S]*?container-type:\s*inline-size;[\s\S]*?container-name:\s*palette;/
  );
  assert.match(html, /\.palette\s*\{[\s\S]*?padding:\s*27px 5px 5px;[\s\S]*?overflow:\s*hidden;[\s\S]*?-webkit-app-region:\s*drag;/);
  assert.match(
    html,
    /\.palette-cats,\s*\n\s*\.palette-regexes\s*\{[\s\S]*?min-height:\s*0;[\s\S]*?overflow-y:\s*auto;[\s\S]*?overflow-x:\s*hidden;/
  );
  assert.match(html, /\.palette-cats\s*\{[\s\S]*?flex:\s*0 0 124px;/);
  assert.match(html, /\.palette-regexes\s*\{[\s\S]*?flex:\s*1 1 auto;[\s\S]*?min-width:\s*0;/);
  assert.match(html, /\.palette-body\s*\{[\s\S]*?min-width:\s*0;/);

  // At 280px and below the category rail stacks above the regex list in one
  // full-width column. The rail is capped at 42% of the body height, so both
  // panes keep their own scrollbar at 140px window width.
  const narrow = html.match(/@container palette \(max-width: 280px\)\s*\{[\s\S]*?\n      \}/);
  assert.ok(narrow, 'narrow container query must exist');
  const css = narrow[0];
  assert.match(css, /\.palette-body\s*\{[\s\S]*?flex-direction:\s*column;[\s\S]*?gap:\s*4px;/);
  assert.match(
    css,
    /\.palette-cats\s*\{[\s\S]*?flex:\s*0 0 auto;[\s\S]*?width:\s*100%;[\s\S]*?max-height:\s*42%;[\s\S]*?border-right:\s*0;[\s\S]*?border-bottom:\s*1px solid var\(--stroke\);/
  );
  assert.match(css, /\.palette-regexes\s*\{[\s\S]*?flex:\s*1 1 0;[\s\S]*?width:\s*100%;[\s\S]*?min-height:\s*0;/);
  assert.match(css, /\.palette-cat\s*\{[\s\S]*?min-height:\s*25px;[\s\S]*?padding:\s*0 5px;/);
  assert.match(css, /\.regex\s*\{[\s\S]*?min-height:\s*28px;[\s\S]*?padding:\s*0 7px;/);

  // Full-width rows and ellipsis names mean nothing overflows horizontally;
  // the full category/regex name stays available through title tooltips.
  assert.match(html, /\.palette-cat\s*\{[\s\S]*?width:\s*100%;/);
  assert.match(html, /\.regex\s*\{[\s\S]*?width:\s*100%;[\s\S]*?overflow:\s*hidden;[\s\S]*?text-overflow:\s*ellipsis;/);
  assert.match(html, /\.palette-cat-name\s*\{[\s\S]*?overflow:\s*hidden;[\s\S]*?text-overflow:\s*ellipsis;[\s\S]*?white-space:\s*nowrap;/);
  assert.match(html, /\.regex-name\s*\{[\s\S]*?overflow:\s*hidden;[\s\S]*?text-overflow:\s*ellipsis;[\s\S]*?white-space:\s*nowrap;/);
  assert.match(script, /button\.title = label;/);
  assert.match(script, /button\.title = category \? `\$\{item\.name\} · \$\{category\}` : item\.name;/);

  // The title and close controls stay fixed in the top bar and clickable
  // (no-drag) at every width.
  assert.match(html, /<span class="palette-title">REGEX<\/span>/);
  assert.match(html, /<button class="close" id="regex-close" title="Close" aria-label="Close">×<\/button>/);
  assert.match(html, /\.close\s*\{[\s\S]*?-webkit-app-region:\s*no-drag;/);
  assert.match(html, /\.palette-body\s*\{[\s\S]*?-webkit-app-region:\s*no-drag;/);
  assert.match(script, /document\.getElementById\('regex-close'\)/);
  assert.match(script, /window\.nyxih\.regexHide\(\)/);

  // The stacked layout is only reachable if the palette window can actually
  // be narrowed below the 280px breakpoint (window.js owns the minimum; it was
  // lowered from 380px to 140px for this change).
  const windowSource = fs.readFileSync(new URL('../src/main/window.js', import.meta.url), 'utf8');
  const minWidth = Number((windowSource.match(/const REGEX_PALETTE = \{[^}]*?minWidth:\s*(\d+)/) || [])[1]);
  assert.ok(Number.isFinite(minWidth), 'REGEX_PALETTE.minWidth is defined in window.js');
  assert.ok(minWidth <= 280, `palette minWidth ${minWidth} must allow the narrow stacked layout`);
});
