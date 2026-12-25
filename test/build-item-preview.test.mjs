import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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

test('Builds item previews use the shared GGG Price Check item renderer, not raw PoB markup', () => {
  const summary = summarizePobItem(raw);
  const listing = pobItemPreviewListing({ summary, raw });
  assert.equal(listing.rarity, 'rare');
  assert.equal(listing.name, 'Reckoner Jacket');
  assert.equal(listing.displayMods.length, 6);
  assert.match(listing.displayMods[0].text, /Lightning Resistance/);
  assert.match(listing.preview.description, /^This base is new and awesome, Tailwind/);
  assert.doesNotMatch(listing.preview.description, /<b>|<rgb|\{|\}/i);
  assert.match(plainPobItemText('<u>{<b>{DOES NOT}}'), /^DOES NOT$/);

  const html = gggListingDetailHtml(listing);
  assert.match(html, /^<div class="price-detail-ggg rarity-frame-rare">/);
  assert.match(html, /<div class="ggg-title">Reckoner Jacket<\/div>/);
  assert.match(html, /<div class="ggg-description">This base is new and awesome, Tailwind/);
  assert.match(html, /<div class="ggg-mods">/);
  assert.equal((html.match(/<div class="ggg-mod"/g) || []).length, 6);
  const modsHtml = html.slice(html.indexOf('<div class="ggg-mods">'), html.indexOf('<div class="ggg-description">'));
  assert.doesNotMatch(modsHtml, /This base is new|I highly recommend/);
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
  assert.match(listing.preview.description, /Use this together with Eclipse\./);
  const html = gggListingDetailHtml(listing);
  assert.match(html, /Item Level: <strong>71<\/strong>/);
  assert.match(html, /Requires: <strong>Level: 48<\/strong>/);
  assert.match(html, /style="color:var\(--poe-mod-explicit\)">\+50 to maximum Life/);
});

test('Builds loads the shared GGG styles/helper and its tooltip uses the shared renderer', () => {
  const html = fs.readFileSync(new URL('../src/renderer/builds.html', import.meta.url), 'utf8');
  const script = fs.readFileSync(new URL('../src/renderer/js/builds.js', import.meta.url), 'utf8');
  assert.match(html, /styles\/search-ggg\.css/);
  assert.match(script, /import '\.\/search-card\.js'/);
  assert.match(script, /import \{ gggListingDetailHtml \} from '\.\/views\/price\.js'/);
  assert.match(script, /function artTooltipHtml\(entry\) \{\s*return gggListingDetailHtml\(pobItemPreviewListing\(entry\)\);/);
  assert.match(script, /pb-item-tip pb-ggg-tip rarity-/);
  assert.doesNotMatch(script, /<div class="pb-tip-mod/);
});
