import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { DOMParser } from '@xmldom/xmldom';

globalThis.DOMParser = DOMParser;

const {
  parsePobBuild,
  summarizePobItem,
  commonPresetTitles
} = await import('../src/renderer/js/pob-parser.js');
const {
  decodePobCode,
  decodePobInput,
  BUILD_SOURCE_ACCESS,
  parsePobbSlug,
  parsePobbTarget,
  parsePoeNinjaUrl,
  parseMobalyticsUrl,
  fetchPoeNinjaPob,
  fetchMobalyticsPob,
  gemItemText,
  inferPobItemClass,
  preparePobItemText
} = await import('../src/main/pob.js');

function xmlWith({ root = 'PathOfBuilding2', notes = 'Level with traps.' } = {}) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<${root}>
  <Build level="90" className="Shadow" ascendClassName="None" mainSocketGroup="2" targetVersion="0_1">
    <PlayerStat stat="TotalDPS" value="1234" />
    <PlayerStat stat="Life" value="2500" />
  </Build>
  <Tree activeSpec="2">
    <Spec title="Endgame" treeVersion="1_0" nodes="1,2,3,4" masteryEffects="{5,77}">
      <Sockets><Socket nodeId="1" itemId="1" /></Sockets>
    </Spec>
    <Spec title="Leveling" treeVersion="1_0" nodes="1,2" />
  </Tree>
  <Items activeItemSet="2">
    <Item id="1">Rarity: RARE
Example Trap
Clay Trap
Implicits: 0
+1 to Level of all Trap Skills</Item>
    <Item id="2">Rarity: UNIQUE
Mjölner
Torment Club
Implicits: 0
+1 to Level of all Lightning Skill Gems</Item>
    <ItemSet id="1" title="Leveling" weaponSet="1">
      <Slot name="Weapon 1" itemId="1" />
    </ItemSet>
    <ItemSet id="2" title="Endgame" weaponSet="1">
      <Slot name="Weapon 1" itemId="2" />
      <Slot name="Weapon 1 Swap" itemId="0" />
      <Slot name="Helmet" itemId="1" />
    </ItemSet>
  </Items>
  <Skills activeSkillSet="2">
    <SkillSet id="1" title="Leveling">
      <Skill enabled="true"><Gem nameSpec="Shrapnel Trap" gemId="Metadata/Items/Gems/SkillGemShrapnelTrap" level="2" quality="0" /></Skill>
    </SkillSet>
    <SkillSet id="2" title="Endgame">
      <Skill enabled="true" label="Main">
        <Gem nameSpec="Cluster Trap" gemId="Metadata/Items/Gems/SkillGemClusterTrap" level="18" quality="20" />
        <Gem nameSpec="Brutality II" gemId="Metadata/Items/Gems/SkillGemBrutalitySupportTwo" level="1" quality="0" />
      </Skill>
    </SkillSet>
  </Skills>
  <Notes>${notes}</Notes>
</${root}>`;
}

test('PoB2 XML becomes item, skill and tree presets with cached stats', () => {
  const build = parsePobBuild(xmlWith());
  assert.equal(build.game, 'poe2');
  assert.equal(build.build.level, 90);
  assert.equal(build.build.className, 'Shadow');
  assert.equal(build.build.stats.TotalDPS, 1234);
  assert.deepEqual(commonPresetTitles(build), ['Leveling', 'Endgame']);
  assert.equal(build.activeItemSetId, '2');
  assert.equal(build.itemSets[1].slots.length, 2);
  assert.equal(build.itemSets[1].slots[0].name, 'Weapon 1');
  const endgameSkills = build.skillSets.find((set) => set.id === '2');
  assert.equal(endgameSkills.groups[0].gems[0].name, 'Cluster Trap');
  assert.equal(endgameSkills.groups[0].gems[0].support, false);
  assert.equal(endgameSkills.groups[0].gems[1].support, true);
  assert.equal(endgameSkills.groups[0].gems[0].quality, 20);
  assert.equal(build.treeSpecs[0].nodeCount, 4);
  assert.equal(build.treeSpecs[0].masteryCount, 1);
  assert.equal(build.treeSpecs[0].jewels.length, 1);
  assert.match(build.treeSpecs[0].jewels[0].raw, /Example Trap/);
  assert.equal(build.notes, 'Level with traps.');
});

test('PoB2 WeaponSet1/2/3 children survive as separate non-normal allocations', () => {
  const xml = xmlWith().replace(
    '<Sockets>',
    '<WeaponSet1 nodes="1,2" /><WeaponSet2 nodes="3" /><WeaponSet3 nodes="4" /><Sockets>'
  );
  const build = parsePobBuild(xml);
  const spec = build.treeSpecs.find((tree) => tree.title === 'Endgame');
  assert.deepEqual(spec.nodeIds, [1, 2, 3, 4]);
  assert.deepEqual(spec.weaponSetNodeIds, { 1: [1, 2], 2: [3], 3: [4] });
  assert.equal(build.treeSpecs.find((tree) => tree.title === 'Leveling').weaponSetNodeIds &&
    Object.keys(build.treeSpecs.find((tree) => tree.title === 'Leveling').weaponSetNodeIds).length, 0);
});

test('PoB1 roots remain readable and are labelled as PoE1', () => {
  const build = parsePobBuild(xmlWith({ root: 'PathOfBuilding' }));
  assert.equal(build.game, 'poe1');
});

test('PoB note colour codes are removed without losing note text', () => {
  const build = parsePobBuild(xmlWith({ notes: '^xE8C547Cluster Trap^7 notes' }));
  assert.equal(build.notes, 'Cluster Trap notes');
});

test('item summaries use the first two header lines and keep the raw text untouched', () => {
  const raw = 'Rarity: UNIQUE\nMjölner\nTorment Club\nImplicits: 0\n+1 to all Lightning Skills';
  const summary = summarizePobItem(raw);
  assert.equal(summary.rarity, 'unique');
  assert.equal(summary.name, 'Mjölner');
  assert.equal(summary.baseType, 'Torment Club');
  assert.equal(raw.includes('+1 to all Lightning Skills'), true);
});

test('PoB share codes decode from base64url + zlib, and raw XML is accepted', async () => {
  const xml = xmlWith();
  const code = Buffer.from(zlib.deflateSync(Buffer.from(xml, 'utf8')))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  const decoded = decodePobCode(code);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.xml, xml.trim());
  const raw = await decodePobInput(xml);
  assert.equal(raw.ok, true);
  assert.equal(raw.source, 'xml');
});

test('pobb.in links use the documented public raw API with a descriptive User-Agent', async () => {
  const xml = xmlWith();
  const code = zlib.deflateSync(Buffer.from(xml, 'utf8')).toString('base64url');
  assert.equal(parsePobbSlug('https://pobb.in/qKp7M0TK22QS#1'), 'qKp7M0TK22QS');
  assert.equal(parsePobbSlug('https://example.com/qKp7M0TK22QS'), null);
  assert.deepEqual(parsePobbTarget('https://pobb.in/u/Example_User/qKp7M0TK22QS'), {
    slug: 'qKp7M0TK22QS',
    username: 'Example_User',
    pagePath: '/u/Example_User/qKp7M0TK22QS',
    rawPath: '/u/Example_User/qKp7M0TK22QS/raw'
  });
  const calls = [];
  const headers = [];
  const result = await decodePobInput('https://pobb.in/qKp7M0TK22QS', {
    async fetchImpl(url, options) {
      calls.push(url);
      headers.push(options.headers);
      return { ok: true, status: 200, text: async () => code };
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.source, 'pobb.in');
  assert.deepEqual(calls, ['https://pobb.in/qKp7M0TK22QS/raw']);
  assert.match(headers[0]['User-Agent'], /^Nyxih\/[\d.]+ \(Path of Exile companion; \+https:\/\/github\.com\/Kyro-Sohlen\/nyxih\)$/);
  const userCalls = [];
  const userResult = await decodePobInput('https://pobb.in/u/Example_User/qKp7M0TK22QS', {
    async fetchImpl(url) {
      userCalls.push(url);
      return { ok: true, status: 200, text: async () => code };
    }
  });
  assert.equal(userResult.ok, true);
  assert.deepEqual(userCalls, ['https://pobb.in/u/Example_User/qKp7M0TK22QS/raw']);
  assert.equal((await decodePobInput('not a code at all!')).ok, false);
});

test('poe.ninja PoE2 character links resolve snapshot and decode the raw PoB export code', async () => {
  const xml = xmlWith();
  const code = zlib.deflateSync(Buffer.from(xml, 'utf8')).toString('base64url');
  const ref = parsePoeNinjaUrl('https://poe.ninja/poe2/builds/standard/character/Example-1234/MyCharacter#items');
  assert.equal(ref.account, 'Example-1234');
  assert.equal(ref.name, 'MyCharacter');
  assert.equal(ref.league, 'standard');
  assert.equal(parsePoeNinjaUrl('https://poe.ninja/poe2/profile/Example-1234/standard/character/MyCharacter')?.account, 'Example-1234');
  const calls = [];
  const result = await fetchPoeNinjaPob(ref, {
    async fetchImpl(url) {
      calls.push(url);
      if (url.includes('/api/data/snapshot-versions')) {
        return { ok: true, status: 200, json: async () => [{ url: 'standard', snapshotName: 'standard', version: 'ver123' }] };
      }
      return { ok: true, status: 200, json: async () => ({ name: 'MyCharacter', pathOfBuildingExport: code }) };
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.source, 'poe.ninja');
  assert.equal(result.format, 'pob');
  assert.equal(calls.length, 2);
  assert.match(calls[0], /snapshot-versions\?league=standard/);
  assert.match(calls[1], /\/poe2\/api\/builds\/ver123\/character\?/);
  assert.match(calls[1], /overview=standard/);
  assert.match(calls[1], /account=Example%231234/);
});

test('permission-gated website imports are disabled by default and make zero network calls', async () => {
  assert.deepEqual(BUILD_SOURCE_ACCESS, {
    mobalytics: false,
    maxroll: false,
    poeNinja: false,
    solvedExile: true,
    pobbIn: true
  });
  const disabledUrls = [
    'https://mobalytics.gg/poe-2/builds/screamhearts-shadow-daggers-build-guide',
    'https://mobalytics.gg/poe-2/profile/screamheart/builds/some-build',
    'https://maxroll.gg/poe2/planner/s66a8402',
    'https://maxroll.gg/poe/pob/qm59ma0w',
    'https://poe.ninja/poe2/builds/standard/character/Example-1234/MyCharacter'
  ];
  for (const url of disabledUrls) {
    let calls = 0;
    const result = await decodePobInput(url, {
      async fetchImpl() {
        calls += 1;
        throw new Error(`disabled source must not make a request: ${url}`);
      }
    });
    assert.equal(result.ok, false, url);
    assert.match(result.message, /website import is currently disabled/i, url);
    assert.equal(calls, 0, url);
    assert.equal(result.xml, undefined, url);
  }
});

test('renderer copy hides disabled sources and automatic hydration skips them', () => {
  const builds = fs.readFileSync(new URL('../src/renderer/js/builds.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../src/renderer/builds.html', import.meta.url), 'utf8');
  assert.match(builds, /AUTOMATIC_SITE_IMPORT_DISABLED = new Set\(\['mobalytics', 'maxroll', 'poe\.ninja'\]\)/);
  const mobalyticsHydrator = builds.indexOf('async function hydrateMobalyticsEquipment');
  const maxrollHydrator = builds.indexOf('async function hydrateMaxrollItems');
  assert.ok(mobalyticsHydrator >= 0 && maxrollHydrator > mobalyticsHydrator);
  assert.match(builds.slice(mobalyticsHydrator, maxrollHydrator), /AUTOMATIC_SITE_IMPORT_DISABLED\.has\(build\.source\)/);
  assert.match(builds.slice(maxrollHydrator, maxrollHydrator + 800), /AUTOMATIC_SITE_IMPORT_DISABLED\.has\(build\.source\)/);
  assert.doesNotMatch(html, /Mobalytics|mobalytics|Maxroll|maxroll|poe\.ninja/i);
  assert.match(html, /id="pb-import-submit"[^>]*>Import build<\/button>/);
  assert.match(html, /For other build guides, open the guide\s+in your browser and paste its Path of Building export code here\./);
  assert.match(builds, /data-open-import>Import build</);
  assert.match(builds, /For other build guides, open the guide in your browser and paste its Path of Building export code here\./);
  assert.doesNotMatch(builds, /Paste a Path of Building code, pobb\.in, SolvedExile, Mobalytics or poe\.ninja page link first/);
});

test('Mobalytics guides import as PoB builds for both games, including profile-by-id URLs', async () => {
  const xml = xmlWith();
  const code = zlib.deflateSync(Buffer.from(xml, 'utf8')).toString('base64url');
  const poe2Url = 'https://mobalytics.gg/poe-2/profile/fresh-robot-jjh1h3/builds/0c164d3a-a0da-497f-8eea-d76baf4455e6';
  const poe1Url = 'https://mobalytics.gg/poe/profile/Fubgun/builds/275921a7-de1d-4d29-8bbb-c22893fa3350';
  assert.equal(parseMobalyticsUrl(poe2Url)?.kind, 'id');
  assert.equal(parseMobalyticsUrl(poe2Url)?.game, 'poe2');
  assert.equal(parseMobalyticsUrl(poe1Url)?.game, 'poe1');
  assert.equal(parseMobalyticsUrl('https://mobalytics.gg/poe-2/builds/bellshatter-martial-artist')?.kind, 'slug');
  assert.equal(parseMobalyticsUrl('https://example.com/poe-2/builds/nope'), null);
  const prepared = await fetchMobalyticsPob(parseMobalyticsUrl(poe2Url), {
    async fetchImpl(url, options) {
      assert.equal(url, 'https://mobalytics.gg/api/poe-2/v1/graphql/query');
      const body = JSON.parse(options.body);
      assert.match(body.query, /Poe2UserGeneratedDocumentInputById!/);
      assert.deepEqual(body.variables, { input: { id: '0c164d3a-a0da-497f-8eea-d76baf4455e6' } });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: { poe2: { documents: { userGeneratedDocumentById: {
            error: null,
            data: { id: '0c164d3a-a0da-497f-8eea-d76baf4455e6', data: { name: 'Profile build', pobCode: code } }
          } } } }
        })
      };
    }
  });
  assert.equal(prepared.ok, true);
  assert.equal(prepared.source, 'mobalytics');
  assert.equal(prepared.game, 'poe2');
  assert.equal(prepared.name, 'Profile build');
  const poe1 = await fetchMobalyticsPob(parseMobalyticsUrl('https://mobalytics.gg/poe/builds/fubgun-winter-orb-elementalist'), {
    async fetchImpl(url, options) {
      assert.equal(url, 'https://mobalytics.gg/api/poe/v1/graphql/query');
      const body = JSON.parse(options.body);
      assert.match(body.query, /PoeUserGeneratedDocumentInputBySlug!/);
      assert.deepEqual(body.variables, { input: { slug: 'fubgun-winter-orb-elementalist', type: 'builds' } });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: { poe: { documents: { userGeneratedDocumentBySlug: {
            error: null,
            data: { id: 'x', data: { name: 'PoE1 guide', pobCode: code } }
          } } } }
        })
      };
    }
  });
  assert.equal(poe1.ok, true);
  assert.equal(poe1.game, 'poe1');
  assert.equal(poe1.name, 'PoE1 guide');
});

test('Mobalytics profile-by-slug build URLs use the author-aware lookup', async () => {
  const url = 'https://mobalytics.gg/poe-2/profile/787prada/builds/1-0-the-infinite-eclipse-reapers-touch-assassin-end-game-build-guide';
  const ref = parseMobalyticsUrl(url);
  assert.deepEqual(ref, {
    game: 'poe2',
    kind: 'profileSlug',
    slug: '1-0-the-infinite-eclipse-reapers-touch-assassin-end-game-build-guide',
    author: '787prada',
    url
  });
  const xml = xmlWith();
  const code = zlib.deflateSync(Buffer.from(xml, 'utf8')).toString('base64url');
  const prepared = await fetchMobalyticsPob(ref, {
    async fetchImpl(endpoint, options) {
      assert.equal(endpoint, 'https://mobalytics.gg/api/poe-2/v1/graphql/query');
      const body = JSON.parse(options.body);
      if (body.operationName !== 'NyxihMobalyticsBuild') throw new Error('not the document lookup');
      assert.match(body.query, /NgfUserGeneratedDocumentInputBySlugifiedName!/);
      assert.match(body.query, /userGeneratedDocumentBySlugifiedName/);
      assert.deepEqual(body.variables, {
        input: {
          slugifiedName: '1-0-the-infinite-eclipse-reapers-touch-assassin-end-game-build-guide',
          authorProfileName: '787prada'
        }
      });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: { poe2: { documents: { userGeneratedDocumentBySlugifiedName: {
            error: null,
            data: { id: '3f5e14c9-de44-40a3-9ad8-95cf57ab6f2c', data: { name: 'Infinite Eclipse Assassin', pobCode: code } }
          } } } }
        })
      };
    }
  });
  assert.equal(prepared.ok, true);
  assert.equal(prepared.source, 'mobalytics');
  assert.equal(prepared.name, 'Infinite Eclipse Assassin');
  assert.equal(prepared.game, 'poe2');
});

test('PoB gem details synthesize the clipboard shape used by the gem price checker', () => {
  const text = gemItemText({
    name: 'Brutality II',
    level: 20,
    quality: 0,
    support: true,
    corrupted: false
  });
  assert.match(text, /^Item Class: Support Gems\nRarity: Gem\nBrutality II\n/);
  assert.match(text, /\nLevel: 20\nQuality: 0$/);
  assert.equal(gemItemText({}), '');
});

test('PoB item text resolves its missing Item Class and drops PoB-only Implicits lines', () => {
  const raw = 'Rarity: RARE\nExample Trap\nClay Trap\nImplicits: 0\n40% increased Physical Damage';
  assert.equal(inferPobItemClass(raw, 'poe2'), 'Traps');
  const prepared = preparePobItemText(raw, 'poe2');
  assert.equal(prepared.ok, true);
  assert.match(prepared.text, /^Item Class: Traps\nRarity: RARE\n/);
  assert.equal(prepared.text.includes('Implicits:'), false);
  assert.equal(preparePobItemText('Rarity: RARE\nMystery\nNot A Real Base', 'poe2').ok, false);
});
