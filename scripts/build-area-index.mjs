import fs from 'node:fs';
import path from 'node:path';

/**
 * Build compact, ID-keyed area classification tables from the game exports.
 *
 * Client.txt gives the internal area ID immediately before the entry line:
 *   PoE1: Generating level N area "MapWorldsCemetery" + "You have entered Cemetery."
 *   PoE2: Generating level N area "G2_6" + "[SCENE] Set Source [Valley of the Titans]"
 * The ID is the primary key; display names are only a fallback.
 *
 * Sources are local game exports (not tracked): override with
 * POE1_WORLD_AREAS / POE2_WORLD_AREAS. POB WorldAreas supplies isMap/isHideout
 * for PoE2; the game table supplies is_town and tags.
 */

const ROOT = process.cwd();
const poe1File = process.env.POE1_WORLD_AREAS || '.tools/poe1-data-current/world_areas.json';
// 1.0.0c client export (Steam build 27434897). 1.0.0c renames/enables the new
// endgame maps and updates other map area names; PoB WorldAreas is still used
// only for isMap/isHideout flags because its display names lag the client.
const poe2File = process.env.POE2_WORLD_AREAS || '.tools/poe2-data-27434897-areas/world_areas.json';
const poe2PobFile = process.env.POE2_POB_WORLD_AREAS || '.tools/poe2-pob-1.0/WorldAreas.json';
const OUT_DIR = path.join(ROOT, 'data', 'area-index');

const readJson = (file) => JSON.parse(fs.readFileSync(path.resolve(ROOT, file), 'utf8'));
function poe1Area(id, row) {
  const name = String(row.name || '').trim();
  if (!name || name === 'NULL') return null;
  if (/^(CharacterSelect|CurrentTown|G_login|GallowsLoginFilming|.*_WorldMap|TN_WorldMap)$/i.test(id)) {
    return { name, act: row.act || 0, kind: 'ignore' };
  }
  if (row.is_hideout) return { name, act: row.act || 0, kind: 'hideout' };
  if (row.is_town) return { name, act: row.act || 0, kind: 'town' };
  // PoE1 maps: MapWorlds*, MapAtziri*, legacy MapTier*/Map2Tier*/MapAtlas*,
  // map side areas and unique maps. Endless Ledge is not a map run.
  if (/^Map(?!EndlessLedge)/.test(id)) return { name, act: row.act || 0, kind: 'map' };
  if (/^MapEndlessLedge/.test(id)) return { name, act: row.act || 0, kind: 'endgame' };
  const act = Number(row.act) || 0;
  return { name, act, kind: act >= 1 && act <= 10 ? 'campaign' : 'endgame' };
}

function poe2Area(id, row, pob) {
  const name = String(row.name || pob?.baseName || pob?.name || '').trim();
  if (!name || name === 'NULL') return null;
  if (/^(CharacterSelect|CurrentTown|G_login|GallowsLoginFilming|G\d_WorldMap|TN_WorldMap)$/i.test(id)) {
    return { name, act: row.act || 0, kind: 'ignore' };
  }
  const tags = row.tags || [];
  const isHideout =
    row.is_hideout === true ||
    pob?.isHideout === true ||
    /^(Hideout|MapHideout|PersonalHideout|GuildHideout|PlayerAtlasHideout)/.test(id) ||
    /Hideout$/.test(name);
  if (isHideout) return { name, act: row.act || 0, kind: 'hideout' };
  // The Ziggurat Refuge is the Act 6 epilogue hub (first Waystone from
  // Doryani), not a normal town panel: keep it in the campaign guide bucket.
  if (id === 'G_Endgame_Town') return { name, act: 6, kind: 'campaign' };
  const isTown = row.is_town === true;
  if (isTown) return { name, act: row.act || 0, kind: 'town' };
  // Realmgate is the endgame map portal/hub, not a map run.
  if (id === 'MapLeaguePortal') return { name, act: row.act || 0, kind: 'endgame' };
  const isMap = pob?.isMap === true || tags.includes('map') || /^Map/.test(id);
  if (isMap) return { name, act: row.act || 0, kind: 'map' };
  const act = Number(row.act) || 0;
  return { name, act, kind: act >= 1 && act <= 6 ? 'campaign' : 'endgame' };
}

function build(game, file, extra) {
  const raw = readJson(file);
  const pob = extra ? readJson(extra.file) : {};
  const areas = {};
  const sources = [file];
  if (extra) sources.push(extra.file);
  for (const [id, row] of Object.entries(raw)) {
    if (!row || typeof row !== 'object') continue;
    const area = game === 'poe1' ? poe1Area(id, row) : poe2Area(id, row, pob[id]);
    if (!area) continue;
    areas[id] = [area.name, area.act, area.kind];
  }
  const counts = {};
  for (const [, , kind] of Object.values(areas)) counts[kind] = (counts[kind] || 0) + 1;
  return {
    game,
    generatedAt: new Date().toISOString(),
    sources,
    counts,
    areas
  };
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const poe1 = build('poe1', poe1File);
const poe2 = build('poe2', poe2File, { file: poe2PobFile });
for (const [name, data] of [
  ['poe1', poe1],
  ['poe2', poe2]
]) {
  const target = path.join(OUT_DIR, `${name}.json`);
  fs.writeFileSync(target, `${JSON.stringify(data)}\n`, 'utf8');
  console.log(`${name}: ${Object.keys(data.areas).length} areas ${JSON.stringify(data.counts)} -> ${target}`);
}
