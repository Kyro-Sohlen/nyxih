import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { magnitudeRange, tierClass, modAffixes, modHoverText, listedAgo, artSizeFor } = require('../src/renderer/js/search-card.js');

test('small item art follows GGG item-class buckets (rings, amulets, jewels, flasks, gems, weapons, armour)', () => {
  // Accessories and small items get their own compact buckets instead of the
  // tall weapon frame; rings/amulets/jewels are the smallest art on the card.
  assert.equal(artSizeFor({ itemClass: 'Rings', baseType: 'Sapphire Ring' }), 'ring');
  assert.equal(artSizeFor({ baseType: 'Buzzing Ruby Ring of Vanquishing' }), 'ring');
  assert.equal(artSizeFor({ itemClass: 'Amulets', baseType: 'Focused Amulet' }), 'amulet');
  assert.equal(artSizeFor({ itemClass: 'Jewels', baseType: 'Ruby' }), 'jewel');
  assert.equal(artSizeFor({ itemClass: 'Flasks', baseType: 'Life Flask' }), 'flask');
  assert.equal(artSizeFor({ itemClass: 'Skill Gems', baseType: 'Kinetic Blast' }), 'gem');
  assert.equal(artSizeFor({ itemClass: 'Belts', baseType: 'Heavy Belt' }), 'belt');
  assert.equal(artSizeFor({ itemClass: 'Daggers', baseType: 'Obsidian Dagger' }), 'dagger');
  assert.equal(artSizeFor({ itemClass: 'Body Armours', baseType: 'Astral Plate' }), 'armour');
  // Weapons: tall weapons share the two-hand bucket, spears are their own,
  // one-hand weapons sit in the middle bucket.
  assert.equal(artSizeFor({ itemClass: 'Bows', baseType: 'Crude Bow' }), 'two-hand');
  assert.equal(artSizeFor({ itemClass: 'Two Hand Swords', baseType: 'Ritual Sword' }), 'two-hand');
  assert.equal(artSizeFor({ itemClass: 'Spears', baseType: 'Iron Spear' }), 'spear');
  assert.equal(artSizeFor({ itemClass: 'Wands', baseType: 'Driftwood Wand' }), 'one-hand');
  assert.equal(artSizeFor({ itemClass: 'Sceptres', baseType: 'Driftwood Sceptre' }), 'one-hand');
  // Armour slots, shields/foci/quivers and charms.
  assert.equal(artSizeFor({ itemClass: 'Helmets', baseType: 'Iron Hat' }), 'helmet');
  assert.equal(artSizeFor({ itemClass: 'Gloves', baseType: 'Rough Gloves' }), 'gloves');
  assert.equal(artSizeFor({ itemClass: 'Boots', baseType: 'Rawhide Boots' }), 'boots');
  assert.equal(artSizeFor({ itemClass: 'Shields', baseType: 'Splintered Tower Shield' }), 'shield');
  assert.equal(artSizeFor({ itemClass: 'Foci', baseType: 'Twig Focus' }), 'focus');
  assert.equal(artSizeFor({ itemClass: 'Quivers', baseType: 'Fire Arrow Quiver' }), 'quiver');
  assert.equal(artSizeFor({ itemClass: 'Charms', baseType: 'Ruby Charm' }), 'charm');
  // Endgame/currency-like icons keep compact buckets; waystones, maps and
  // logbooks share the map bucket.
  assert.equal(artSizeFor({ itemClass: 'Tablets', baseType: 'Breach Tablet' }), 'tablet');
  assert.equal(artSizeFor({ itemClass: 'Waystones', baseType: 'Waystone (Tier 1)' }), 'map');
  assert.equal(artSizeFor({ itemClass: 'Maps', baseType: 'Strand Map' }), 'map');
  assert.equal(artSizeFor({ itemClass: 'Expedition Logbooks', baseType: 'Expedition Logbook' }), 'map');
  assert.equal(artSizeFor({ itemClass: 'Runes', baseType: 'Iron Rune' }), 'rune');
  assert.equal(artSizeFor({ itemClass: 'Talismans', baseType: 'Beast Talisman' }), 'talisman');
  assert.equal(artSizeFor({ itemClass: 'Stackable Currency', baseType: 'Chaos Orb' }), 'currency');
  assert.equal(artSizeFor({ itemClass: 'Divination Cards', baseType: 'The Doctor' }), 'card');
  assert.equal(artSizeFor({ itemClass: 'Traps', baseType: 'Runic Trap' }), 'trap');
  // A gem named like a charm still gets the gem bucket; a "Rune Dagger" stays a
  // dagger and only actual rune bases use the rune bucket.
  assert.equal(artSizeFor({ itemClass: 'Stackable Currency', baseType: 'Charm Bounty', gem: true }), 'gem');
  assert.equal(artSizeFor({ itemClass: 'Gems', baseType: 'Charm Bounty' }), 'gem');
  assert.equal(artSizeFor({ itemClass: 'Daggers', baseType: 'Rune Dagger' }), 'dagger');
  assert.equal(artSizeFor({ itemClass: 'Stackable Currency', baseType: 'Charm Bounty' }), 'charm');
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
  assert.match(source, /class="ggg-item[^"]*"><div class="ggg-art">\$\{icon\}\$\{socketsRow\}<\/div>\$\{itemStatsButton \?/);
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

  // GGG full-listing proportions: unframed art / centred tooltip / trade panel.
  // The columns stay in GGG's balanced 24 / 52 / 24 ratio at every width, so
  // widening the window never squeezes the art or price columns or balloons the
  // middle.
  assert.match(css, /\.ggg-layout\s*\{[\s\S]*?grid-template-columns:\s*24% minmax\(0, 1fr\) 24%/);
  assert.match(css, /\.ggg-layout\s*\{[\s\S]*?align-items:\s*stretch;[\s\S]*?min-width:\s*0;/);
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
  // window doesn't stretch the item tooltip across the whole pane. The filter
  // pane grows on wide windows and tightens below 1180px.
  assert.match(css, /\.workspace\s*\{\s*grid-template-columns:\s*266px minmax\(0, 1fr\)/);
  assert.match(css, /\.search-main\s*\{\s*grid-template-columns:\s*clamp\(390px, 30vw, 440px\) minmax\(0, 1fr\)/);
  assert.match(css, /@media \(max-width: 1180px\)\s*\{[\s\S]*?\.workspace\s*\{\s*grid-template-columns:\s*240px minmax\(0, 1fr\)/);
  assert.match(css, /@media \(min-width: 1280px\)\s*\{[\s\S]*?\.workspace\s*\{\s*grid-template-columns:\s*216px minmax\(0, 1fr\)/);
  assert.match(css, /\.search-main\s*\{\s*grid-template-columns:\s*clamp\(560px, 42vw, 600px\) minmax\(0, 1fr\)/);
  assert.match(css, /max-width:\s*1070px;\s*\n\s*margin:\s*0 auto 8px;/);
  assert.match(css, /\.results-footer\s*\{\s*max-width:\s*1070px/);
  // Art buckets: tall weapons/armour vs compact rings/amulets/belts. The art is
  // unframed and fills the card's art slot without stretching its aspect ratio.
  for (const [bucket, body] of [
    ['two-hand', /--art-pct:\s*80%;[\s\S]*?--art-min-h:\s*120px;[\s\S]*?--art-max-h:\s*280px;/],
    ['spear', /--art-pct:\s*80%;[\s\S]*?--art-min-h:\s*120px;[\s\S]*?--art-max-h:\s*280px;/],
    ['one-hand', /--art-pct:\s*48%;[\s\S]*?--art-min-h:\s*100px;[\s\S]*?--art-max-h:\s*150px;/],
    ['armour', /--art-pct:\s*56%;[\s\S]*?--art-min-h:\s*112px;[\s\S]*?--art-max-h:\s*180px;/],
  ['ring', /--art-pct:\s*22%;[\s\S]*?--art-min-h:\s*44px;[\s\S]*?--art-max-h:\s*52px;/],
  ['amulet', /--art-pct:\s*22%;[\s\S]*?--art-min-h:\s*46px;[\s\S]*?--art-max-h:\s*54px;/],
  ['belt', /--art-pct:\s*22%;[\s\S]*?--art-min-h:\s*46px;[\s\S]*?--art-max-h:\s*54px;/],
    ['gem', /--art-pct:\s*24%;[\s\S]*?--art-min-h:\s*56px;[\s\S]*?--art-max-h:\s*72px;/]
  ]) {
    assert.match(css, new RegExp(`\\.result-card\\.ggg-card \\.ggg-item\\.art-${bucket} \\{[^}]*${body.source}`), `art-${bucket} bucket proportions`);
  }
  assert.match(css, /\.ggg-item \.result-icon-frame \.result-icon\s*\{[\s\S]*?width:\s*100%;[\s\S]*?height:\s*100%;[\s\S]*?max-width:\s*100%;[\s\S]*?max-height:\s*100%;[\s\S]*?object-fit:\s*contain;/);
  assert.match(css, /\.result-card\.ggg-card \.ggg-item \.result-icon-frame\s*\{[\s\S]*?height:\s*clamp\(var\(--art-min-h\), var\(--art-pct\), var\(--art-max-h\)\);/);
  // Narrow cards keep three columns and shrink the gutters rather than dropping
  // the tooltip or price side.
  assert.match(css, /@container trade-results \(max-width: 560px\)\s*\{[\s\S]*?\.ggg-layout\s*\{\s*grid-template-columns:\s*26% minmax\(0, 1fr\) 26%;/);

  // Electron smoke renders realistic cards and verifies hover/tier/sort data.
  assert.match(main, /searchCardOk = await searchWindow\.webContents\.executeJavaScript/);
  assert.match(main, /searchHoverOk = await searchWindow\.webContents\.executeJavaScript/);
  assert.match(main, /P8\[4-6 to 7-11\]/);
  assert.match(main, /S3\[10-20\]\+P8\[16-20\]/);
  assert.match(main, /listed 28 minutes ago/);
  assert.match(main, /Lesser Storm Rune/);
  assert.match(main, /capture\(searchWindow, 'search-card'\)/);
  assert.match(main, /capture\(searchWindow, 'search-card-hover'\)/);
});

test('Fontin small caps, white/element values, cyan runes, sockets on art and the current glass card', () => {
  const css = fs.readFileSync(new URL('../src/renderer/styles/search-ggg.css', import.meta.url), 'utf8');
  const tokens = fs.readFileSync(new URL('../src/renderer/styles/tokens.css', import.meta.url), 'utf8');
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
  assert.match(tokens, /@font-face\s*\{[\s\S]*?font-family:\s*"Fontin"/);
  assert.match(tokens, /@font-face\s*\{[\s\S]*?font-family:\s*"Fontin SmallCaps"/);
  assert.match(tokens, /Fontin by Jos Buivenga \(exljbris\)/);
  assert.match(tokens, /--font:\s*"Segoe UI Variable Text"/);
  assert.match(tokens, /--font-currency:\s*"Fontin SmallCaps"/);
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

  // The card itself is transparent; the middle item column is 70% opaque black
  // (30% see-through) and the artwork/trade columns are 50% opaque black
  // (50% see-through), so the Trade Search panel behind tints both zones.
  assert.match(card, /background:\s*transparent;/);
  assert.doesNotMatch(card, /background:\s*linear-gradient/);
  const zoneInfo = css.match(/\.result-card\.ggg-card \.ggg-layout > \.ggg-info\s*\{[\s\S]*?\n\}/);
  const zoneOutside = css.match(/\.result-card\.ggg-card \.ggg-layout > \.ggg-item,\s*\.result-card\.ggg-card \.ggg-layout > \.ggg-side\s*\{[\s\S]*?\n\}/);
  assert.ok(zoneInfo, 'middle tooltip column background rule exists');
  assert.ok(zoneOutside, 'art and trade column background rule exists');
  assert.match(zoneInfo[0], /background:\s*rgba\(0, 0, 0, 0\.70\);/);
  assert.match(zoneOutside[0], /background:\s*rgba\(0, 0, 0, 0\.50\);/);
  // Fixed GGG palette: card-local tokens keep the card identical in dark and
  // light themes. The --ggg-* aliases resolve to these local values; the
  // Price Check expanded tooltip keeps its themed --well-bg surface.
  assert.match(card, /--ggg-blue:\s*var\(--poe-mod-explicit\)/);
  assert.match(card, /--poe-mod-explicit:\s*#8c8ce8;/);
  assert.match(card, /--poe-rarity-normal:\s*#c8c8c8;/);
  assert.match(card, /--poe-rarity-magic:\s*#7996fc;/);
  assert.match(card, /--poe-rarity-rare:\s*#fcdf54;/);
  assert.match(card, /--poe-rarity-unique:\s*#ee6815;/);
  assert.match(card, /--poe-rarity-currency:\s*#a99c80;/);
  assert.match(card, /--text:\s*#d6d3cc;/);
  assert.match(card, /--muted:\s*#9aa1ab;/);
  assert.match(card, /--stroke:\s*rgba\(255, 255, 255, 0\.08\);/);
  assert.match(card, /--brass:\s*#b79a68;/);
  assert.match(card, /--good:\s*#86b892;/);
  assert.match(card, /--warn:\s*#d0ac6d;/);
  assert.match(card, /--danger:\s*#c47c7c;/);
  assert.match(card, /--rail-bg:\s*#0c0f13;/);
  // Right-side trade panel: the whites/greys adopt the old Negotiable Price
  // brown; the label itself is a slightly weaker brown.
  assert.match(card, /--ggg-side-text:\s*#c4ac83;/);
  assert.match(card, /--ggg-side-label:\s*#b79a68;/);
  assert.match(block('.ggg-side-label'), /color:\s*var\(--ggg-side-label\)/);
  assert.match(block('.ggg-price'), /color:\s*var\(--poe-rarity-currency\)/);
  assert.match(block('.ggg-price strong'), /color:\s*var\(--poe-rarity-currency\)/);
  assert.match(block('.ggg-currency'), /color:\s*var\(--poe-rarity-currency\)/);
  assert.match(block('.ggg-listed'), /color:\s*var\(--ggg-side-text\)/);
  assert.match(block('.ggg-seller .result-account'), /color:\s*var\(--ggg-side-text\)/);
  assert.match(block('.price-detail-ggg'), /background:\s*var\(--well-bg\)/);
  assert.match(card, /border:\s*1px solid var\(--stroke\)/);
  assert.match(card, /border-left:\s*2px solid var\(--stroke-strong\)/);
  assert.match(card, /border-radius:\s*8px/);
  assert.doesNotMatch(card, /#030303/);
  assert.match(block('.ggg-head'), /background:\s*transparent/);
  assert.doesNotMatch(block('.ggg-head'), /linear-gradient/);
  assert.match(block('.ggg-item'), /background:\s*transparent/);
  // Art is unframed in the current card: no border, no frame box, fitted by the
  // item-class bucket.
  const artFrame = block('.result-card.ggg-card .ggg-item .result-icon-frame');
  assert.doesNotMatch(artFrame, /border(?:-color|-style|-width)?:/, 'the base card art frame adds no border');
  // The later bucket rule (after the container queries) fits the art slot and
  // explicitly removes the old frame border/background.
  assert.match(
    css,
    /\.result-card\.ggg-card \.ggg-item \.result-icon-frame\s*\{[\s\S]*?height:\s*clamp\(var\(--art-min-h\), var\(--art-pct\), var\(--art-max-h\)\);[\s\S]*?overflow:\s*visible;[\s\S]*?border:\s*0;[\s\S]*?border-radius:\s*0;[\s\S]*?background:\s*transparent;/
  );
  assert.match(block('.ggg-side'), /background:\s*transparent/);

  // Rune-sourced mods are cyan; basic implicits and explicit affixes stay blue.
  assert.match(source, /const RUNE_CYAN = 'var\(--poe-mod-rune\)'/);
  assert.match(source, /rune:\s*RUNE_CYAN/);
  assert.match(source, /implicit:\s*ITEM_BLUE/);
  assert.match(source, /explicit:\s*ITEM_BLUE/);
  assert.match(card, /--ggg-rune:\s*var\(--poe-mod-rune\)/);

  // Socketed runes overlay the item art instead of a text row under requirements.
  assert.match(block('.ggg-sockets'), /position:\s*absolute/);
  assert.match(block('.ggg-sockets'), /top:\s*50%;/);
  assert.match(block('.ggg-sockets'), /left:\s*50%;/);
  assert.match(block('.ggg-sockets'), /display:\s*grid;/);
  assert.match(block('.ggg-sockets'), /grid-template-columns:\s*repeat\(2,/);
  assert.match(block('.ggg-socket'), /border-radius:\s*50%;/);
  // The card overrides the base socket size so runes sit on the art without
  // overpowering compact items.
  assert.match(css, /\.result-card\.ggg-card \.ggg-socket\s*\{[^}]*width:\s*24px;[^}]*height:\s*24px;/);
  assert.match(css, /\.result-card\.ggg-card \.ggg-socket img\s*\{[^}]*width:\s*21px;[^}]*height:\s*21px;/);
  assert.doesNotMatch(css, /\.ggg-runes/);
  assert.doesNotMatch(css, /\.ggg-mod-kind/);

  assert.match(card, /--ggg-blue:\s*var\(--poe-mod-explicit\)/);
  assert.match(card, /--ggg-white:\s*var\(--text\)/);
  assert.match(card, /--ggg-gold:\s*var\(--poe-mod-fractured\)/);
  assert.match(card, /--ggg-gold-bright:\s*var\(--poe-mod-sanctified\)/);
  assert.match(card, /--ggg-prefix:\s*var\(--poe-mod-prefix\)/);
  assert.match(card, /--ggg-suffix:\s*var\(--poe-mod-suffix\)/);
  assert.match(card, /font-family:\s*var\(--ggg-font\)/);

  // Compact GGG text scale: labels blue, values white/element colours.
  assert.match(block('.ggg-prop'), /font:\s*13\.5px\/1\.2 var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-mod'), /font:\s*13\.5px\/1\.2 var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-meta-line'), /font:\s*13px\/1\.28 var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-mod-tier,\n.ggg-mod-name'), /font:\s*400 13px\/1\.2 var\(--ggg-sc-font\)/);
  assert.doesNotMatch(block('.ggg-mod-tier,\n.ggg-mod-name'), /text-transform:\s*uppercase/);
  assert.match(block('.ggg-title'), /font:\s*400 20px\/1\.12 var\(--ggg-sc-font\)/);
  assert.match(block('.ggg-title'), /color:\s*var\(--ggg-gold-bright\)/);
  assert.match(block('.ggg-stats'), /gap:\s*3px 16px/);
  assert.match(block('.ggg-prop'), /color:\s*var\(--ggg-blue\)/);
  assert.match(css, /\.ggg-prop \.ggg-val\s*\{\s*color:\s*var\(--ggg-white\)/);
  assert.match(css, /\.ggg-prop \.ggg-val-fire\s*\{\s*color:\s*var\(--poe-fire\)/);
  assert.match(css, /\.ggg-prop \.ggg-val-cold\s*\{\s*color:\s*var\(--poe-cold\)/);
  assert.match(css, /\.ggg-prop \.ggg-val-lightning\s*\{\s*color:\s*var\(--poe-lightning\)/);
  assert.match(source, /ggg-prop-sep/);
  assert.match(block('.ggg-meta-line'), /color:\s*var\(--ggg-blue\)/);
  assert.match(block('.ggg-meta-line strong'), /color:\s*var\(--ggg-white\)/);
  // Footer: grey labels, blue values.
  assert.match(block('.ggg-stat'), /color:\s*var\(--muted\)/);
  assert.match(block('.ggg-stat strong'), /color:\s*var\(--ggg-blue\)/);
  assert.match(block('.ggg-stat strong'), /font:\s*400 13px\/1\.25 var\(--ggg-sc-font\)/);
  // Buyout, borderless trade panel and colour-mixed action buttons.
  assert.match(css, /\.ggg-buyout\s*\{[\s\S]*?color:\s*var\(--poe-rarity-currency\)/);
  assert.match(css, /\.ggg-pricebox\s*\{[\s\S]*?border:\s*0;/);
  assert.match(block('.ggg-seller .result-account'), /color:\s*var\(--ggg-side-text\)/);
  assert.match(block('.ggg-listed'), /color:\s*var\(--ggg-side-text\)/);
  assert.match(
    css,
    /\.ggg-actions \.result-action\[data-travel-index\],\s*\n\.ggg-actions \.result-action\[data-price-travel\]\s*\{[\s\S]*?color-mix\(in srgb, var\(--good\) 55%, transparent\)/
  );
  assert.match(css, /\.ggg-actions \.result-ignore-icon\s*\{[\s\S]*?color-mix\(in srgb, var\(--danger\) 55%, transparent\)/);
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
  // Rarity frames stay transparent (the three column backgrounds own the
  // per-area opacity); rarity colour lives in the edge and title.
  assert.match(css, /\.result-card\.ggg-card\.rarity-frame-normal\s*\{[^}]*border-color:\s*var\(--stroke\);[^}]*background:\s*transparent;/);
  assert.match(css, /\.result-card\.ggg-card\.rarity-frame-magic\s*\{[^}]*border-color:\s*color-mix\(in srgb, var\(--poe-rarity-magic\) 36%, transparent\);[^}]*background:\s*transparent;/);
  assert.match(css, /\.result-card\.ggg-card\.rarity-frame-rare\s*\{[^}]*border-color:\s*color-mix\(in srgb, var\(--poe-rarity-rare\) 34%, transparent\);[^}]*background:\s*transparent;/);
  assert.match(css, /\.result-card\.ggg-card\.rarity-frame-unique\s*\{[^}]*border-color:\s*color-mix\(in srgb, var\(--poe-rarity-unique\) 48%, transparent\);[^}]*background:\s*transparent;/);
  // Hover must not overwrite the rarity edge colour.
  assert.doesNotMatch(css, /\.result-card\.ggg-card:hover\s*\{[^}]*border-color/);
  // Abyss/desecrated mods get the green edge fade like the GGG site.
  assert.match(source, /ggg-mod-desecrated/);
  assert.match(css, /\.ggg-mod\.ggg-mod-desecrated\s*\{[\s\S]*?color-mix\(in srgb, var\(--poe-mod-desecrated\) 18%/);
  assert.match(css, /\.rarity-frame-normal \.ggg-title\s*\{\s*color:\s*var\(--poe-rarity-normal\)/);
  assert.match(css, /\.rarity-frame-magic \.ggg-title\s*\{\s*color:\s*var\(--poe-rarity-magic\)/);
  assert.match(css, /\.rarity-frame-rare \.ggg-title\s*\{\s*color:\s*var\(--poe-rarity-rare\)/);
  assert.match(css, /\.rarity-frame-unique \.ggg-title\s*\{\s*color:\s*var\(--poe-rarity-unique\)/);

  // Rune sockets overlay the centre of the item art as individual rune sockets
  // (stacked when there are several), not a pill row at the bottom.
  assert.match(css, /\.ggg-sockets\s*\{[\s\S]*?top:\s*50%;[\s\S]*?left:\s*50%;[\s\S]*?display:\s*grid;/);
  assert.match(css, /\.ggg-sockets\s*\{[\s\S]*?background:\s*transparent;/);
  assert.match(css, /\.ggg-socket\s*\{[\s\S]*?width:\s*32px;[\s\S]*?border-radius:\s*50%;/);
  // Art uses per-class height buckets (fraction of the row, clamped) instead of
  // one fixed frame: 2H/spears fill the row, armour is large, helmets/gloves/
  // boots/flasks sit around a third, rings/amulets/jewels are the smallest and
  // belts are wide/short. Reference ratios come from GGG's listing cards.
  for (const [bucket, body] of [
    ['two-hand', /--art-pct:\s*80%;[\s\S]*?--art-min-h:\s*120px;[\s\S]*?--art-max-h:\s*280px;/],
    ['spear', /--art-pct:\s*80%;[\s\S]*?--art-min-h:\s*120px;[\s\S]*?--art-max-h:\s*280px;/],
    ['one-hand', /--art-pct:\s*48%;[\s\S]*?--art-min-h:\s*100px;[\s\S]*?--art-max-h:\s*150px;/],
    ['armour', /--art-pct:\s*56%;[\s\S]*?--art-min-h:\s*112px;[\s\S]*?--art-max-h:\s*180px;/],
    ['helmet', /--art-pct:\s*34%;[\s\S]*?--art-min-h:\s*88px;[\s\S]*?--art-max-h:\s*100px;/],
    ['gloves', /--art-pct:\s*34%;[\s\S]*?--art-min-h:\s*88px;[\s\S]*?--art-max-h:\s*100px;/],
    ['boots', /--art-pct:\s*34%;[\s\S]*?--art-min-h:\s*88px;[\s\S]*?--art-max-h:\s*100px;/],
    ['flask', /--art-pct:\s*34%;[\s\S]*?--art-min-h:\s*88px;[\s\S]*?--art-max-h:\s*100px;/],
    ['shield', /--art-pct:\s*30%;[\s\S]*?--art-min-h:\s*80px;[\s\S]*?--art-max-h:\s*92px;/],
  ['belt', /--art-pct:\s*22%;[\s\S]*?--art-min-h:\s*46px;[\s\S]*?--art-max-h:\s*54px;/],
  ['ring', /--art-pct:\s*22%;[\s\S]*?--art-min-h:\s*44px;[\s\S]*?--art-max-h:\s*52px;/],
  ['amulet', /--art-pct:\s*22%;[\s\S]*?--art-min-h:\s*46px;[\s\S]*?--art-max-h:\s*54px;/],
  ['jewel', /--art-pct:\s*20%;[\s\S]*?--art-min-h:\s*42px;[\s\S]*?--art-max-h:\s*50px;/],
    ['gem', /--art-pct:\s*24%;[\s\S]*?--art-min-h:\s*56px;[\s\S]*?--art-max-h:\s*72px;/],
    ['rune', /--art-pct:\s*16%;[\s\S]*?--art-min-h:\s*40px;[\s\S]*?--art-max-h:\s*47px;/],
    ['map', /--art-pct:\s*22%;[\s\S]*?--art-min-h:\s*56px;[\s\S]*?--art-max-h:\s*66px;/],
    ['tablet', /--art-pct:\s*20%;[\s\S]*?--art-min-h:\s*48px;[\s\S]*?--art-max-h:\s*60px;/]
  ]) {
    assert.match(css, new RegExp(`\\.result-card\\.ggg-card \\.ggg-item\\.art-${bucket} \\{[^}]*${body.source}`), `art-${bucket} bucket proportions`);
  }
  // The frame provides the clamp; the icon fills it with object-fit: contain so
  // it is never stretched or cropped.
  assert.match(
    css,
    /\.result-card\.ggg-card \.ggg-item \.result-icon-frame \.result-icon\s*\{[\s\S]*?width:\s*100%;[\s\S]*?height:\s*100%;[\s\S]*?max-width:\s*100%;[\s\S]*?max-height:\s*100%;[\s\S]*?object-fit:\s*contain;/
  );
  assert.match(css, /\.result-card\.ggg-card \.ggg-item \.result-icon-frame\s*\{[\s\S]*?height:\s*clamp\(var\(--art-min-h\), var\(--art-pct\), var\(--art-max-h\)\);/);
  assert.match(source, /artSizeFor\(listing\)/);
  assert.match(source, /art-\$\{artClass\}/);
  assert.match(serviceSrc, /itemClass: listing\.itemClass/);

  // Granted skills render as icon + "Grants Skill: Level N ..." rows; the
  // trigger mod that supplies them is hidden by the mapper.
  assert.match(css, /\.ggg-mod\.ggg-grant\s*\{[\s\S]*?display:\s*flex/);
  assert.match(css, /\.ggg-grant-icon img\s*\{[^}]*width:\s*20px/);
  assert.match(source, /label === 'grant'/);
  assert.match(source, /ggg-grant-icon/);
  assert.match(source, /Granted skill/);

  // Rune / bonded lines stay cyan; basic implicits + explicit stay blue;
  // desecrated (Abyss) mods are green and fractured mods tan.
  assert.match(source, /rune:\s*RUNE_CYAN/);
  assert.match(source, /bonded:\s*RUNE_CYAN/);
  assert.match(source, /implicit:\s*ITEM_BLUE/);
  assert.match(source, /desecrated:\s*'var\(--poe-mod-desecrated\)'/);
  assert.match(source, /fractured:\s*'var\(--poe-mod-fractured\)'/);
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

test('Search controls sit above the Listings count, filters collapse after search, and saved searches use an overflow menu', () => {
  const html = fs.readFileSync(new URL('../src/renderer/search.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/renderer/styles/search-ggg.css', import.meta.url), 'utf8');
  const searchCss = fs.readFileSync(new URL('../src/renderer/styles/search.css', import.meta.url), 'utf8');
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');

  // Search / Clear / Live / Hide filters / Save search sit in the top-right
  // toolbar above the Listings count, with Open on site at the right edge; the
  // results row only carries the Listings label, count and ignored-player chip.
  const resultsHead = html.indexOf('class="results-head"');
  const toolbar = html.indexOf('class="trade-toolbar"');
  const runSearch = html.indexOf('id="run-search"');
  const clearFilters = html.indexOf('id="clear-filters"');
  const toggleFilters = html.indexOf('id="toggle-filters"');
  const saveSearch = html.indexOf('id="save-search"');
  const toggleLive = html.indexOf('id="toggle-live"');
  const openTrade = html.indexOf('id="open-trade"');
  assert.ok(resultsHead > 0 && toolbar > 0 && resultsHead > toolbar, 'the toolbar precedes the results row');
  for (const [name, at] of [
    ['run-search', runSearch],
    ['clear-filters', clearFilters],
    ['toggle-filters', toggleFilters],
    ['save-search', saveSearch],
    ['toggle-live', toggleLive],
    ['open-trade', openTrade]
  ]) {
    assert.ok(at > toolbar && at < resultsHead, `${name} lives in the toolbar above the Listings count`);
  }
  assert.ok(html.indexOf('id="run-search"') > html.indexOf('</header>'));
  assert.ok(!html.includes('id="delete-search"'));
  assert.ok(!html.includes('id="save-name"'));
  // The controls are grouped in the toolbar: actions and Open on site at the
  // right edge, above the count.
  const toolbarHtml = html.slice(toolbar, resultsHead);
  assert.match(toolbarHtml, /<div class="results-actions">[\s\S]*?id="toggle-live"[\s\S]*?id="run-search"[\s\S]*?id="clear-filters"[\s\S]*?id="toggle-filters"[\s\S]*?id="save-search"/);
  assert.ok(toolbarHtml.indexOf('id="open-trade"') > toolbarHtml.indexOf('id="save-search"'));
  assert.doesNotMatch(html, /class="trade-footer"/);
  // The results row no longer contains Search/Clear/filter controls.
  const resultsHeadHtml = html.slice(resultsHead, html.indexOf('id="search-activity"', resultsHead));
  assert.doesNotMatch(resultsHeadHtml, /id="(?:run-search|clear-filters|toggle-filters|save-search|toggle-live|open-trade)"/);
  assert.match(resultsHeadHtml, /id="results-count"/);
  assert.match(resultsHeadHtml, /id="clear-ignored"/);

  // Toolbar CSS: right-aligned, above the listings header; any old in-row
  // results-actions are hidden.
  assert.match(searchCss, /\.trade-toolbar\s*\{[\s\S]*?flex:\s*none;[\s\S]*?display:\s*flex;[\s\S]*?justify-content:\s*flex-end;/);
  assert.match(searchCss, /\.trade-toolbar \.results-actions\s*\{\s*flex:\s*0 1 auto;\s*margin-left:\s*0;\s*\}/);
  assert.match(searchCss, /\.trade-toolbar \.open-trade-btn\s*\{\s*margin-left:\s*0;\s*\}/);
  assert.match(searchCss, /\.trade-toolbar \+ \.results-head\s*\{/);
  assert.match(searchCss, /\.results-head \.results-actions\s*\{\s*display:\s*none;\s*\}/);
  assert.match(searchCss, /\.results-actions-sep\s*\{/);
  assert.match(searchCss, /\.results-actions #save-search\s*\{/);
  assert.match(css, /\.results-head \{ flex-wrap: wrap; max-width: none;/);

  // Only the TOP stat controls hide after a successful search; side filters stay.
  assert.doesNotMatch(css, /\.search-main\.filters-collapsed\s*\{[\s\S]*?grid-template-columns:/);
  assert.doesNotMatch(css, /\.search-main\.filters-collapsed \.filters-pane\s*\{\s*display:\s*none/);
  assert.match(css, /\.search-main\.filters-collapsed \.stat-filter-block \{\s*display:\s*none;\s*\}/);
  assert.match(css, /\.search-main\.filters-collapsed \.results-head \{\s*margin-top:\s*0;\s*border-top:\s*0;\s*padding-top:\s*10px;\s*\}/);
  assert.match(source, /function setFiltersCollapsed/);
  assert.match(source, /state\.tradeLayout !== 'stacked' &&[\s\S]{0,180}?!options\.keepFiltersOpen/);
  assert.match(source, /if \(stacked\) setFiltersCollapsed\(false\)/);
  assert.match(source, /runSearch\(\{ keepFiltersOpen: true \}\)/);
  // Toggling uses the current collapsed state; resets expand the filters again.
  assert.match(source, /setFiltersCollapsed\(!main\?\.classList\.contains\('filters-collapsed'\)\)/);
  assert.match(source, /setFiltersCollapsed\(false\)/);
  assert.match(source, /toggle-filters/);
  assert.match(source, /button\.textContent = collapsed \? 'Show filters' : 'Hide filters'/);

  // Saved searches have the run affordance plus an overflow menu, notes and drag/drop.
  assert.match(source, /data-saved-menu/);
  assert.match(source, /saved-item-menu-btn/);
  assert.match(searchCss, /\.saved-item-menu-btn\s*\{/);
  assert.match(source, /data-saved-action="update"/);
  assert.match(source, /data-saved-action="rename"/);
  assert.match(source, /data-saved-action="note"/);
  assert.match(source, /data-saved-action="delete"/);
  assert.match(source, /tradeSearchUpdate\(/);
  assert.match(source, /tradeSearchArrange\(/);
  assert.match(source, /saved-item-note/);
  assert.match(source, /draggable="true"/);
  assert.match(source, /tradeSearchDelete\(item\.id\)/);
  assert.doesNotMatch(source, /getElementById\('delete-search'\)/);
  assert.match(html, /id="saved-edit-dialog"/);
  assert.match(html, /id="saved-new-category-add"[\s\S]*?<svg/);
  assert.match(html, /saved-form-btn/);
  assert.doesNotMatch(source, /saved-item-delete/);

  // The per-listing item-stat filter sits in the art column's lower-left corner.
  const infoStart = source.indexOf('<div class="ggg-info">');
  const sideStart = source.indexOf('<aside class="ggg-side">');
  assert.ok(infoStart > 0 && sideStart > infoStart);
  assert.doesNotMatch(source.slice(infoStart, sideStart), /ggg-filter-stats-row/);
  assert.match(source, /<div class="ggg-art">\$\{icon\}\$\{socketsRow\}<\/div>\$\{itemStatsButton \? `<div class="ggg-filter-stats-row">/);
  assert.match(source, /has-filter-stats/);
  assert.match(css, /\.result-card\.ggg-card \.ggg-item \.ggg-filter-stats-row\s*\{[\s\S]*?position:\s*absolute;[\s\S]*?left:\s*6px;[\s\S]*?bottom:\s*6px;/);
  assert.match(css, /\.ggg-item\.has-filter-stats \.ggg-art\s*\{[^}]*inset:\s*8px 6px 34px;/);

  // Item name is clearly larger than the stat lines.
  assert.match(css, /\.ggg-title\s*\{[\s\S]*?font:\s*400 20px\/1\.12 var\(--ggg-sc-font\)/);
  assert.match(css, /\.ggg-subtitle\s*\{[^}]*font:\s*400 14px\/1\.2 var\(--ggg-sc-font\)/);
});

test('the default AND stat group is implicit like GGG while extra groups keep their type labels', () => {
  const html = fs.readFileSync(new URL('../src/renderer/search.html', import.meta.url), 'utf8');
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/renderer/styles/search.css', import.meta.url), 'utf8');

  assert.match(html, /id="stats-head-actions"/);
  assert.match(source, /function renderImplicitStatGroupActions/);
  assert.match(source, /const implicitFirst = Boolean/);
  assert.match(source, /const head = implicit \? '' :/);
  assert.match(source, /implicit: implicitFirst && group\.id === firstGroup\.id/);
  assert.match(source, /stat-group-type-btn/);
  assert.match(css, /\.stat-group-edit\s*\{/);
});

test('successful Travel to Hideout closes Trade Search while failures stay open', () => {
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const start = source.indexOf("resultsEl.querySelectorAll('[data-travel-index]')");
  const end = source.indexOf('// Auto-load the next page', start);
  assert.ok(start >= 0 && end > start, 'travel click handler found');
  const handler = source.slice(start, end);
  assert.match(handler, /if \(result\?\.ok\) \{/);
  assert.match(handler, /Travel request sent\. Closing Trade Search/);
  assert.match(handler, /window\.nyxih\?\.tradeSearchClose\?\.\(\)/);
  assert.match(handler, /setTimeout\(\(\) => \{/);
  assert.match(handler, /if \(result\?\.login\) \{[\s\S]*?return;/);
  assert.match(handler, /if \(sold\) \{[\s\S]*?return;/);
});

test('saved-search notes use the floating Note window with no title field', () => {
  const searchJs = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const noteJs = fs.readFileSync(new URL('../src/renderer/js/note-window.js', import.meta.url), 'utf8');
  const noteHtml = fs.readFileSync(new URL('../src/renderer/note.html', import.meta.url), 'utf8');
  const noteCss = fs.readFileSync(new URL('../src/renderer/styles/note.css', import.meta.url), 'utf8');
  const preload = fs.readFileSync(new URL('../src/preload/preload.js', import.meta.url), 'utf8');
  const ipc = fs.readFileSync(new URL('../src/main/ipc.js', import.meta.url), 'utf8');
  const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');

  assert.match(searchJs, /\? 'Open Note' : 'Add Note'/);
  assert.match(searchJs, /tradeSearchNoteOpen\?\.\(item\.id\)/);
  assert.match(searchJs, /onTradeSearchNoteSaved/);
  assert.doesNotMatch(searchJs, /openSavedEditDialog\('note'/);
  assert.match(noteJs, /note\.mode === 'search'/);
  assert.match(noteJs, /tradeSearchNoteSave/);
  assert.match(noteJs, /is-search-note/);
  assert.match(noteCss, /\.note-body\.is-search-note \.note-name/);
  assert.match(noteHtml, /id="note-eyebrow"/);
  assert.match(preload, /tradeSearchNoteOpen/);
  assert.match(preload, /onTradeSearchNoteSaved/);
  assert.match(ipc, /nyxih:trade-search:note-open/);
  assert.match(main, /mode: 'search'/);
});

test('selected stat rows become their own stat search field', () => {
  const html = fs.readFileSync(new URL('../src/renderer/search.html', import.meta.url), 'utf8');
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/renderer/styles/search.css', import.meta.url), 'utf8');

  assert.match(html, /id="stat-row-suggestions"/);
  assert.match(source, /class="stat-row-edit"[^>]*data-stat-edit="\$\{index\}"/);
  assert.match(source, /function renderStatSuggestionList/);
  assert.match(source, /renderStatSuggestionList\(rowSuggestionsEl/);
  assert.match(source, /function beginStatEdit/);
  assert.match(source, /dataset\.statEditInput/);
  assert.match(source, /function replaceEditedStat/);
  assert.match(css, /\.stat-row\.is-editing/);
  assert.match(css, /\.stat-row-suggestions\s*\{/);
});

test('trade side panel gets more vertical air and granted-skill rows stay quiet', () => {
  const css = fs.readFileSync(new URL('../src/renderer/styles/search-ggg.css', import.meta.url), 'utf8');
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const baseCss = css.split('@container')[0];
  const block = (selector) => {
    const start = baseCss.lastIndexOf(`${selector} {`);
    assert.ok(start >= 0, `missing ${selector}`);
    return baseCss.slice(start, baseCss.indexOf('}', start) + 1);
  };

  // Right trade panel: more vertical air between price, fee, seller, listed
  // age and actions so the column reads as separate rows instead of one stack.
  const side = block('.ggg-side');
  assert.match(side, /gap:\s*8px;/);
  assert.match(side, /padding:\s*14px 12px;/);
  assert.match(block('.ggg-fee'), /margin-top:\s*2px;/);
  assert.match(block('.ggg-seller'), /margin-top:\s*2px;/);
  assert.match(block('.ggg-listed'), /margin-top:\s*2px;/);
  assert.match(block('.ggg-actions'), /margin-top:\s*6px;/);

  // Narrow containers tighten the same spacing so the price column still fits.
  assert.match(
    css,
    /@container trade-results \(max-width: 740px\)\s*\{[\s\S]*?\.ggg-side\s*\{\s*padding:\s*12px 6px;\s*gap:\s*6px;\s*\}/
  );
  assert.match(
    css,
    /@container trade-results \(max-width: 740px\)\s*\{[\s\S]*?\.ggg-fee,\s*\n\s*\.ggg-seller,\s*\n\s*\.ggg-listed\s*\{\s*margin-top:\s*1px;\s*\}/
  );
  assert.match(
    css,
    /@container trade-results \(max-width: 740px\)\s*\{[\s\S]*?\.ggg-actions\s*\{\s*margin-top:\s*4px;\s*\}/
  );
  assert.match(
    css,
    /@container trade-results \(max-width: 560px\)\s*\{[\s\S]*?\.ggg-side\s*\{\s*padding:\s*10px 4px;\s*gap:\s*5px;\s*\}/
  );

  // Granted skills: smaller icon and text, and a muted blue row. The row
  // opacity mutes the inline item-blue (kept as `grant: ITEM_BLUE` so the
  // startup smoke colour check still holds); icon, text and the quiet hover
  // (no highlight, no box change) are preserved.
  const grant = block('.ggg-mod.ggg-grant');
  assert.match(grant, /display:\s*flex;/);
  assert.match(grant, /gap:\s*6px;/);
  assert.match(grant, /padding:\s*1px 8px;/);
  assert.match(grant, /font-size:\s*13px;/);
  assert.match(grant, /font-weight:\s*400;/);
  assert.match(grant, /opacity:\s*0\.78;/);
  assert.match(css, /\.ggg-mod\.ggg-grant:hover\s*\{\s*background:\s*transparent;\s*box-shadow:\s*none;\s*\}/);
  assert.match(block('.ggg-grant-icon'), /flex:\s*0 0 auto;[\s\S]*?width:\s*22px;[\s\S]*?height:\s*22px;/);
  assert.match(block('.ggg-grant-icon img'), /width:\s*20px;[\s\S]*?height:\s*20px;[\s\S]*?object-fit:\s*contain;/);
  assert.match(source, /grant:\s*ITEM_BLUE/);
  assert.match(source, /ggg-grant-icon/);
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

test('Trade Search has per-item Filter by Item Stats and Enter runs the search', () => {
  const html = fs.readFileSync(new URL('../src/renderer/search.html', import.meta.url), 'utf8');
  const source = fs.readFileSync(new URL('../src/renderer/js/search.js', import.meta.url), 'utf8');
  const sort = fs.readFileSync(new URL('../src/renderer/js/search-sort.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/renderer/styles/search-ggg.css', import.meta.url), 'utf8');

  assert.match(html, /class="trade-toolbar"/);
  assert.match(source, /function filterByItemStats\(listing\)/);
  assert.match(source, /statFiltersForMods\(listing\.mods, state\.meta, \{/);
  assert.match(source, /itemClass: listing\.itemClass \|\| listing\.preview\?\.itemClass/);
  assert.match(source, /itemTags: Array\.isArray\(listing\.preview\?\.tags\)/);
  assert.match(sort, /filters\.push\(\{[\s\S]*?min: '',[\s\S]*?max: ''/);
  assert.match(source, /const group = state\.statGroups\[0\];/);
  assert.match(source, /added to the default filter group/);
  assert.match(source, /data-item-stats-index="\$\{index\}"/);
  assert.match(source, /title="Filter by Item Stats"/);
  assert.match(source, /class="ggg-filter-stats"/);
  assert.match(source, /resultsEl\.querySelectorAll\('\[data-item-stats-index\]'\)/);
  assert.match(css, /\.ggg-filter-stats-row\s*\{/);
  assert.match(css, /\.ggg-filter-stats\s*\{/);

  // Enter submits from the item/stat search inputs and from ordinary filter
  // fields; a focused stat/name suggestion is selected first.
  assert.match(source, /queryNameEl\.addEventListener\('keydown'[\s\S]*?void runSearch\(\)/);
  assert.match(source, /statQueryEl\.addEventListener\('keydown'[\s\S]*?void runSearch\(\)/);
  assert.match(source, /document\.addEventListener\('keydown'[\s\S]*?event\.key === 'Enter'[\s\S]*?void runSearch\(\)/);
  assert.doesNotMatch(source, /serverSortByModifier/);
});
