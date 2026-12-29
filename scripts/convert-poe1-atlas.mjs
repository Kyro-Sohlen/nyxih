import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT_ID = '29045';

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
  return {
    schema: 1, game: 'poe1', patch, title: 'Atlas', pointBudget: Number(source.points?.totalPoints) || 150,
    source: { repo: 'grindinggear/atlastree-export', format: 'official-3.30-node-groups' },
    bounds: { minX: source.min_x, minY: source.min_y, maxX: source.max_x, maxY: source.max_y },
    roots: [Number(ROOT_ID)],
    nodes, edges: [...edges.values()].sort((a, b) => a.from - b.from || a.to - b.to),
    sprites: source.sprites,
    groups: source.groups,
    constants: source.constants,
    imageZoomLevels: source.imageZoomLevels
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw new Error('Usage: node scripts/convert-poe1-atlas.mjs <official-tree.json> <normalized.json>');
  fs.writeFileSync(output, JSON.stringify(convertPoe1Atlas(JSON.parse(fs.readFileSync(input, 'utf8')))));
}
