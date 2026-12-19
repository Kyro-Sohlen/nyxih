import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  cleanWikitext,
  parseItemWikitext,
  resolveRequestedPages
} = require('../src/main/trade/item-info.js');

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('wiki markup is cleaned into readable item text', () => {
  const raw = [
    'Adds an {{keyword|EmpoweredShapedRegion|Empowered Shaped Region}} containing an [[Expedition]] Encounter<br>More text',
    'Use an {{il|Originator Voidstone}} in the [[Atlas of Worlds|Atlas]].<ref name="x">ignored</ref>',
    "== Mechanics ==",
    "'''Bold''' and ''italic'' with [https://example.com a link]."
  ].join('\n');
  const clean = cleanWikitext(raw);
  assert.match(clean, /Empowered Shaped Region/);
  assert.match(clean, /Expedition Encounter/);
  assert.match(clean, /Originator Voidstone/);
  assert.match(clean, /in the Atlas\./);
  assert.match(clean, /a link/);
  assert.doesNotMatch(clean, /\{\{|\[\[|<ref|\]\]|'''/);
});

test('Item template parsing extracts effect, help, drop info, level, mechanics and source URL', () => {
  const wikitext = `{{Item
|rarity_id = normal
|name = Sanguar Resin
|class_id = StackableCurrency
|drop_level = 9
|description = Apply an Upgrading Forgemark to a modifier of your choice on a Weapon or Quiver
|help_text = Right click this item then left click a weapon or quiver to apply it.
|drop_text = Obtained from [[Conquerors of Wraeclast]] encounters.
|is_drop_restricted = true
|release_version = 1.0.0
}}

'''Sanguar Resin''' is a [[currency]] item that replaces a suffix modifier with an Upgrading [[Forgemark]].

==Mechanics==
Upgrading Forgemarks upgrade the tier of the Forgemarked modifiers by 1 level.

{{Item acquisition}}

==Version history==
{{Version history table row|1.0.0|* Introduced.}}
`;
  const info = parseItemWikitext(wikitext, { game: 'poe2', title: 'Sanguar Resin' });
  assert.equal(info.found, true);
  assert.equal(info.game, 'poe2');
  assert.equal(info.wikiLabel, 'PoE 2 Wiki');
  assert.equal(info.url, 'https://www.poe2wiki.net/wiki/Sanguar_Resin');
  assert.equal(info.description, 'Apply an Upgrading Forgemark to a modifier of your choice on a Weapon or Quiver');
  assert.equal(info.help, 'Right click this item then left click a weapon or quiver to apply it.');
  assert.equal(info.drop, 'Obtained from Conquerors of Wraeclast encounters.');
  assert.equal(info.dropLevel, 9);
  assert.equal(info.dropRestricted, true);
  assert.match(info.summary, /Sanguar Resin is a currency item/);
  assert.match(info.mechanics, /upgrade the tier/);
  assert.doesNotMatch(info.mechanics, /Introduced|Version history|Item acquisition/);
});

test('soul cores use augment effects, and missing pages become a wiki search link', () => {
  const soul = `{{Item
|name = Soul Core of Tacati
|class_id = SoulCore
|drop_level = 35
|augment_stat_text = [[Martial Weapon]]: 25% increased Magnitude of [[Poison]]<br>Armour: +13% to [[Chaos Resistance]]
|help_text = Place into an empty [[Augment]] Socket in a Weapon or Armour.
|drop_text = Can appear as a reward in [[Trial of Chaos]].
}}
'''Soul Core of Tacati''' is a [[soul core]].
`;
  const info = parseItemWikitext(soul, { game: 'poe2', title: 'Soul Core of Tacati' });
  assert.equal(info.found, true);
  assert.equal(info.description, '');
  assert.match(info.effect, /25% increased Magnitude of Poison/);
  assert.match(info.effect, /13% to Chaos Resistance/);
  assert.match(info.help, /Augment Socket/);
  assert.match(info.drop, /Trial of Chaos/);
  assert.equal(info.dropLevel, 35);
  assert.equal(info.dropRestricted, false);

  const missing = parseItemWikitext('', { game: 'poe1', title: 'No Such Item' });
  assert.equal(missing.found, false);
  assert.equal(missing.search, true);
  assert.equal(missing.url, 'https://www.poewiki.net/wiki/Special:Search?search=No%20Such%20Item');
});

test('wiki API responses resolve normalized titles, redirects, and missing pages', () => {
  const response = {
    query: {
      normalized: [{ from: 'runic_astrolabe', to: 'Runic astrolabe' }],
      redirects: [{ from: 'Runic astrolabe', to: 'Runic Astrolabe' }],
      pages: {
        '1': { pageid: 1, title: 'Runic Astrolabe', revisions: [{ slots: { main: { '*': '{{Item}}' } } }] },
        '2': { pageid: 2, title: 'Other', missing: true }
      }
    }
  };
  const page = resolveRequestedPages(response, ['runic_astrolabe', 'Other', 'Absent']).get('runic_astrolabe');
  assert.equal(page.title, 'Runic Astrolabe');
  const resolved = resolveRequestedPages(response, ['runic_astrolabe', 'Other', 'Absent']);
  assert.equal(resolved.get('runic_astrolabe').title, 'Runic Astrolabe');
  assert.equal(resolved.get('Other').missing, true);
  assert.equal(resolved.get('Absent'), null);
});

test('bulk item details are fetched on demand, shown in dropdowns, and carry wiki attribution', () => {
  const main = read('src/main/main.js');
  const ipc = read('src/main/ipc.js');
  const preload = read('src/preload/preload.js');
  const price = read('src/renderer/js/views/price.js');
  const windowJs = read('src/renderer/js/price-window.js');
  const css = read('src/renderer/styles/windows.css');
  const infoModule = read('src/main/trade/item-info.js');
  const docs = read('docs/BULK-ITEM-INFO.md');
  const fixture = JSON.parse(read('test/fixtures/item-info.json'));

  assert.match(infoModule, /www\.poewiki\.net/);
  assert.match(infoModule, /www\.poe2wiki\.net/);
  assert.match(infoModule, /fetchWikiBatch/);
  assert.match(infoModule, /wiki-items-\$\{game\}/);

  assert.match(ipc, /nyxih:trade:item-info/);
  assert.match(ipc, /fetchItemInfo/);
  assert.match(ipc, /test', 'fixtures', 'item-info\.json'/);
  assert.match(preload, /itemInfo: \(payload\) => ipcRenderer\.invoke\('nyxih:trade:item-info'/);

  assert.match(price, /data-info-item/);
  assert.match(price, /data-info-toggle/);
  assert.match(price, /data-info-panel/);
  assert.match(price, /class="bulk-info-toggle"/);
  assert.match(price, /class="sibling-toggle"/);
  assert.match(windowJs, /prefetchBulkItemInfo/);
  assert.match(windowJs, /itemInfoCache/);
  assert.match(windowJs, /data-wiki-url/);
  assert.ok(windowJs.includes('poewiki\\.net|poe2wiki\\.net'));
  assert.match(windowJs, /add\('What it is'/);
  assert.match(windowJs, /add\('Effect'/);
  assert.doesNotMatch(windowJs, /How to use|Where to find it|add\('Mechanics'/);
  assert.doesNotMatch(windowJs, /community-maintained, drop info may be incomplete/);
  assert.match(price, /what it is · effect/);
  assert.match(css, /\.sibling-toggle/);
  assert.match(css, /\.sibling-detail/);
  assert.match(css, /\.info-wiki-link/);
  assert.match(main, /priceInfoOk/);
  assert.match(main, /SMOKE_FIXTURE=price-result-runic-astrolabe\.json/);
  assert.match(docs, /PoE Wiki/);
  assert.match(docs, /dropdown/i);

  assert.equal(fixture.ok, true);
  assert.equal(fixture.items['Runic Astrolabe'].found, true);
  assert.match(fixture.items['Runic Astrolabe'].drop, /Originator Voidstone/);
  assert.match(fixture.items['Sanguar Resin'].mechanics, /Acts 1-3/);
  assert.match(fixture.items['Sanguar Thread'].summary, /Sanguar Thread is a currency item/);
  assert.match(fixture.items['Sanguar Oil'].description, /Amulet or Ring/);
  assert.equal(fixture.items['Sanguar Resin'].url, 'https://www.poe2wiki.net/wiki/Sanguar_Resin');
  assert.match(fixture.items['Soul Core of Tacati'].effect, /Poison/);
});
