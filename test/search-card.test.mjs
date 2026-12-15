import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { magnitudeRange, tierClass, modAffixes, modHoverText, listedAgo, artSizeFor } = require('../src/renderer/js/search-card.js');

test('small item art is sized down like GGG (rings, amulets, jewels, flasks, belts)', () => {
  assert.equal(artSizeFor({ itemClass: 'Rings', baseType: 'Sapphire Ring' }), 'small');
  assert.equal(artSizeFor({ baseType: 'Buzzing Ruby Ring of Vanquishing' }), 'small');
  assert.equal(artSizeFor({ itemClass: 'Amulets', baseType: 'Focused Amulet' }), 'small');
  assert.equal(artSizeFor({ itemClass: 'Jewels', baseType: 'Ruby' }), 'small');
  assert.equal(artSizeFor({ itemClass: 'Flasks', baseType: 'Life Flask' }), 'small');
  assert.equal(artSizeFor({ itemClass: 'Skill Gems', baseType: 'Kinetic Blast' }), 'small');
  assert.equal(artSizeFor({ itemClass: 'Belts', baseType: 'Heavy Belt' }), 'medium');
  assert.equal(artSizeFor({ itemClass: 'Daggers', baseType: 'Obsidian Dagger' }), '');
  assert.equal(artSizeFor({ itemClass: 'Body Armours', baseType: 'Astral Plate' }), '');
  assert.equal(artSizeFor({}), '');
});

test('affix hover data shows tier, roll ranges and mod names like GGG', () => {
  assert.equal(magnitudeRange([{ min: 4, max: 6 }, { min: 7, max: 11 }]), '4-6 to 7-11');
  assert.equal(magnitudeRange([{ min: '10', max: '20' }]), '10-20');
  assert.equal(magnitudeRange([{ min: 5, max: 5 }]), '5');
  assert.equal(magnitudeRange([]), '');
  assert.equal(tierClass('P8'), 'prefix');
  assert.equal(tierClass('S3'), 'suffix');
  assert.equal(tierClass(''), 'other');

  const physical = modAffixes({
    affixes: [{ name: 'Burnished', tier: 'P8', level: 8, magnitudes: [{ min: '4', max: '6' }, { min: '7', max: '11' }] }]
  });
  assert.deepEqual(physical, [
    {
      tier: 'P8',
      name: 'Burnished',
      level: 8,
      range: '4-6 to 7-11',
      cls: 'prefix',
      hoverTier: 'P8[4-6 to 7-11]',
      hoverName: 'Burnished(<=8)'
    }
  ]);
  assert.equal(modHoverText({ affixes: [{ name: 'Burnished', tier: 'P8', level: 8, magnitudes: [{ min: 4, max: 6 }, { min: 7, max: 11 }] }] }), 'P8[4-6 to 7-11] Burnished(<=8)');

  const hybrid = modAffixes({
    affixes: [
      { name: 'of Shining', tier: 'S3', level: 8, magnitudes: [{ min: '10', max: '20' }] },
      { name: "Squire's", tier: 'P8', level: 8, magnitudes: [{ min: '16', max: '20' }] }
    ]
  });
  assert.deepEqual(
    hybrid.map((part) => [part.cls, part.hoverTier, part.hoverName]),
    [
      ['suffix', 'S3[10-20]', 'of Shining(<=8)'],
      ['prefix', 'P8[16-20]', "Squire's(<=8)"]
    ]
  );
  assert.equal(
    modHoverText({
      affixes: [
        { name: 'of Shining', tier: 'S3', level: 8, magnitudes: [{ min: '10', max: '20' }] },
        { name: "Squire's", tier: 'P8', level: 8, magnitudes: [{ min: '16', max: '20' }] }
      ]
    }),
    "S3[10-20]+P8[16-20] of Shining(<=8)+Squire's(<=8)"
  );

  // PoE1-style magnitudes without tier/name still provide a range; missing
  // levels simply omit the "(<=level)" suffix.
  const noTier = modAffixes({ affixes: [{ magnitudes: [{ min: '10', max: '15' }] }] });
  assert.equal(noTier[0].hoverTier, '[10-15]');
  assert.equal(noTier[0].hoverName, '');
  const missingLevel = modAffixes({ affixes: [{ name: 'Heated', tier: 'P10', magnitudes: [{ min: '1', max: '2' }, { min: '3', max: '5' }] }] });
  assert.equal(missingLevel[0].hoverName, 'Heated');
  assert.equal(modAffixes({}).length, 0);
});

test('listing age is formatted from the fetched indexed timestamp', () => {
  const now = Date.parse('2026-12-15T01:00:00.000Z');
  assert.equal(listedAgo('2026-12-15T00:59:40.000Z', now), 'just now');
  assert.equal(listedAgo('2026-12-15T00:32:00.000Z', now), '28 minutes ago');
  assert.equal(listedAgo('2026-12-14T23:00:00.000Z', now), '2 hours ago');
  assert.equal(listedAgo('2026-12-13T01:00:00.000Z', now), '2 days ago');
  assert.equal(listedAgo('', now), '');
  assert.equal(listedAgo('not-a-date', now), '');
});

test('trade search cards use the three-column GGG layout with hover tiers and names', () => {
  const html = fs.readFileSync(new URL('../src/renderer/search.html', import.meta.url), 'utf8');
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/renderer/styles/search-ggg.css', import.meta.url), 'utf8');
  const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');

  assert.ok(html.indexOf('./js/search-card.js') > html.indexOf('./js/search-sort.js'));
  assert.ok(html.indexOf('./js/search-card.js') < html.indexOf('./js/search.js'));
  assert.ok(html.indexOf('./styles/search-ggg.css') > html.indexOf('./styles/search.css'));

  // Item column, item-tooltip column, trading column.
  for (const cls of ['ggg-card', 'ggg-layout', 'ggg-item', 'ggg-info', 'ggg-side', 'ggg-props', 'ggg-mods', 'ggg-stats', 'ggg-sockets', 'ggg-buyout', 'ggg-pricebox']) {
    assert.match(source, new RegExp(`class="[^"]*\\b${cls}\\b`), `search.js renders .${cls}`);
  }
  assert.match(source, /listing\.runes/);
  assert.doesNotMatch(source, /Socketed:/);
  // Socketed runes are drawn on the item art, not as a text row.
  assert.match(source, /class="ggg-item[^"]*"><div class="ggg-art">\$\{icon\}\$\{socketsRow\}<\/div><\/div>/);
  assert.doesNotMatch(source, /ggg-runes/);
  assert.match(source, /currencyLabel/);
  assert.match(source, /propertyValueClass/);
  assert.match(source, /-B\/O/);
  assert.match(source, /ggg-tier-base/);
  assert.match(source, /ggg-tier-hover/);
  assert.match(source, /ggg-name-hover/);
  assert.match(source, /Negotiable Price/);
  assert.match(source, /listedAgo\(listing\.indexed\)/);
  assert.doesNotMatch(source, /class="result-mod is-sortable/);

  // GGG full-listing proportions: art / tooltip / trade panel.
  assert.match(css, /\.ggg-layout\s*\{[\s\S]*?grid-template-columns:\s*160px minmax\(0, 1fr\) 310px/);
  // Tier labels and hover names sit over the tooltip at its edges, so the mod
  // text stays centred across the full tooltip width like GGG's listing.
  assert.match(css, /\.ggg-mod\s*\{[\s\S]*?position:\s*relative;[\s\S]*?padding:\s*0 42px;/);
  assert.match(css, /\.ggg-mod-tier,\s*\n\.ggg-mod-name\s*\{[\s\S]*?position:\s*absolute;/);
  assert.match(css, /\.ggg-tier-hover,[\s\S]*?\{ display: none; \}/);
  assert.match(css, /\.ggg-mod:hover \.ggg-tier-base/);
  assert.match(css, /\.ggg-mod:hover \.ggg-tier-hover/);
  assert.match(css, /\.ggg-mod:hover \.ggg-name-hover/);
  assert.match(css, /\.ggg-tier-prefix\s*\{\s*color:/);
  assert.match(css, /\.ggg-tier-suffix\s*\{\s*color:/);
  assert.match(css, /@container trade-results/);

  // Listings get the room to show all three columns, but are capped so a wide
  // window doesn't stretch the item tooltip across the whole pane.
  assert.match(css, /\.workspace\s*\{\s*grid-template-columns:\s*222px minmax\(0, 1fr\)/);
  assert.match(css, /\.search-main\s*\{\s*grid-template-columns:\s*minmax\(380px, 1fr\) minmax\(0, 1140px\)/);
  assert.match(css, /max-width:\s*1070px;\s*\n\s*margin:\s*0 auto 8px;/);
  assert.match(css, /\.results-footer\s*\{\s*max-width:\s*1070px/);

  // Electron smoke renders realistic cards and verifies hover/tier/sort data.
  assert.match(main, /searchCardOk = await searchWindow\.webContents\.executeJavaScript/);
  assert.match(main, /P8\[4-6 to 7-11\]/);
  assert.match(main, /S3\[10-20\]\+P8\[16-20\]/);
  assert.match(main, /listed 28 minutes ago/);
  assert.match(main, /Lesser Storm Rune/);
});

test('Fontin small caps, white/element values, cyan runes, sockets on art and the original glass card', () => {
  const css = fs.readFileSync(new URL('../src/renderer/styles/search-ggg.css', import.meta.url), 'utf8');
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../src/renderer/search.html', import.meta.url), 'utf8');
  const baseCss = css.split('@container')[0];
  const block = (selector) => {
    const start = baseCss.lastIndexOf(`${selector} {`);
    assert.ok(start >= 0, `missing ${selector}`);
    return baseCss.slice(start, baseCss.indexOf('}', start) + 1);
  };
  const card = block('.result-card.ggg-card');

  // Fontin regular + Fontin SmallCaps are bundled (PoE webfonts) and allowed by CSP.
  assert.match(css, /@font-face\s*\{[\s\S]*?font-family:\s*"Fontin"/);
  assert.match(css, /@font-face\s*\{[\s\S]*?font-family:\s*"Fontin SmallCaps"/);
  assert.match(css, /Fontin by Jos Buivenga \(exljbris\)/);
  assert.match(html, /font-src 'self' data:/);
  assert.match(card, /--ggg-font:\s*"Fontin"/);
  assert.match(card, /--ggg-sc-font:\s*"Fontin SmallCaps"/);
  assert.doesNotMatch(source, /smallCapsText/);
  assert.doesNotMatch(css, /\.ggg-sc\b/);
  assert.doesNotMatch(css, /font-variant-caps:\s*small-caps/);
  // Item names and stat lines use Fontin SmallCaps; other card text uses Fontin.
  assert.match(block('.ggg-title'), /var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-prop'), /var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-mod'), /var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-meta-line'), /var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-stat strong'), /var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-side'), /font-family:\s*var\(--ggg-font\)/);

  // Original Nyxih glass card + border restored; the yellow header band is gone.
  assert.match(card, /background:\s*linear-gradient\(180deg, rgba\(255, 255, 255, \.05\)/);
  assert.match(card, /border:\s*1px solid var\(--stroke\)/);
  assert.match(card, /border-radius:\s*8px/);
  assert.doesNotMatch(card, /#030303/);
  assert.match(block('.ggg-head'), /background:\s*transparent/);
  assert.doesNotMatch(block('.ggg-head'), /linear-gradient/);
  assert.match(block('.ggg-item'), /background:\s*transparent/);
  assert.match(block('.ggg-item .result-icon-frame'), /border:\s*1px solid var\(--stroke\)/);
  assert.match(block('.ggg-side'), /background:\s*transparent/);

  // Rune-sourced mods are cyan; basic implicits and explicit affixes stay blue.
  assert.match(source, /const RUNE_CYAN = '#b0d8e8'/);
  assert.match(source, /rune:\s*RUNE_CYAN/);
  assert.match(source, /implicit:\s*ITEM_BLUE/);
  assert.match(source, /explicit:\s*ITEM_BLUE/);
  assert.match(card, /--ggg-rune:\s*#b0d8e8/);

  // Socketed runes overlay the item art instead of a text row under requirements.
  assert.match(block('.ggg-sockets'), /position:\s*absolute/);
  assert.match(css, /\.ggg-socket img\s*\{[^}]*width:\s*29px/);
  assert.doesNotMatch(css, /\.ggg-runes/);
  assert.doesNotMatch(css, /\.ggg-mod-kind/);

  assert.match(card, /--ggg-blue:\s*#8080ff/);
  assert.match(card, /--ggg-white:\s*#ece8de/);
  assert.match(card, /--ggg-gold:\s*#d8c080/);
  assert.match(card, /--ggg-gold-bright:\s*#f0d878/);
  assert.match(card, /--ggg-prefix:\s*#e87070/);
  assert.match(card, /--ggg-suffix:\s*#78a8e8/);
  assert.match(card, /font-family:\s*var\(--ggg-font\)/);

  // Compact GGG text scale: labels blue, values white/element colours.
  assert.match(block('.ggg-prop'), /font:\s*13\.5px\/1\.2 var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-mod'), /font:\s*13\.5px\/1\.2 var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-meta-line'), /font:\s*12\.5px\/1\.28 var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-mod-tier,\n.ggg-mod-name'), /font:\s*400 11\.5px\/1\.2 var\(--ggg-sc-font\)/);
  assert.doesNotMatch(block('.ggg-mod-tier,\n.ggg-mod-name'), /text-transform:\s*uppercase/);
  assert.match(block('.ggg-title'), /font:\s*400 20px\/1\.12 var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-title'), /color:\s*var\(--ggg-gold-bright\)/);
  assert.match(block('.ggg-stats'), /gap:\s*3px 16px/);
  assert.match(block('.ggg-prop'), /color:\s*var\(--ggg-blue\)/);
  assert.match(css, /\.ggg-prop \.ggg-val\s*\{\s*color:\s*var\(--ggg-white\)/);
  assert.match(css, /\.ggg-prop \.ggg-val-fire\s*\{\s*color:\s*#e0644a/);
  assert.match(css, /\.ggg-prop \.ggg-val-cold\s*\{\s*color:\s*#5fa8f0/);
  assert.match(css, /\.ggg-prop \.ggg-val-lightning\s*\{\s*color:\s*#e6d155/);
  assert.match(source, /ggg-prop-sep/);
  assert.match(block('.ggg-meta-line'), /color:\s*var\(--ggg-blue\)/);
  assert.match(block('.ggg-meta-line strong'), /color:\s*var\(--ggg-white\)/);
  // Footer: grey labels, blue values.
  assert.match(block('.ggg-stat'), /color:\s*#9a9a9a/);
  assert.match(block('.ggg-stat strong'), /color:\s*var\(--ggg-blue\)/);
  assert.match(block('.ggg-stat strong'), /font:\s*400 13px\/1\.25 var\(--ggg-sc-font\)/);
  // Buyout, price box and buttons.
  assert.match(css, /\.ggg-buyout\s*\{[\s\S]*?color:\s*var\(--ggg-gold\)/);
  assert.match(css, /\.ggg-pricebox\s*\{[\s\S]*?border:\s*1px solid var\(--brass-line\)/);
  assert.match(block('.ggg-seller .result-account'), /color:\s*var\(--ggg-gold\)/);
  assert.match(block('.ggg-listed'), /color:\s*#9a9a9a/);
  assert.match(
    css,
    /\.ggg-actions \.result-action\[data-travel-index\],\s*\n\.ggg-actions \.result-action\[data-price-travel\]\s*\{[\s\S]*?rgba\(110, 150, 80/
  );
  assert.match(css, /\.ggg-actions \.result-ignore-icon\s*\{[\s\S]*?rgba\(160, 70, 74/);
  assert.match(css, /\.ggg-mod-new-group\s*\{\s*margin-top:\s*6px/);
  // Fontin attribution link lives in the results footer and opens externally.
  assert.match(source, /data-external="https:\/\/www\.exljbris\.com\/fontin\.html"/);
  assert.match(source, /openExternal\(link\.dataset\.external\)/);
});

test('rarity tinting, centred rune sockets, granted skills, league default and Open in Trade wiring', () => {
  const css = fs.readFileSync(new URL('../src/renderer/styles/search-ggg.css', import.meta.url), 'utf8');
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const ipc = fs.readFileSync(new URL('../src/main/ipc.js', import.meta.url), 'utf8');
  const preloadSrc = fs.readFileSync(new URL('../src/preload/preload.js', import.meta.url), 'utf8');
  const priceHtml = fs.readFileSync(new URL('../src/renderer/price.html', import.meta.url), 'utf8');
  const priceWindow = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  const priceView = fs.readFileSync(new URL('../src/renderer/js/views/price.js', import.meta.url), 'utf8');
  const clientSrc = fs.readFileSync(new URL('../src/main/trade/client.js', import.meta.url), 'utf8');
  const serviceSrc = fs.readFileSync(new URL('../src/main/trade/search-service.js', import.meta.url), 'utf8');
  const { mapListing } = require('../src/main/trade/client.js');

  // Rarity tints: normal grey, magic blue, rare yellow, unique brown; names follow rarity.
  // Background tints stay subtle; rarity colour lives mostly in the edge and title.
  assert.match(css, /\.rarity-frame-normal\s*\{[\s\S]*?rgba\(160, 166, 174, \.045\)/);
  assert.match(css, /\.rarity-frame-magic\s*\{[\s\S]*?rgba\(78, 108, 196, \.075\)/);
  assert.match(css, /\.rarity-frame-rare\s*\{[\s\S]*?rgba\(196, 172, 88, \.055\)/);
  assert.match(css, /\.rarity-frame-unique\s*\{[\s\S]*?rgba\(164, 96, 48, \.10\)/);
  // Hover must not overwrite the rarity edge colour.
  assert.doesNotMatch(css, /\.result-card\.ggg-card:hover\s*\{[^}]*border-color/);
  // Abyss/desecrated mods get the green edge fade like the GGG site.
  assert.match(source, /ggg-mod-desecrated/);
  assert.match(css, /\.ggg-mod\.ggg-mod-desecrated\s*\{[\s\S]*?rgba\(74, 132, 62, \.56\)/);
  assert.match(css, /\.rarity-frame-normal \.ggg-title\s*\{\s*color:\s*#ecece8/);
  assert.match(css, /\.rarity-frame-magic \.ggg-title\s*\{\s*color:\s*#93a8ff/);
  assert.match(css, /\.rarity-frame-rare \.ggg-title\s*\{\s*color:\s*#f0d878/);
  assert.match(css, /\.rarity-frame-unique \.ggg-title\s*\{\s*color:\s*#d08a4a/);

  // Rune sockets overlay the centre of the item art as individual rune sockets
  // (stacked when there are several), not a pill row at the bottom.
  assert.match(css, /\.ggg-sockets\s*\{[\s\S]*?top:\s*50%;[\s\S]*?left:\s*50%;[\s\S]*?flex-direction:\s*column;/);
  assert.match(css, /\.ggg-sockets\s*\{[\s\S]*?background:\s*transparent;/);
  assert.match(css, /\.ggg-socket\s*\{[\s\S]*?width:\s*32px;[\s\S]*?border-radius:\s*50%;/);
  // Small item art buckets: rings/jewels/flasks/gems/maps use a 68px square
  // frame instead of the tall 96x164 weapon frame; belts are wide/medium.
  assert.match(css, /\.ggg-item\.art-small\s*\{[\s\S]*?--art-w:\s*68px;[\s\S]*?--art-h:\s*68px;/);
  assert.match(css, /\.ggg-item\.art-medium\s*\{[\s\S]*?--art-w:\s*88px;[\s\S]*?--art-h:\s*68px;/);
  assert.match(css, /\.ggg-item\.art-small\s*\{[\s\S]*?--art-img-w:\s*62px;[\s\S]*?--art-img-h:\s*62px;/);
  // Listing icons are 47px-wide CDN art; never stretch them up into the frame.
  assert.match(
    css,
    /\.ggg-item \.result-icon-frame \.result-icon\s*\{[\s\S]*?width:\s*auto;[\s\S]*?height:\s*auto;[\s\S]*?max-width:\s*var\(--art-img-w\);[\s\S]*?max-height:\s*var\(--art-img-h\);/
  );
  assert.match(source, /artSizeFor\(listing\)/);
  assert.match(source, /art-\$\{artClass\}/);
  assert.match(serviceSrc, /itemClass: listing\.itemClass/);

  // Granted skills render as icon + "Grants Skill: Level N ..." rows; the
  // trigger mod that supplies them is hidden by the mapper.
  assert.match(css, /\.ggg-mod\.ggg-grant\s*\{[\s\S]*?display:\s*flex/);
  assert.match(css, /\.ggg-grant-icon img\s*\{[^}]*width:\s*28px/);
  assert.match(source, /label === 'grant'/);
  assert.match(source, /ggg-grant-icon/);
  assert.match(source, /Granted skill/);

  // Rune / bonded lines stay cyan; basic implicits + explicit stay blue;
  // desecrated (Abyss) mods are green and fractured mods tan.
  assert.match(source, /rune:\s*RUNE_CYAN/);
  assert.match(source, /bonded:\s*RUNE_CYAN/);
  assert.match(source, /implicit:\s*ITEM_BLUE/);
  assert.match(source, /desecrated:\s*'#86c98c'/);
  assert.match(source, /fractured:\s*'#c8a86a'/);
  assert.match(source, /Bonded rune modifier/);
  assert.match(source, /Desecrated \(Abyss\) modifier/);

  // Rarity comes from item.rarity, falling back to frameType if absent.
  const entry = (frameType, rarity) => ({
    id: 'r',
    listing: { price: { amount: 1, currency: 'chaos' }, account: { name: 'seller' } },
    item: { frameType, ...(rarity ? { rarity } : {}), typeLine: 'Simple Dagger', baseType: 'Simple Dagger' }
  });
  assert.equal(mapListing(entry(2), new Map(), null, 'poe2').rarity, 'rare');
  assert.equal(mapListing(entry(0), new Map(), null, 'poe2').rarity, 'normal');
  assert.equal(mapListing(entry(1), new Map(), null, 'poe2').rarity, 'magic');
  assert.equal(mapListing(entry(3), new Map(), null, 'poe2').rarity, 'unique');
  assert.equal(mapListing(entry(2, 'magic'), new Map(), null, 'poe2').rarity, 'magic');

  // No saved league -> first/current league, never a silent Standard fallback.
  assert.doesNotMatch(source, /settings\.trade\?\.league \|\| 'Standard'/);
  assert.match(source, /settings\.trade\?\.leagues\?\.\[state\.game\]/);
  assert.match(main, /Remember the league the user searched with/);
  assert.match(source, /resultsCount\.textContent = .*resultLeague/);
  assert.match(source, /updateDirtyIndicator/);
  assert.match(css, /#run-search\.is-dirty/);

  // Open in Trade from the price checker: footer button + per-listing button
  // route through Nyxih Trade Search using the exact query (or listing query).
  assert.match(priceHtml, /id="btn-open-trade-app"/);
  assert.match(priceHtml, /<symbol id="i-trade"/);
  assert.match(priceWindow, /btn-open-trade-app/);
  assert.match(priceWindow, /openInTrade\(\{/);
  assert.match(priceView, /data-listing-open-trade/);
  assert.match(priceView, /openInTrade\(\{/);
  assert.match(priceView, /data-listing-trade/);
  assert.match(preloadSrc, /openInTrade: \(payload\) => ipcRenderer\.invoke\('nyxih:trade:open-in-trade'/);
  assert.match(preloadSrc, /tradeSearchRunImported: \(payload\) => ipcRenderer\.invoke\('nyxih:trade-search:run-imported'/);
  assert.match(ipc, /nyxih:trade:open-in-trade/);
  assert.match(ipc, /nyxih:trade-search:run-imported/);
  assert.match(main, /tradeSearchOpenImported/);
  assert.match(main, /tradeSearchRunImported/);
  assert.match(clientSrc, /async function listingSearchQuery/);
  assert.match(clientSrc, /queryBody: search\.__body \|\| lastBody/);
  assert.match(source, /runImportedQuery/);
  assert.match(source, /handleTradeOpen/);
  assert.match(source, /requestServerSort/);
  assert.match(source, /state\.importedQuery/);
});

test('Search controls sit in the results row, filters collapse after search, and saved searches delete inline', () => {
  const html = fs.readFileSync(new URL('../src/renderer/search.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/renderer/styles/search-ggg.css', import.meta.url), 'utf8');
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');

  // Search/Clear moved from the top bar into the results row (same line as the count).
  const resultsHead = html.indexOf('class="results-head"');
  const runSearch = html.indexOf('id="run-search"');
  const clearFilters = html.indexOf('id="clear-filters"');
  const toggleFilters = html.indexOf('id="toggle-filters"');
  const saveSearch = html.indexOf('id="save-search"');
  assert.ok(resultsHead > 0 && runSearch > resultsHead && clearFilters > resultsHead);
  assert.ok(toggleFilters > resultsHead && saveSearch > resultsHead);
  assert.ok(html.indexOf('id="run-search"') > html.indexOf('</header>'));
  assert.ok(!html.includes('id="delete-search"'));
  assert.ok(!html.includes('id="save-name"'));

  // Only the TOP stat controls hide after a successful search; side filters stay.
  assert.doesNotMatch(css, /\.search-main\.filters-collapsed\s*\{[\s\S]*?grid-template-columns:/);
  assert.doesNotMatch(css, /\.search-main\.filters-collapsed \.filters-pane\s*\{\s*display:\s*none/);
  assert.match(css, /\.search-main\.filters-collapsed \.stats-pane > \.stats-head/);
  assert.match(css, /\.results-actions\s*\{[\s\S]*?margin-left:\s*auto/);
  assert.match(source, /function setFiltersCollapsed/);
  assert.match(source, /setFiltersCollapsed\(\(Number\(result\.total\) \|\| 0\) > 0\)/);
  assert.match(source, /setFiltersCollapsed\(true\)/);
  assert.match(source, /setFiltersCollapsed\(false\)/);
  assert.match(source, /toggle-filters/);

  // Saved searches get an inline delete affordance instead of the old footer button.
  assert.match(source, /data-saved-delete/);
  assert.match(source, /saved-item-delete/);
  assert.match(css, /\.saved-item-delete\s*\{/);
  assert.match(source, /tradeSearchDelete\(id\)/);
  assert.doesNotMatch(source, /getElementById\('delete-search'\)/);

  // Item name is clearly larger than the stat lines.
  assert.match(css, /\.ggg-title\s*\{[\s\S]*?font:\s*400 20px\/1\.12 var\(--ggg-sc-font\)/);
  assert.match(css, /\.ggg-subtitle\s*\{[^}]*font:\s*400 14px\/1\.2 var\(--ggg-sc-font\)/);
});

test('PoE2 trade links use the new pathofexile2.com site', () => {
  const { tradeUrl } = require('../src/main/trade/query.js');
  const { gameConfig } = require('../src/main/trade/game.js');
  assert.equal(
    tradeUrl('Conquerors of Wraeclast', 'abc123', 'poe2'),
    'https://pathofexile2.com/trade/search/poe2/Conquerors%20of%20Wraeclast/abc123'
  );
  assert.equal(tradeUrl('Standard', 'abc123', 'poe1'), 'https://www.pathofexile.com/trade/search/Standard/abc123');
  assert.equal(gameConfig('poe2').site, 'https://pathofexile2.com/trade');
  // Search/fetch/price-check API stays on the official trade backend.
  assert.equal(gameConfig('poe2').search, 'https://www.pathofexile.com/api/trade2/search/poe2');
  assert.equal(gameConfig('poe2').fetch, 'https://www.pathofexile.com/api/trade2/fetch');
});

test('Trade Search defaults to Instant Buyout', () => {
  const html = fs.readFileSync(new URL('../src/renderer/search.html', import.meta.url), 'utf8');
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const service = fs.readFileSync(new URL('../src/main/trade/search-service.js', import.meta.url), 'utf8');
  const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');

  assert.match(html, /<option value="securable" selected>Instant Buyout<\/option>/);
  assert.ok(html.indexOf('value="securable"') < html.indexOf('value="available"'));
  assert.match(source, /saved\.status \|\| 'securable'/);
  assert.match(source, /getElementById\('query-status'\)\.value = 'securable'/);
  assert.match(service, /status: \{ option: payload\.status \|\| 'securable' \}/);
  assert.match(main, /query-status'\)\.value === 'securable'/);
});
