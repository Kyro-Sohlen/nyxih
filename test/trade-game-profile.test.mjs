import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { suggestItems } = require('../src/main/trade/search-service.js');
const { priceCheck } = require('../src/main/trade/client.js');
const { currencyIdFor, loadItems } = require('../src/main/trade/items-data.js');
const http = require('../src/main/trade/http.js');

const cacheDir = process.env.APPDATA ? `${process.env.APPDATA}/Nyxih/Cache` : undefined;

const UNCUT_TEXT = `Item Class: Uncut Spirit Gems
Rarity: Currency
Uncut Spirit Gem (Level 4)
--------
Creates a Persistent Skill Gem at Level 4
--------
Right Click to engrave a Persistent Skill Gem.`;

test('PoE2 item search finds Rain of Blades and uncut gems; PoE1 only finds its own items', async () => {
  const poe2Rain = await suggestItems({ game: 'poe2', term: 'rain of blades', cacheDir });
  assert.ok(poe2Rain.some((item) => item.name === 'Rain of Blades'), 'PoE2 gem list contains Rain of Blades');
  assert.equal(poe2Rain.find((item) => item.name === 'Rain of Blades').group, 'Gems');

  const poe2Uncut = await suggestItems({ game: 'poe2', term: 'uncut spirit gem', cacheDir });
  for (const name of ['Uncut Spirit Gem', 'Uncut Spirit Gem (Level 4)', 'Uncut Spirit Gem (Level 20)']) {
    assert.ok(poe2Uncut.some((item) => item.name === name), name);
  }

  // PoE1's item list has no PoE2 gems; an explicit other-game lookup can still
  // feed the "Found in Path of Exile 2" hint in Trade Search.
  assert.deepEqual(await suggestItems({ game: 'poe1', term: 'rain of blades', cacheDir }), []);
  const other = await suggestItems({ game: 'poe2', term: 'rain of blades', cacheDir });
  assert.ok(other.some((item) => item.name === 'Rain of Blades'));
});

test('every uncut gem level has a PoE2 trade/currency id and prices under the PoE2 profile', async () => {
  await loadItems({ cacheDir, game: 'poe2' });
  const uncutTypes = [];
  // loadItems exposes the trade index via bases; pull the exact uncut names from
  // the same item list through currencyIdFor below so the test stays on the
  // shipped data path.
  const names = [
    ...Array.from({ length: 20 }, (_, index) => `Uncut Skill Gem (Level ${index + 1})`),
    ...Array.from({ length: 17 }, (_, index) => `Uncut Spirit Gem (Level ${index + 4})`),
    ...Array.from({ length: 5 }, (_, index) => `Uncut Support Gem (Level ${index + 1})`)
  ];
  for (const name of names) {
    const id = await currencyIdFor(name, { cacheDir, game: 'poe2' });
    assert.ok(id, `${name} has a PoE2 currency id`);
    uncutTypes.push([name, id]);
  }
  assert.equal(uncutTypes.length, 42);
  assert.equal(new Set(uncutTypes.map(([, id]) => id)).size, 42);

  const stateFile = path.join(os.tmpdir(), `nyxih-trade-game-profile-${Date.now()}.json`);
  http.configure({ stateFile });
  let result;
  try {
    result = await priceCheck({
      itemText: UNCUT_TEXT,
      league: 'Conquerors of Wraeclast',
      game: 'poe2',
      cacheDir
    });
  } finally {
    try {
      fs.rmSync(stateFile, { force: true });
    } catch {
      /* temp rate state is optional */
    }
  }
  assert.equal(result.ok, true);
  assert.equal(result.category, 'currency');
  assert.equal(result.currency?.name, 'Uncut Spirit Gem (Level 4)');
  assert.ok(Number.isFinite(result.currency?.exalted));
});

test('a PoE2 uncut gem checked in the PoE1 profile explains the game mismatch instead of saying "no trade market"', async () => {
  const result = await priceCheck({
    itemText: UNCUT_TEXT,
    league: 'Covens',
    game: 'poe1',
    cacheDir
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'unsupported-kind');
  assert.equal(result.gameMismatch?.activeGame, 'poe1');
  assert.equal(result.gameMismatch?.itemGame, 'poe2');
  assert.match(result.message, /Path of Exile 2 item/);
  assert.match(result.message, /Path of Exile 1 profile/);
  assert.match(result.message, /Settings/);
});

test('Trade Search follows the active game profile, labels the game, and hints at the other game', () => {
  const html = fs.readFileSync(new URL('../src/renderer/search.html', import.meta.url), 'utf8');
  const search = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const preload = fs.readFileSync(new URL('../src/preload/preload.js', import.meta.url), 'utf8');
  const ipc = fs.readFileSync(new URL('../src/main/ipc.js', import.meta.url), 'utf8');
  const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const price = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/renderer/styles/search.css', import.meta.url), 'utf8');
  assert.match(html, /id="search-game-label"/);
  assert.ok(html.indexOf('js/search-game-profile.js') > 0);
  assert.ok(html.indexOf('js/search-game-profile.js') < html.indexOf('js/search.js'));
  assert.match(search, /function gameDisplayName/);
  assert.match(search, /function syncGameBranding/);
  assert.match(search, /function switchSearchGame/);
  assert.match(search, /state\.game = requestedGame \|\| meta\.game \|\| 'poe2'/);
  assert.match(search, /async function adoptImportedSearchGame\(next, preferredLeague = ''\)/);
  assert.match(search, /payload\.game !== state\.game[\s\S]*?await adoptImportedSearchGame\(payload\.game, payload\.league \|\| ''\)/);
  assert.match(search, /tradeSearchMeta\(\{ game: next \}\)/);
  assert.match(search, /async function loadLeagues\(game = state\.game\)/);
  assert.match(main, /tradeSearchMeta: async \(payload = \{\}\) => \{/);
  assert.match(main, /tradeSearchLeagues: async \(payload = \{\}\) =>/);
  assert.match(preload, /tradeSearchMeta: \(payload\) => ipcRenderer\.invoke\('nyxih:trade-search:meta', payload \|\| \{\}\)/);
  assert.match(preload, /tradeSearchLeagues: \(payload\) => ipcRenderer\.invoke\('nyxih:trade-search:leagues', payload \|\| \{\}\)/);
  assert.match(search, /syncGameBranding\(\)/);
  assert.match(search, /window\.nyxih\.onState/);
  assert.match(search, /const profileTracker = window\.NyxihSearchGameProfile\.createProfileTracker\(\);/);
  assert.match(search, /profileTracker\.observe\(settings\.gameProfile\)/);
  assert.match(search, /if \(!profileTracker\.observe\(next\)\) return;/);
  assert.match(search, /void switchSearchGame\(next\)/);
  assert.match(search, /No match in \$\{esc\(gameDisplayName\(state\.game\)\)\}/);
  assert.match(search, /Found in \$\{esc\(gameDisplayName\(other\)\)\}/);
  assert.match(search, /Switch the game profile in Settings to search/);
  assert.match(search, /window\.nyxih\.tradeSearchSuggest\(term, other\)/);
  assert.match(css, /\.item-suggestion\.is-other-game/);
  assert.match(preload, /tradeSearchSuggest: \(term, game\)/);
  assert.match(ipc, /nyxih:trade-search:suggest', \(_event, term, game\)/);
  assert.match(main, /tradeSearchSuggest: \(term, game\)/);
  assert.match(main, /profileRestoredOk/);
  assert.match(main, /smoke-restore-profile/);
  assert.match(main, /searchOtherHintOk/);
  assert.match(main, /searchProfileSwitchOk/);
  assert.match(main, /Replaying the\s+unchanged Settings profile|State broadcasts also happen for unrelated changes/);
  assert.match(main, /searchWindow\.webContents\.send\('nyxih:state', snapshot\(\)\)/);
  assert.match(price, /'unsupported-kind': result\.message \|\|/);
});
