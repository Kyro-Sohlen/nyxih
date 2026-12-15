/**
 * Build the bulk-family index used by poe.ninja lookups.
 *
 * poe.ninja keeps each bulk family in its own exchange overview (Astrolabe,
 * SoulCores, Forgemarks, ...). The family name is what makes the sibling list
 * possible without extra requests. This snapshot maps each current item id to
 * its family so a price check can choose the right overview directly; items
 * added after this snapshot fall back to the name patterns in ninja.js.
 *
 * Run: npm run data:families
 */
import fs from 'node:fs';
import path from 'node:path';

const UA = 'Nyxih price checker (+https://github.com/Kyro-Sohlen/nyxih)';
const OUT = path.resolve('src/main/trade/bulk-family-index.json');

const CATEGORIES = {
  poe1: [
    'Currency',
    'Fragment',
    'Runegraft',
    'AllflameEmber',
    'Tattoo',
    'Omen',
    'DjinnCoin',
    'Ducat',
    'EnshroudingCrystal',
    'DivinationCard',
    'Artifact',
    'Oil',
    'DeliriumOrb',
    'Scarab',
    'Astrolabe',
    'Thread',
    'Fossil',
    'Resonator',
    'Essence'
  ],
  poe2: [
    'Currency',
    'Fragments',
    'Abyss',
    'UncutGems',
    'LineageSupportGems',
    'Essences',
    'SoulCores',
    'Idols',
    'Runes',
    'Ritual',
    'Expedition',
    'Delirium',
    'Breach',
    'Verisium',
    'Forgemarks'
  ]
};

async function getJson(url) {
  const response = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

const index = {
  generatedAt: new Date().toISOString(),
  leagues: {},
  poe1: {},
  poe2: {}
};

for (const game of ['poe1', 'poe2']) {
  const base = `https://poe.ninja/${game}/api/economy`;
  const leagues = await getJson(`${base}/leagues`);
  const league = Array.isArray(leagues) && leagues[0] ? leagues[0].id || leagues[0] : 'Standard';
  index.leagues[game] = league;
  for (const type of CATEGORIES[game]) {
    const url = `${base}/exchange/current/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`;
    const json = await getJson(url);
    const ids = [...new Set((json.lines || []).map((line) => line.id).filter(Boolean))].sort();
    index[game][type] = ids;
    console.log(`${game} ${type}: ${ids.length} ids`);
  }
}

fs.writeFileSync(OUT, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
console.log(`\nwrote ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(1)} KiB)`);
