/**
 * Resolve the display form of a passive node for a particular build.
 *
 * GGG's passive-tree export has the current geometry and base node rows, but
 * it does not include PoB2's per-class ascendancy variants, player-choice
 * variants or chosen attribute nodes. The companion manifest generated from
 * PoB2's installed TreeData supplies those names, stats and icons.
 */
function applyChoice(node, choice) {
  if (!choice) return node;
  const resolved = node.slice();
  if (choice.name) resolved[4] = choice.name;
  if (typeof choice.stats === 'string') resolved[5] = choice.stats;
  if (choice.icon) resolved[11] = choice.icon;
  if (choice.ascendancyName) resolved[6] = choice.ascendancyName;
  if (choice.overlay) resolved[13] = choice.overlay;
  return resolved;
}

export function resolvePassiveNode(node, nodeOptions, context = {}) {
  const id = String(node?.[0] ?? '');
  if (!id || !nodeOptions) return node;
  const options = nodeOptions.switchable?.[id];
  if (options) {
    const className = String(context.className || '');
    const ascendancyName = String(context.ascendancyName || '');
    const choice =
      (className && Object.prototype.hasOwnProperty.call(options, className) ? options[className] : null) ||
      (ascendancyName && Object.prototype.hasOwnProperty.call(options, ascendancyName) ? options[ascendancyName] : null);
    if (choice) return applyChoice(node, choice);
  }
  const variantEffect = context.variantOverrides?.[id];
  if (variantEffect !== undefined && variantEffect !== null) {
    const variant = nodeOptions.variants?.[id]?.find((option) => String(option.effectId) === String(variantEffect));
    if (variant) return applyChoice(node, variant);
  }
  const attributeName = context.attributeOverrides?.[id];
  if (attributeName) {
    const attribute = nodeOptions.attributes?.[id]?.find((option) => option.name === attributeName);
    if (attribute) return applyChoice(node, attribute);
  }
  return node;
}

/** Return a display-only tree clone; the cached geometry object stays intact. */
export function resolvePassiveTree(tree, build, spec) {
  if (!tree?.nodeOptions) return tree;
  const context = {
    className: String(build?.data?.build?.className || ''),
    ascendancyName: String(build?.data?.build?.ascendClassName || ''),
    variantOverrides: spec?.variantOverrides || {},
    attributeOverrides: spec?.attributeOverrides || {}
  };
  return { ...tree, nodes: tree.nodes.map((node) => resolvePassiveNode(node, tree.nodeOptions, context)) };
}
