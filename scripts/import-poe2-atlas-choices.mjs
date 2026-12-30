// Normalize the real multi-choice Atlas option art from PoE 2's exported
// PassiveSkills tables. ExileDB's Atlas payload carries the description choices
// but not their variant icons (and a heuristic can misread a long notable's
// multiple stat lines as choices).
//
// The three table exports come from ggpk-explorer's `export-tables` for the
// installed 1.0.1.2.2 client:
//   PassiveSkills, PassiveSkillVariants, PassiveSkillVariantTypes
// Usage:
//   node scripts/import-poe2-atlas-choices.mjs --skills <PassiveSkills.json> \
//     --variants <PassiveSkillVariants.json> --variant-types <PassiveSkillVariantTypes.json> \
//     --tree data/poe2/atlas/tree.json --out data/poe2/atlas/choice-variants.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : '';
}

export function buildChoiceVariants({ skills, variants, variantTypes, tree, iconFiles = [] }) {
  const byGraph = new Map(skills.filter((row) => row.PassiveSkillGraphId !== undefined).map((row) => [Number(row.PassiveSkillGraphId), row]));
  const byId = new Map(skills.map((row) => [String(row.Id), row]));
  const files = new Set(iconFiles.map((name) => String(name).toLowerCase()));
  const nodes = {};
  let nodeCount = 0, optionCount = 0;
  for (const node of Object.values(tree.nodes || {})) {
    if (!Array.isArray(node.choices) || !node.choices.length) continue;
    const base = byGraph.get(Number(node.id));
    const variantType = base?.VariantType?.RowIndex;
    if (variantType === undefined || variantType === null) continue;
    const type = variantTypes[variantType];
    if (!type) throw new Error(`Missing PassiveSkillVariantTypes row ${variantType} for ${node.id}`);
    const rows = variants
      .filter((entry) => entry.Type?.RowIndex === variantType)
      .map((entry) => byId.get(String(entry.Variant?.Id || '')));
    if (!rows.length || rows.some((row) => !row)) throw new Error(`Unresolved PassiveSkillVariants for ${node.id}`);
    if (rows.length !== node.choices.length) throw new Error(`Variant count mismatch for ${node.id}: ExileDB ${node.choices.length}, game ${rows.length}`);
    const choices = rows.map((row, index) => {
      const fullName = String(row.Name || '').replace(/\.$/, '');
      const suffix = fullName.split(': ').slice(1).join(': ');
      const expected = String(node.choices[index]?.name || '').replace(/\.$/, '');
      if (!row.Name || !suffix || (suffix !== expected && fullName !== expected && !fullName.endsWith(`: ${expected}`))) {
        throw new Error(`Variant order/name mismatch for ${node.id} choice ${index}: ${expected} vs ${row.Name}`);
      }
      const rawName = String(row.Icon_DDSFile || '').split('/').pop().replace(/\.dds$/i, '').toLowerCase();
      const candidates = [`atlastrees-${rawName}.webp`, `${rawName}.webp`];
      const file = candidates.find((candidate) => files.has(candidate));
      if (!file) throw new Error(`Missing icon for ${node.id} choice ${row.Id}: ${row.Icon_DDSFile}`);
      return { variantId: String(row.Id), name: String(row.Name), icon: `atlas-icons/${file}` };
    });
    nodes[String(node.id)] = { variantType: { row: variantType, id: String(type.Id || '') }, choices };
    nodeCount += 1;
    optionCount += choices.length;
  }
  return {
    schema: 1, game: 'poe2', patch: String(tree.patch || ''),
    source: {
      tables: ['PassiveSkills', 'PassiveSkillVariants', 'PassiveSkillVariantTypes'],
      description: 'Normalized from ggpk-explorer export-tables of the installed GGG PoE 2 1.0.1.2.2 client'
    },
    nodes
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const skillsFile = arg('skills'), variantsFile = arg('variants'), variantTypesFile = arg('variant-types');
  const treeFile = arg('tree') || path.join(root, 'data', 'poe2', 'atlas', 'tree.json');
  const outFile = arg('out') || path.join(root, 'data', 'poe2', 'atlas', 'choice-variants.json');
  if (!skillsFile || !variantsFile || !variantTypesFile) throw new Error('Pass --skills, --variants and --variant-types table exports.');
  const iconFiles = fs.readdirSync(path.join(root, 'src', 'renderer', 'assets', 'atlas-icons')).filter((name) => name.toLowerCase().endsWith('.webp'));
  const result = buildChoiceVariants({
    skills: JSON.parse(fs.readFileSync(skillsFile, 'utf8')),
    variants: JSON.parse(fs.readFileSync(variantsFile, 'utf8')),
    variantTypes: JSON.parse(fs.readFileSync(variantTypesFile, 'utf8')),
    tree: JSON.parse(fs.readFileSync(treeFile, 'utf8')),
    iconFiles
  });
  fs.writeFileSync(outFile, JSON.stringify(result, null, 2) + '\n');
  console.log(`Wrote ${path.relative(root, outFile)}: ${Object.keys(result.nodes).length} choice nodes, ${Object.values(result.nodes).reduce((sum, entry) => sum + entry.choices.length, 0)} options`);
}
