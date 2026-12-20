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
  arrangeSaved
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
