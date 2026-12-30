import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const json = (relative) => JSON.parse(read(relative));
const { resolveBuildIcons } = require('../src/main/build-icons.js');
const { preparePobItemText } = require('../src/main/pob.js');
const { priceCheck } = require('../src/main/trade/client.js');

test('PoE1 ships the full PoB/GGG passive tree design: art sheets, class backgrounds and ascendancy medallions', () => {
  const art = json('data/poe1/tree-art.json');
  for (const sheet of ['normalActive', 'normalInactive', 'notableActive', 'notableInactive', 'keystoneActive', 'keystoneInactive', 'mastery', 'frame', 'groupBackground', 'startNode', 'ascendancy']) {
    assert.ok(art.sheets[sheet], `${sheet} sheet`);
    assert.ok(Object.keys(art.sheets[sheet].sprites).length > 0, `${sheet} sprites`);
    const file = path.join(root, 'src', 'renderer', 'assets', 'tree-poe1', art.sheets[sheet].file);
    assert.ok(fs.existsSync(file) && fs.statSync(file).size > 1000, `${sheet} art file exists`);
  }
  assert.ok(Object.keys(art.sheets).filter((name) => /bloodline/i.test(name)).length >= 10, 'alternate bloodline portraits');
  assert.equal(Object.keys(art.legacyConnectors || {}).length, 21, 'PoB1 legacy single-arc connector images');
  assert.deepEqual(
    [art.legacyConnectors.Orbit3Normal.width, art.legacyConnectors.Orbit6Normal.width, art.legacyConnectors.LineConnectorNormal.width],
    [131, 327, 736],
    'connector geometry uses PoB legacy PNG sizes, not 3_29 line-atlas rect sizes'
  );
  assert.equal(Object.keys(art.jewelRings || {}).length, 4, 'PoB1 blue jewel-radius ring images');
  for (const file of Object.values(art.jewelRings || {})) {
    const asset = path.join(root, 'src', 'renderer', 'assets', 'tree-poe1', file);
    assert.ok(fs.existsSync(asset) && fs.statSync(asset).size > 1000, `jewel ring asset ${file}`);
  }
  const script = read('src/renderer/js/builds.js');
  assert.match(script, /function poe1JewelInfo\(raw\)/, 'jewel socket colors and radius indices come from item text');
  assert.match(script, /jewelRadiusDraws/, 'allocated jewel radius rings are drawn on the tree');
  assert.match(script, /jewelOverlaySprite/, 'allocated socket jewel color overlays are drawn');
  assert.match(script, /function treeJewelTooltipHtml\(raw\)/, 'socket tooltips parse the socketed jewel item text');
  assert.match(script, /entry\.jewelRaw = jewel\.raw/, 'socket entries carry the jewel item details for hover');
  const treeSummary = script.slice(script.indexOf('function treeSummaryHtml'), script.indexOf('function renderTreeDotsView'));
  assert.doesNotMatch(treeSummary, /class="pb-pill"/, 'tree summary facts are plain text, not boxed pills');
  assert.ok(art.sheets.ascendancy.sprites.ClassesOccultist, 'selected ascendancy portrait is mapped');
  assert.ok(art.sheets.ascendancy.sprites.ClassesAscendant);
  for (const cls of ['marauder', 'ranger', 'witch', 'duelist', 'templar', 'shadow']) {
    const bg = art.classBackgrounds[cls];
    assert.ok(bg && typeof bg.x === 'number' && typeof bg.y === 'number');
    assert.ok(fs.existsSync(path.join(root, 'src', 'renderer', 'assets', 'tree-poe1', bg.file)), `${cls} class illustration file`);
  }
  assert.equal(art.ascendancyAliases['Chaos Bloodline'], 'Trialmaster');
  assert.equal(art.ascendancyAliases['Warlock of the Mists'], 'Warlock');
  const tree = json('data/poe1/passive-tree-dots.json');
  const kinds = tree.kinds;
  const masteries = tree.nodes.filter((node) => kinds[node[3]] === 'mastery');
  assert.ok(masteries.every((node) => art.sheets.mastery.sprites[node[11]]), 'all PoE1 mastery icons resolve');
  assert.ok(
    masteries.every(
      (node) =>
        node[14] &&
        node[15] &&
        art.sheets.masteryInactive.sprites[node[14]] &&
        art.sheets.masteryActiveSelected.sprites[node[15]]
    ),
    'all PoE1 mastery nodes use the official active/inactive mastery art'
  );
  assert.ok(
    masteries.some((node) => node[12] && art.sheets.masteryActiveEffect.sprites[node[12]]),
    'PoE1 mastery effect artwork is in the manifest'
  );
  const resolvedIcons = tree.nodes.filter((node) =>
    ['normalActive', 'notableActive', 'keystoneActive', 'mastery'].some((sheet) => art.sheets[sheet].sprites[node[11]])
  ).length;
  assert.equal(tree.treeVersion, '3_29');
  assert.equal(tree.nodes.length, 2915, 'PoB PassiveSpec visible-node count');
  assert.equal(tree.edges.length, 2856, 'PoB connector count');
  assert.equal(tree.kinds[tree.nodes.find((node) => node[0] === 53992)[3]], 'notable');
  assert.deepEqual(tree.nodes.find((node) => node[0] === 53992).slice(1, 3), [-7431.08, 6825], 'Path of the Shadow is at PoB group 66, not the old misplaced group');
  assert.deepEqual(tree.nodes.find((node) => node[0] === 56722).slice(1, 3), [-7939.146, 6693.01], 'Path of the Witch matches PoB');
  assert.equal(tree.nodes.filter((node) => tree.kinds[node[3]] === 'ascendancy-start').length, 37);
  assert.equal(tree.nodes.filter((node) => tree.kinds[node[3]] === 'class-start').length, 7);
  assert.equal(tree.nodes.filter((node) => tree.kinds[node[3]] === 'class-start').every((node) => Number.isInteger(node[13])), true);
  const byId = new Map(tree.nodes.map((node) => [node[0], node]));
  assert.equal(tree.edges.some(([a, b]) => byId.get(a)[3] === 3 || byId.get(b)[3] === 3 || byId.get(a)[3] === 7 || byId.get(b)[3] === 7), false, 'PoB excludes mastery/class-start connectors');
  assert.equal(tree.edges.some(([a, b]) => (byId.get(a)[6] || '') !== (byId.get(b)[6] || '')), false, 'PoB only connects nodes in the same ascendancy');
  const longEdges = tree.edges.filter(([a, b]) => Math.hypot(byId.get(a)[1] - byId.get(b)[1], byId.get(a)[2] - byId.get(b)[2]) > 3000);
  assert.equal(longEdges.length, 0, 'no cross-tree garbage connectors remain');
  assert.ok(resolvedIcons > 2700, 'node icons resolve from the GGG sheets');
  const poe2 = json('data/poe2/tree-art.json');
  assert.ok(Object.keys(poe2.classGroups).length >= 10, 'PoE2 class + ascendancy portrait positions (current 10-class tree)');
  assert.ok(poe2.classGroups.shadow.ascendancies.some((asc) => asc.name === 'Assassin'));
  assert.ok(poe2.classGroups.witch.ascendancies.some((asc) => asc.name === 'Infernalist'));
  const tree2 = json('data/poe2/passive-tree-dots.json');
  assert.equal(tree2.treeVersion, '1_0');
  assert.equal(tree2.nodes.length, 5458, 'official GGG 1.0.1 named nodes (the 19 campaign nodes are now included by GGG)');
  assert.equal(tree2.campaignNodes, 0, 'all campaign stat nodes are now in the official export');
  assert.equal(tree2.campaignRewardNodes, 19, 'the 19 campaign reward-disc nodes keep their flag');
  assert.equal(tree2.officialNamedNodes, 5458, 'official GGG named-node count (172 unnamed placeholders filtered)');
  assert.equal(tree2.edges.length, 5677, 'official GGG edges after PoB connector-eligibility filter');
  const byId2 = new Map(tree2.nodes.map((node) => [node[0], node]));
  assert.deepEqual(byId2.get(2211).slice(1, 3), [10100.9, -2641.72], 'Herald Damage official x/y from GGG export');
  assert.deepEqual(byId2.get(2211).slice(8, 11), [1893, 7, 3]);
  assert.deepEqual(byId2.get(16).slice(1, 3), [16325.8, 6899.92], 'node x/y comes from the official GGG export');
  assert.deepEqual(byId2.get(16).slice(8, 11), [2005, 0, 0]);
  assert.equal(byId2.get(16)[13].unalloc, 'PathfinderFrameSmallNormal', 'ascendancy small nodes use their real class-specific 80px overlay frame');
  assert.equal(byId2.get(59)[13].unalloc, 'LichFrameLargeNormal', 'ascendancy notables use their real class-specific overlay frame');
  assert.equal(byId2.get(55190)[14], true, 'jewel sockets keep socketArt');
  assert.equal(byId2.get(55190)[3], 4);
  assert.deepEqual(byId2.get(74).slice(1, 3), [18232.4, -5305.15]);
  assert.deepEqual(byId2.get(770).slice(1, 3), [-616.425, -18129.5]);
  assert.equal(byId2.get(59)[8], 1545, 'Incessant Cacophony uses refreshed PoB2 group 1545');
  assert.equal(tree2.nodes.filter((node) => tree2.kinds[node[3]] === 'ascendancy-start').length, 26);
  assert.equal(tree2.nodes.filter((node) => tree2.kinds[node[3]] === 'class-start').length, 6);
  assert.ok(tree2.nodes.filter((node) => tree2.kinds[node[3]] === 'mastery').length === 436);
  assert.ok(tree2.edges.some((edge) => edge[2] !== 0), 'official connection.orbit values survive');
  assert.equal(tree2.connectionRows.length, 5677, 'directed connector rows for PoB2 texture quads');
  assert.ok(tree2.connectionRows.some((row) => row.length >= 5 && Number.isFinite(row[3]) && Number.isFinite(row[4])), 'curved connector rows use official orbitX/orbitY centres');
  assert.equal(tree2.connectionRows.find((row) => row[0] === 16 && row[1] === 41619)[2], 7, 'GGG zero-based connection orbit 6 maps to PoB Orbit7 texture/radius');
  assert.ok(tree2.connectionRows.filter((row) => row.length >= 5).every((row) => Math.abs(row[2]) >= 1 && Math.abs(row[2]) <= 9), 'every official curved row uses an existing Orbit1..9 sprite');
  assert.ok(Object.keys(poe2.connectorAssets).length >= 60, 'official line + orbit Normal/Active PNG assets are mapped');
  assert.equal(poe2.connectorAssets.CharacterOrbit7Normal.width > 0, true);
  assert.equal(poe2.connectorAssets.CharacterAscendancyLineConnectorActive.width > 0, true);
  const maxEdge2 = Math.max(...tree2.edges.map(([a, b]) => Math.hypot(byId2.get(a)[1] - byId2.get(b)[1], byId2.get(a)[2] - byId2.get(b)[2])));
  assert.ok(maxEdge2 < 3500, `no old 22,000-unit garbage connectors (max ${maxEdge2})`);

  const tree30 = json('data/poe1/passive-tree-dots-3_30.json');
  assert.equal(tree30.treeVersion, '3_30');
  assert.equal(tree30.nodes.length, 2909, '3_30 visible nodes');
  assert.equal(tree30.edges.length, 2856, '3_30 connectors');
  assert.equal(tree30.nodes.filter((node) => tree30.kinds[node[3]] === 'ascendancy-start').length, 37);
  assert.equal(tree30.nodes.filter((node) => tree30.kinds[node[3]] === 'class-start').length, 7);
  const byId30 = new Map(tree30.nodes.map((node) => [node[0], node]));
  assert.equal(tree30.edges.some(([a, b]) => Math.hypot(byId30.get(a)[1] - byId30.get(b)[1], byId30.get(a)[2] - byId30.get(b)[2]) > 3000), false);
});

test('PoE1 flask sheets are composited into the real in-game bottle and resolved locally', async () => {
  const flasks = json('data/poe1/flask-icons.json');
  const quartz = flasks.base['quartz flask'];
  assert.match(quartz, /^poe1-flask-.*\.png$/);
  const bytes = fs.readFileSync(path.join(root, 'data', 'poe1', 'flask-icons', quartz));
  assert.equal(bytes.readUInt32BE(16), 78, 'bottle is one 78px panel, not the 234px strip');
  assert.equal(bytes.readUInt32BE(20), 156, 'bottle keeps its tall in-game height');
  const icons = await resolveBuildIcons(
    [
      { name: 'Quartz Flask', baseType: 'Quartz Flask', rarity: 'normal' },
      { name: 'Impairing Eternal Life Flask', baseType: 'Eternal Life Flask', rarity: 'magic' }
    ],
    { game: 'poe1', league: '', cacheDir: path.join(os.tmpdir(), `nyxih-r3-icons-${Date.now()}`) }
  );
  assert.equal(icons.ok, true);
  assert.ok(icons.icons.every((url) => url.startsWith('nyxih-icon://base/poe1-flask-')), 'no remote sprite strips are used');
  assert.notEqual(icons.icons[0], icons.icons[1]);
});

test('Builds Trade enables every resolved stat on Builds items, including Endurance Charges and attributes', async () => {
  const raw = 'Rarity: RARE\nBlood Loop\nTopaz Ring\nItem Level: 71\nLevelReq: 48\nImplicits: 1\n+27% to Lightning Resistance\n+1 to Minimum Endurance Charges\n4% chance to gain an Endurance Charge on Kill\n+50 to Strength\n+40 to maximum Life';
  const prepared = preparePobItemText(raw, 'poe1');
  assert.equal(prepared.ok, true);
  const cacheDir = path.join(os.tmpdir(), `nyxih-r3-stats-${Date.now()}`);
  const result = await priceCheck({ itemText: prepared.text, league: 'Covens', game: 'poe1', cacheDir, previewOnly: true, allStats: true });
  assert.equal(result.ok, true);
  const enabled = result.filters.filter((filter) => filter.enabled);
  assert.ok(enabled.some((filter) => /Minimum Endurance Charges/.test(filter.text)), 'minimum endurance charges is ticked');
  assert.ok(enabled.some((filter) => /gain an Endurance Charge on Kill/.test(filter.text)), 'charge-on-kill is ticked');
  assert.ok(enabled.some((filter) => /to Strength/.test(filter.text)), 'strength is ticked');
  assert.ok(enabled.some((filter) => /maximum Life/.test(filter.text)));
  const ipc = read('src/main/ipc.js');
  assert.match(ipc, /: \{ allStats: true \}/);
  const client = read('src/main/trade/client.js');
  assert.match(client, /allStats = false/);
  assert.match(client, /allStats && item\.rarity !== 'unique'[\s\S]*?grouped\.map\(groupKey\)/);
  assert.match(client, /appliedSpecs = presenceSpecs;[\s\S]{0,80}?rareStatsRelaxed = true;/);
});

test('Items and Skill Gems are one page and the Builds header is pinned above an internal scroller', () => {
  const script = read('src/renderer/js/builds.js');
  const css = read('src/renderer/styles/builds.css');
  assert.match(script, /\['items', 'Items & Gems', counts\.items \+ counts\.gems\]/);
  assert.doesNotMatch(script, /\['gems', 'Skill Gems'/);
  assert.match(script, /<section class="pb-gems-inline" aria-label="Skill Gems">/);
  assert.match(script, /<div class="pb-main-top">\$\{renderSourceBar\(\)\}/);
  assert.match(script, /<div class="pb-main-scroll" id="pb-main-scroll"><section class="pb-content"/);
  assert.match(script, /state\.tab === 'items'[\s\S]{0,180}?void hydrateGemInfo\(build\)/);
  assert.match(css, /\.pb-main \{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*flex:\s*1;[^}]*overflow:\s*hidden;/s);
  assert.match(css, /\.pb-main-top \{ flex:\s*none;/);
  assert.match(css, /\.pb-main-scroll \{[^}]*overflow-y:\s*auto/s);
  assert.match(css, /\.pb-gems-inline \{[^}]*border-top:/s);
  assert.match(script, /'rgba\(16, 8, 2, 0\.92\)', 1\.6, 0, 0\.95, 1\.4/, 'similar-node highlights have a large dark halo');
  assert.match(script, /'#ffc15c', 1\.05, 6, 1, 1\.34/, 'similar-node highlights have a large bright orange ring');
  assert.match(script, /runtime\.sceneCache/, 'static tree scene is cached for hover performance');
  assert.match(script, /function drawTreeArtSized\(/, 'DDS node art uses PoB2 target sizes');
  assert.match(script, /entry\.isQuestReward && poe2Frame/, 'quest reward discs draw below their icons');
  assert.match(script, /function buildPoe2TexturedConnectors\(/, 'connector quads are generated from PoB2 connection data');
  assert.match(script, /function drawTreeArtTexturedQuad\(/, 'connector PNGs are texture-mapped like PoB2');
  const poe1Connectors = script.slice(
    script.indexOf('function buildPoe1TexturedConnectors'),
    script.indexOf('function drawTreeArtTexturedQuad')
  );
  assert.match(poe1Connectors, /if \(endS > 1\.0001\)/, 'PoE1 long straight connectors tile their texture');
  assert.match(poe1Connectors, /Math\.ceil\(endS\)/, 'PoE1 uses ceil(endS) seamless connector segments');
});

test('PoE1 cluster jewels generate their socket, small, notable and mastery subgraph nodes with PoB-compatible ids', async () => {
  const { parsePoe1ClusterJewel, applyPoe1ClusterJewels } = await import(
    '../src/renderer/js/poe1-cluster-jewels.js'
  );
  const tree = json('data/poe1/passive-tree-dots.json');
  const data = json('data/poe1/cluster-jewels.json');
  const raw = [
    'Rarity: RARE',
    'Test Cluster',
    'Large Cluster Jewel',
    'Cluster Jewel Skill: affliction_elemental_damage',
    'Cluster Jewel Node Count: 8',
    'Implicits: 3',
    'Adds 8 Passive Skills',
    '2 Added Passive Skills are Jewel Sockets',
    '{crafted}Added Small Passive Skills grant: 10% increased Elemental Damage',
    '1 Added Passive Skill is Prismatic Heart',
    '1 Added Passive Skill is Sadist',
    '1 Added Passive Skill is Widespread Destruction'
  ].join('\n');
  const info = parsePoe1ClusterJewel(raw, data);
  assert.deepEqual(info.notables, ['Sadist', 'Prismatic Heart', 'Widespread Destruction']);
  assert.equal(info.socketCount, 2);
  assert.equal(info.nodeCount, 8);
  const merged = applyPoe1ClusterJewels(tree, { nodeIds: [7960], jewels: [{ nodeId: '7960', raw }] }, data);
  assert.equal(merged.nodes.length, tree.nodes.length + 9, '8 cluster nodes plus the cluster mastery');
  assert.equal(merged.edges.length, tree.edges.length + 9, 'cluster ring links + parent socket link');
  for (const id of [9408, 29712, 65568, 65573, 65574, 65578, 65580]) {
    assert.ok(merged.nodes.some((node) => node[0] === id), `generated cluster node ${id}`);
  }
  assert.equal(new Set(merged.nodes.map((node) => node[0])).size, merged.nodes.length, 'no duplicate generated ids');
  const script = read('src/renderer/js/builds.js');
  assert.match(script, /applyPoe1ClusterJewels\(tree, spec, tree\.clusterJewels\)/, 'cluster graph is wired before tree drawing');
  assert.match(script, /scale \* 1\.33,\s*\n\s*portrait\.selected \? 1 : 0\.5/, 'PoE1 ascendancy portraits use PoB DrawAsset scale');
});

test('PoE1/PoE2 legacy tree-version data is bundled and tree-switch rendering is cached', () => {
  for (const [game, version, expectedMinNodes] of [
    ['poe2', '0_1', 3000], ['poe2', '0_2', 3300], ['poe2', '0_3', 4000],
    ['poe2', '0_4', 4600], ['poe2', '0_5', 4800], ['poe2', '1_0', 5400],
    ['poe1', '3_25', 2600], ['poe1', '3_26', 2600], ['poe1', '3_27', 2800],
    ['poe1', '3_28', 2800], ['poe1', '3_29', 2900], ['poe1', '3_30', 2900]
  ]) {
    const file = game === 'poe2' && version === '1_0'
      ? 'data/poe2/passive-tree-dots.json'
      : game === 'poe1' && version === '3_29'
        ? 'data/poe1/passive-tree-dots.json'
        : `data/${game}/passive-tree-dots-${version}.json`;
    const data = json(file);
    assert.equal(data.treeVersion, version, `${game} ${version} data is version-specific`);
    assert.ok(data.nodes.length >= expectedMinNodes, `${game} ${version} has its own node set (${data.nodes.length})`);
    assert.ok(data.edges.length >= 2000, `${game} ${version} has its own connectors`);
  }
  const script = read('src/renderer/js/builds.js');
  assert.match(script, /const treeWorldCaches = new Map\(\)/, 'rendered tree world bitmaps survive spec switches');
  assert.match(script, /const cacheKey = `\$\{runtime\.cacheKey\}\|\$\{worldKey\}`/);
  assert.match(script, /Cached stats belong to the exporter/, 'off-preset tree switches keep cached stats visible with note');
  assert.match(script, /function applyTreeSpecInPlace\(/, 'tree spec switches can update in place');
  assert.match(script, /if \(nextSpec && applyTreeSpecInPlace\(build, nextSpec\)\) return;/, 'tree spec change uses the in-place path before fallback rendering');
  assert.match(script, /const fresh = canvas\.cloneNode\(false\);\s*\n\s*canvas\.replaceWith\(fresh\);/, 'the canvas is the only node replaced, just to drop old listeners');
  assert.match(script, /for \(const treeSpec of Array\.isArray\(data\.treeSpecs\)/, 'tree versions are prefetched after opening the tree');
  assert.match(script, /if \(frame\) frame\.style\.aspectRatio = `\$\{oldWidth\} \/ \$\{targetHeight\}`/, 'in-place version switch updates frame aspect ratio');
  assert.match(script, /treeView\.ty \+= \(targetHeight - oldHeight\) \/ 2/, 'in-place version switch preserves the view centre');
  assert.match(script, /if \(!applyTreeSpecInPlace\(active, spec\)\) renderMain\(\);/, 'hydrated tree data swaps the tree in place when possible');
});
