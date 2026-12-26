import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { plainPobItemText, pobItemPreviewListing } from '../src/renderer/js/build-item-preview.js';
import { summarizePobItem } from '../src/renderer/js/pob-parser.js';
import { gggListingDetailHtml } from '../src/renderer/js/views/price.js';

const raw = [
  'Rarity: RARE',
  'Reckoner Jacket',
  'Reckoner Jacket',
  'Implicits: 0',
  '+26% to Lightning Resistance',
  'Hits against you have 48% reduced Critical Damage Bonus',
  '+182 to Evasion Rating',
  '+56 to maximum Energy Shield',
  '140% increased Evasion and Energy Shield',
  'Gain 5% of maximum Life as Extra maximum Energy Shield',
  'This base is new and awesome, <b>{Tailwind} when you enter Stealth is amazing and you are essentially always at 10 <b>{Tailwind }Stacks.',
  'I highly recommend <rgb(242, 191, 67)>{Chaos Inoculation} even if the tag is <u>{<b>{DOES NOT}} what you expect.'
].join('\n');

const reckonerEquipment = {
  stats: [
    { name: 'Quality', value: '+20%' },
    { name: 'Evasion Rating', value: '1433' },
    { name: 'Energy Shield', value: '435' },
    { name: 'Item Level', value: '82' }
  ],
  requirements: [
    { name: 'Level', value: '62' },
    { name: 'Dex', value: '62' },
    { name: 'Int', value: '62' }
  ],
  explicitDescriptions: [
    { description: 'Gain 8% of maximum Life as Extra maximum Energy Shield', modifiers: ['fractured'] },
    { description: '+194 to Evasion Rating', modifiers: [] },
    { description: '+58 to maximum Energy Shield', modifiers: [] },
    { description: '139% increased Evasion and Energy Shield', modifiers: [] },
    { description: '+28% to Lightning Resistance', modifiers: ['desecrated'] },
    { description: 'Hits against you have 50% reduced Critical Damage Bonus', modifiers: ['crafted'] }
  ],
  implicitDescriptions: [],
  runes: [{ slug: 'perfect-iron-rune' }, { slug: 'perfect-iron-rune' }]
};

const reckonerBase = { itemClass: 'Body Armour', implicitText: ['Gain 1 Tailwind when you enter Stealth'] };

test('Builds item previews use the shared GGG Price Check item renderer, not raw PoB markup', () => {
  const summary = summarizePobItem(raw);
  const listing = pobItemPreviewListing({ summary, raw });
  assert.equal(listing.rarity, 'rare');
  assert.equal(listing.name, 'Reckoner Jacket');
  assert.equal(listing.displayMods.length, 6);
  assert.match(listing.displayMods[0].text, /Lightning Resistance/);
  assert.equal(listing.preview.description, undefined, 'guide commentary is not item information');
  assert.match(plainPobItemText('<u>{<b>{DOES NOT}}'), /^DOES NOT$/);

  const html = gggListingDetailHtml(listing);
  assert.match(html, /^<div class="price-detail-ggg rarity-frame-rare">/);
  assert.match(html, /<div class="ggg-title">Reckoner Jacket<\/div>/);
  assert.doesNotMatch(html, /ggg-description|This base is new|I highly recommend/);
  assert.match(html, /<div class="ggg-mods">/);
  assert.equal((html.match(/<div class="ggg-mod"/g) || []).length, 6);
  const modsHtml = html.slice(html.indexOf('<div class="ggg-mods">'));
  assert.doesNotMatch(modsHtml, /This base is new|I highly recommend|Tailwind/);
  assert.doesNotMatch(html, /&lt;b&gt;|&lt;rgb|Tailwind\}|&lt;u&gt;/);
});

test('Builds GGG preview conversion keeps item properties and annotated affix types without leaking annotations', () => {
  const itemRaw = [
    'Rarity: RARE',
    'Blood Loop',
    'Topaz Ring',
    'Item Level: 71',
    'LevelReq: 48',
    'Quality: +20% (augmented)',
    'Armour: 123 (augmented)',
    'Sockets: R-B-G',
    'Implicits: 1',
    '+27% to Lightning Resistance',
    '+50 to maximum Life {crafted}',
    'Gain 5% of maximum Life as Extra maximum Energy Shield',
    'Use <b>{this} together with <rgb(1, 2, 3)>{Eclipse}.'
  ].join('\n');
  const listing = pobItemPreviewListing({ summary: summarizePobItem(itemRaw), raw: itemRaw });
  assert.equal(listing.ilvl, 71);
  assert.deepEqual(listing.preview.requirements, [{ name: 'Level', values: ['48'] }]);
  assert.match(listing.preview.properties.map((property) => property.name).join(','), /Quality,Armour,Sockets/);
  assert.equal(listing.displayMods[0].type, 'implicit');
  assert.equal(listing.displayMods[1].type, 'crafted');
  assert.equal(listing.displayMods[1].text, '+50 to maximum Life');
  assert.equal(listing.preview.description, undefined);
  const html = gggListingDetailHtml(listing);
  assert.doesNotMatch(html, /Use this together with|Eclipse/);
  assert.match(html, /Item Level: <strong>71<\/strong>/);
  assert.match(html, /Requires: <strong>Level: 48<\/strong>/);
  assert.match(html, /style="color:var\(--poe-mod-explicit\)">\+50 to maximum Life/);
});

test('Builds uses Mobalytics’ authoritative final defences, requirements and modifier descriptions', () => {
  const listing = pobItemPreviewListing(
    { summary: summarizePobItem(raw), raw },
    { baseDetail: reckonerBase, authoritative: reckonerEquipment }
  );
  assert.deepEqual(listing.preview.properties, [
    { name: 'Quality', values: ['+20%'] },
    { name: 'Evasion Rating', values: ['1433'] },
    { name: 'Energy Shield', values: ['435'] }
  ]);
  assert.deepEqual(listing.preview.requirements, [
    { name: 'Level', values: ['62'] },
    { name: 'Dex', values: ['62'] },
    { name: 'Int', values: ['62'] }
  ]);
  assert.equal(listing.ilvl, 82);
  assert.deepEqual(listing.displayMods.map((mod) => [mod.type, mod.text]), [
    ['implicit', 'Gain 1 Tailwind when you enter Stealth'],
    ['fractured', 'Gain 8% of maximum Life as Extra maximum Energy Shield'],
    ['explicit', '+194 to Evasion Rating'],
    ['explicit', '+58 to maximum Energy Shield'],
    ['explicit', '139% increased Evasion and Energy Shield'],
    ['desecrated', '+28% to Lightning Resistance'],
    ['crafted', 'Hits against you have 50% reduced Critical Damage Bonus']
  ]);
  const html = gggListingDetailHtml(listing);
  assert.match(html, /Quality:<\/span><strong class="ggg-val">\+20%<\/strong>/);
  assert.match(html, /Evasion Rating:<\/span><strong class="ggg-val">1433<\/strong>/);
  assert.match(html, /Energy Shield:<\/span><strong class="ggg-val">435<\/strong>/);
  assert.match(html, /Item Level: <strong>82<\/strong>/);
  assert.match(html, /Requires: <strong>Level: 62, 62 Dex, 62 Int<\/strong>/);
  assert.match(html, /Gain 1 Tailwind when you enter Stealth/);
  assert.match(html, /color:var\(--poe-mod-fractured\)/);
  assert.match(html, /color:var\(--poe-mod-desecrated\)/);
  assert.doesNotMatch(html, />998<|>307</, 'must not show the previously fabricated derived defences');
  assert.doesNotMatch(html, /ggg-description|This base is new|ALERT ALERT/);
});

test('Builds uses authoritative Mobalytics weapon damage, crit, attack speed, item level and DPS', () => {
  const summary = summarizePobItem(raw.replace(/Reckoner Jacket/g, 'Plate Piercer'));
  const equipment = {
    stats: [
      { name: 'Quality', value: '+20%' },
      { name: 'Minimum Physical Damage', value: '119' },
      { name: 'Maximum Physical Damage', value: '213' },
      { name: 'Minimum Cold Damage', value: '49' },
      { name: 'Maximum Cold Damage', value: '77' },
      { name: 'Critical Hit Chance', value: '23.25%' },
      { name: 'Attacks per Second', value: '2.23' },
      { name: 'Item Level', value: '77' }
    ],
    requirements: [
      { name: 'Level', value: '75' }, { name: 'Dex', value: '94' }, { name: 'Int', value: '74' }
    ],
    explicitDescriptions: [
      { description: 'Adds 49 to 77 Cold Damage', modifiers: ['fractured'] },
      { description: '125% increased Physical Damage', modifiers: [] },
      { description: '24% increased Attack Speed', modifiers: [] },
      { description: 'Causes 33% increased Stun Buildup', modifiers: [] },
      { description: '55% increased Critical Hit Chance', modifiers: ['desecrated'] },
      { description: 'Adds 20 to 29 Physical Damage', modifiers: ['crafted'] }
    ],
    implicitDescriptions: []
  };
  const listing = pobItemPreviewListing(
    { summary, raw: raw.replace(/Reckoner Jacket/g, 'Plate Piercer') },
    {
      baseDetail: { itemClass: 'Dagger', implicitText: ['Ambushing Hits with this weapon Break (1500-2000) Armour'] },
      authoritative: equipment
    }
  );
  assert.deepEqual(listing.preview.tags, ['Dagger']);
  assert.deepEqual(listing.preview.properties, [
    { name: 'Quality', values: ['+20%'] },
    { name: 'Physical Damage', values: ['119-213'] },
    { name: 'Cold Damage', values: ['49-77'] },
    { name: 'Critical Hit Chance', values: ['23.25%'] },
    { name: 'Attacks per Second', values: ['2.23'] }
  ]);
  assert.equal(listing.ilvl, 77);
  assert.deepEqual(listing.stats, { pdps: 370.2, edps: 140.5, dps: 510.7 });
  const html = gggListingDetailHtml(listing);
  assert.match(html, /<div class="ggg-tags"><span class="ggg-tag">Dagger<\/span><\/div>/);
  assert.match(html, /Physical Damage:<\/span><strong class="ggg-val">119-213<\/strong>/);
  assert.match(html, /Cold Damage:<\/span><strong class="ggg-val-cold">49-77<\/strong>/);
  assert.match(html, /Critical Hit Chance:<\/span><strong class="ggg-val">23.25%<\/strong>/);
  assert.match(html, /Attacks per Second:<\/span><strong class="ggg-val">2.23<\/strong>/);
  assert.match(html, /Item Level: <strong>77<\/strong>/);
  assert.match(html, /Requires: <strong>Level: 75, 94 Dex, 74 Int<\/strong>/);
  assert.match(html, /DPS:<\/span><strong>510.7<\/strong>/);
});

test('Mobalytics equipment normalization preserves stats and descriptions and attaches items to Builds slots', () => {
  const require = createRequire(import.meta.url);
  const { normalizeMobalyticsEquipment } = require('../src/main/mobalytics-native.js');
  const { pobItemDetails } = require('../src/main/pob.js');
  const slots = normalizeMobalyticsEquipment({
    body: {
      commonItem: {
        name: 'Reckoner Jacket', slug: 'reckoner-jacket', itemClassSlug: 'body-armour',
        stats: reckonerEquipment.stats, requirements: reckonerEquipment.requirements,
        explicitDescriptions: reckonerEquipment.explicitDescriptions,
        implicitDescriptions: null, poe2TradeRequest: { query: 'not stored' }
      },
      runes: [{ slug: 'perfect-iron-rune', iconUrl: 'https://example.invalid/rune.avif' }]
    },
    mainHand: { set1: { commonItem: { name: 'Plate Piercer', stats: [] } } },
    leftRing: { commonItem: { name: 'Unset Ring' } },
    rightRing: { commonItem: { name: 'Amethyst Ring' } }
  });
  assert.deepEqual(slots['Body Armour'].stats, reckonerEquipment.stats);
  assert.equal(slots['Body Armour'].runes[0].slug, 'perfect-iron-rune');
  assert.equal('poe2TradeRequest' in slots['Body Armour'], false);
  assert.equal(slots['Weapon 1'].name, 'Plate Piercer');
  assert.equal(slots['Ring 1'].name, 'Unset Ring');
  assert.equal(slots['Ring 2'].name, 'Amethyst Ring');
  const base = pobItemDetails([{ baseType: 'Reckoner Jacket' }], 'poe2')[0];
  assert.equal(base.itemClass, 'Body Armour');
  assert.deepEqual(base.implicitText, ['Gain 1 Tailwind when you enter Stealth']);
  assert.equal(pobItemDetails([{ baseType: 'Wanderlust' }], 'poe1')[0], null);
});

test('Builds loads the shared GGG styles/helper and passes authoritative equipment metadata to its tooltip', () => {
  const html = fs.readFileSync(new URL('../src/renderer/builds.html', import.meta.url), 'utf8');
  const script = fs.readFileSync(new URL('../src/renderer/js/builds.js', import.meta.url), 'utf8');
  const preview = fs.readFileSync(new URL('../src/renderer/js/build-item-preview.js', import.meta.url), 'utf8');
  const preload = fs.readFileSync(new URL('../src/preload/preload.js', import.meta.url), 'utf8');
  const ipc = fs.readFileSync(new URL('../src/main/ipc.js', import.meta.url), 'utf8');
  assert.match(html, /styles\/search-ggg\.css/);
  assert.match(script, /import '\.\/search-card\.js'/);
  assert.match(script, /import \{ gggListingDetailHtml \} from '\.\/views\/price\.js'/);
  assert.match(script, /function artTooltipHtml\(entry, baseDetail = null, authoritative = null\) \{\s*return gggListingDetailHtml\(pobItemPreviewListing\(entry, \{ baseDetail, authoritative \}\)\);/);
  assert.match(script, /mobalyticsItemForSlot\(build\.data, entry\.slotName\)/);
  assert.match(script, /hydrateMobalyticsEquipment\(build\)/);
  assert.match(script, /mergeImportedItemMetadata\(data, decoded\)/);
  assert.match(script, /pb-item-tip pb-ggg-tip rarity-/);
  assert.doesNotMatch(script, /<div class="pb-tip-mod/);
  assert.doesNotMatch(preview, /addBaseProperties|derived properties/);
  assert.match(preload, /pobMobalyticsEquipment: \(payload\) => ipcRenderer\.invoke\('nyxih:pob:mobalytics-equipment'/);
  assert.match(ipc, /nyxih:pob:mobalytics-equipment/);
});
