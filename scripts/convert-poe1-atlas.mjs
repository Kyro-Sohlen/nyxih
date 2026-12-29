import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT_ID = '29045';
const SOURCE_COMMIT = '24bd611b33fb727c0d1264185599fdd973d02d2d';

function localAssetName(url) {
  return String(url || '').split('/').pop().split('?')[0];
}

/**
 * GGG exports five pixel-density levels per sprite group. Nyxih renders in
 * world units, so keep the sharpest level and let the canvas scale it. Every
 * icon stays addressed by the exact official icon key; no art is guessed from
 * display names.
 */
export function normalizePoe1Sprites(source) {
  const sprites = {};
  for (const [groupName, levels] of Object.entries(source.sprites || {})) {
    const best = Object.entries(levels || {})
      .map(([zoom, sheet]) => ({ zoom: Number(zoom), sheet }))
      .filter(({ zoom, sheet }) => Number.isFinite(zoom) && zoom > 0 && sheet)
      .sort((left, right) => right.zoom - left.zoom)[0];
    if (!best) continue;
    sprites[groupName] = {
      zoom: best.zoom,
      file: `atlas-art-poe1/${localAssetName(best.sheet.filename)}`,
      w: best.sheet.w,
      h: best.sheet.h,
      coords: best.sheet.coords || {}
    };
  }
  return sprites;
}

/**
 * Convert GGG's official 3.30 Atlas tree (nodes grouped by orbit) into the
 * normalized shape consumed by Nyxih's graph engine. The original export stays
 * the pinned source of truth; sprite rectangles remain addressed by official
 * icon keys and are resolved by the PoE 1 renderer, not guessed here.
 */
export function convertPoe1Atlas(source, { patch = '3.30.0c' } = {}) {
  if (source?.tree !== 'Atlas' || !source.nodes || !source.groups || !source.constants) {
    throw new Error('Not a GGG Atlas tree export');
  }
  const { orbitRadii, skillsPerOrbit } = source.constants;
  const nodes = {};
  for (const [id, raw] of Object.entries(source.nodes)) {
    if (id === 'root' || !raw || raw.skill === undefined) continue;
    const group = source.groups[String(raw.group)];
    if (!group || raw.orbit === undefined || raw.orbitIndex === undefined) {
      throw new Error(`Atlas node ${id} has no orbit geometry`);
    }
    const count = Number(skillsPerOrbit[raw.orbit]);
    const radius = Number(orbitRadii[raw.orbit]);
    if (!(count > 0) || !Number.isFinite(radius)) throw new Error(`Atlas node ${id} has invalid orbit constants`);
    const angle = (raw.orbitIndex * 2 * Math.PI) / count;
    const x = Math.round((group.x + radius * Math.sin(angle)) * 100) / 100;
    const y = Math.round((group.y - radius * Math.cos(angle)) * 100) / 100;
    const mastery = raw.isMastery === true;
    const atlasRoot = Number(id) === Number(source.rootId || ROOT_ID) || raw.name === '';
    const stats = Array.isArray(raw.stats) ? raw.stats.slice() : [];
    const variants = Array.isArray(raw.variantEffects) ? raw.variantEffects : [];
    nodes[id] = {
      id: String(id), hash: Number(id), name: raw.name || 'Atlas Start',
      kind: atlasRoot ? 'start' : raw.isKeystone ? 'keystone' : raw.isWormhole ? 'wormhole'
        : raw.isNotable ? 'notable' : mastery ? 'mastery' : 'passive',
      subTree: raw.region || raw.regionName || '',
      x, y, group: raw.group, orbit: raw.orbit, orbitIndex: raw.orbitIndex,
      stats,
      ...(raw.isKeystone ? { keystone: true } : {}),
      ...(raw.isNotable ? { notable: true } : {}),
      ...(raw.isWormhole ? { wormhole: true } : {}),
      ...(mastery ? { mastery: true, allocatable: false } : {}),
      ...(atlasRoot ? { atlasRoot: true } : {}),
      iconKey: raw.icon || '',
      ...(raw.flavourText ? { flavour: raw.flavourText.join('\n') } : {}),
      ...(raw.reminderText ? { reminder: raw.reminderText } : {}),
      ...(variants.length ? {
        choices: variants.map((variant, index) => ({
          name: String(index + 1), stats: Array.isArray(variant.stats) ? variant.stats.slice() : []
        }))
      } : {})
    };
  }
  const edges = new Map();
  for (const [id, raw] of Object.entries(source.nodes)) {
    if (!nodes[id]) continue;
    for (const other of new Set([...(raw.out || []), ...(raw.in || [])])) {
      if (!nodes[other] || other === id) continue;
      const [a, b] = [Number(id), Number(other)].sort((left, right) => left - right);
      edges.set(`${a}:${b}`, { from: a, to: b });
    }
  }
  const nodesList = Object.values(nodes);
  const bounds = {
    minX: Math.min(...nodesList.map((node) => node.x)),
    minY: Math.min(...nodesList.map((node) => node.y)),
    maxX: Math.max(...nodesList.map((node) => node.x)),
    maxY: Math.max(...nodesList.map((node) => node.y))
  };
  return {
    schema: 1, game: 'poe1', patch, title: 'Path of Exile 1 Atlas Passive Tree', pointBudget: Number(source.points?.totalPoints) || 150,
    source: { repo: 'grindinggear/atlastree-export', commit: SOURCE_COMMIT, version: patch, format: 'official-3.30-node-groups' },
    bounds,
    roots: [Number(source.rootId || ROOT_ID)],
    nodes, edges: [...edges.values()].sort((a, b) => a.from - b.from || a.to - b.to),
    sprites: normalizePoe1Sprites(source),
    groups: source.groups,
    constants: source.constants,
    imageZoomLevels: source.imageZoomLevels,
    art: {
      background: { sprite: 'atlasBackground', coord: 'AtlasPassiveBackground', anchor: 'root' },
      groupBackgroundSprite: 'groupBackground',
      startNodeSprite: 'startNode'
    }
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input, output] = process.argv.slice(2).filter((value) => !value.startsWith('--'));
  if (!input || !output) throw new Error('Usage: node scripts/convert-poe1-atlas.mjs <official-tree.json> <normalized.json>');
  const normalized = convertPoe1Atlas(JSON.parse(fs.readFileSync(input, 'utf8')));
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(normalized));
  if (!process.argv.includes('--no-assets')) {
    const sourceAssets = path.join(path.dirname(input), 'assets');
    const targetAssets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'renderer', 'assets', 'atlas-art-poe1');
    fs.mkdirSync(targetAssets, { recursive: true });
    let copied = 0;
    for (const file of fs.readdirSync(sourceAssets)) {
      const from = path.join(sourceAssets, file);
      if (!fs.statSync(from).isFile()) continue;
      fs.copyFileSync(from, path.join(targetAssets, file));
      copied += 1;
    }
    console.log(`Copied ${copied} PoE1 Atlas art files to src/renderer/assets/atlas-art-poe1.`);
  }
  console.log(`Wrote ${output}: ${Object.keys(normalized.nodes).length} nodes, ${normalized.edges.length} edges, ${normalized.pointBudget} points.`);
}
