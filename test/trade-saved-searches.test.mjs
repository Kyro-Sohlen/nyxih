import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  listSaved,
  saveSearch,
  updateSearch,
  arrangeSaved,
  importSharedSearches
} = require('../src/main/trade/search-service.js');

const state = {
  game: 'poe2',
  league: 'Standard',
  name: '',
  type: 'Daggers',
  status: 'securable',
  filters: {},
  stats: [],
  statGroups: []
};

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-saved-searches-'));
}

test('saved searches can be renamed, noted and updated from the current search state', () => {
  const dir = tempDir();
  try {
    const first = saveSearch(dir, {
      name: 'Daggers',
      state,
      category: 'Maps',
      icon: '',
      color: '#c9ccd1'
    });
    const second = saveSearch(dir, {
      name: 'Traps',
      state,
      category: '',
      icon: '',
      color: '#c9ccd1'
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);

    const renamed = updateSearch(dir, { id: first.item.id, name: 'Daggers and claws' });
    assert.equal(renamed.ok, true);
    assert.equal(renamed.item.name, 'Daggers and claws');

    const duplicate = updateSearch(dir, { id: first.item.id, name: 'traps' });
    assert.deepEqual({ ok: duplicate.ok, reason: duplicate.reason }, { ok: false, reason: 'duplicate' });

    const noted = updateSearch(dir, { id: first.item.id, note: 'Uses the current league' });
    assert.equal(noted.ok, true);
    assert.equal(noted.item.note, 'Uses the current league');

    const nextState = { ...state, game: 'poe1', league: 'Hardcore', type: 'Claws' };
    const updated = updateSearch(dir, { id: first.item.id, state: nextState });
    assert.equal(updated.ok, true);
    assert.equal(updated.item.state.type, 'Claws');
    assert.equal(updated.item.game, 'poe1');
    assert.equal(updated.item.league, 'Hardcore');

    const listed = listSaved(dir);
    assert.equal(listed.find((entry) => entry.id === first.item.id)?.note, 'Uses the current league');
    assert.equal(listed.find((entry) => entry.id === second.item.id)?.name, 'Traps');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('saved-search drag/drop arrangement persists order and category moves', () => {
  const dir = tempDir();
  try {
    const names = ['Daggers', 'Traps', 'Wands'];
    const saved = names.map((name) =>
      saveSearch(dir, { name, state, category: name === 'Wands' ? 'Casters' : '', icon: '', color: '#c9ccd1' })
    );
    assert.ok(saved.every((entry) => entry.ok));
    const [daggers, traps, wands] = saved.map((entry) => entry.item);

    const arranged = arrangeSaved(dir, {
      items: [
        { id: daggers.id, category: 'Melee' },
        { id: wands.id, category: 'Casters' },
        { id: traps.id, category: 'Traps' }
      ]
    });
    assert.equal(arranged.ok, true);
    const listed = listSaved(dir);
    assert.deepEqual(listed.map((entry) => entry.name), ['Daggers', 'Wands', 'Traps']);
    assert.equal(listed.find((entry) => entry.id === daggers.id)?.category, 'Melee');
    assert.equal(listed.find((entry) => entry.id === traps.id)?.category, 'Traps');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('saved searches persist direct folder placement and can be moved by edit', () => {
  const dir = tempDir();
  try {
    const created = saveSearch(dir, {
      name: 'Loose folder search',
      state,
      category: '',
      folderId: 'folder_abc_123',
      icon: '',
      color: '#c9ccd1'
    });
    assert.equal(created.ok, true);
    assert.equal(created.item.folderId, 'folder_abc_123');
    const moved = updateSearch(dir, {
      id: created.item.id,
      category: 'Casters',
      folderId: ''
    });
    assert.equal(moved.ok, true);
    assert.equal(moved.item.category, 'Casters');
    assert.equal(moved.item.folderId, '');
    const arranged = arrangeSaved(dir, {
      items: [{ id: created.item.id, category: '', folderId: 'folder_xyz_456' }]
    });
    assert.equal(arranged.ok, true);
    assert.equal(listSaved(dir)[0].category, '');
    assert.equal(listSaved(dir)[0].folderId, 'folder_xyz_456');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('shared folder import creates normal editable searches atomically and update replaces its old searches', () => {
  const dir = tempDir();
  try {
    const existing = saveSearch(dir, { name: 'Existing', state, category: 'Gear', folderId: 'folder_a' });
    const first = importSharedSearches(dir, {
      removeIds: [],
      items: [
        {
          name: 'Wand',
          category: 'Shared Gear',
          folderId: '',
          note: 'Creator note',
          icon: 'https://web.poecdn.com/wand.png',
          color: '#aabbcc',
          game: 'poe2',
          league: 'Standard',
          state: { ...state, type: 'Wands' }
        },
        {
          name: 'Loose jewel',
          category: '',
          folderId: 'folder_shared',
          state
        }
      ]
    });
    assert.equal(first.ok, true);
    assert.equal(first.items.length, 2);
    const imported = first.items.find((item) => item.name === 'Wand');
    assert.notEqual(imported.id, existing.item.id);
    assert.equal(imported.note, 'Creator note');
    assert.equal(imported.state.type, 'Wands');
    assert.equal(first.items.find((item) => item.name === 'Loose jewel').folderId, 'folder_shared');

    // Imported searches are ordinary records: rename and edits work normally.
    const renamed = updateSearch(dir, { id: imported.id, name: 'My changed wand', category: 'My category' });
    assert.equal(renamed.ok, true);
    assert.equal(renamed.item.name, 'My changed wand');

    const duplicate = importSharedSearches(dir, {
      removeIds: [],
      items: [{ name: 'existing', state }]
    });
    assert.deepEqual({ ok: duplicate.ok, reason: duplicate.reason }, { ok: false, reason: 'duplicate' });
    assert.equal(listSaved(dir).length, 3);

    const replaced = importSharedSearches(dir, {
      removeIds: first.items.map((item) => item.id),
      items: [{ name: 'Wand updated', category: 'New Gear', state: { ...state, type: 'Sceptres' } }]
    });
    assert.equal(replaced.ok, true);
    assert.deepEqual(listSaved(dir).map((entry) => entry.name).sort(), ['Existing', 'Wand updated']);
    assert.equal(updateSearch(dir, { id: existing.item.id, note: 'still mine' }).ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
