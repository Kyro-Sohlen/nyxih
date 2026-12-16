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
