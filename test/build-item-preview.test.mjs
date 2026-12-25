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

test('Builds fills Mobalytics-style omitted properties from shipped base-item metadata', () => {
  const details = JSON.parse(fs.readFileSync(new URL('../data/poe2/base-details.json', import.meta.url), 'utf8'));
  const baseDetail = (name) => {
    const detail = details[name.toLowerCase()];
    return detail ? { itemClass: detail.c, properties: detail.p, requirements: detail.r } : null;
  };
  const weaponRaw = [
    'Rarity: RARE',
    'Plate Piercer',
    'Plate Piercer',
    'Implicits: 0',
    'Causes 31% increased Stun Buildup',
    'Adds 40 to 62 Cold Damage',
    '110% increased Physical Damage',
    '23% increased Attack Speed',
    'Adds 13 to 23 Physical Damage',
    '47% increased Critical Hit Chance',
    '<b>{ALERT ALERT ALERT}. This guide text is not an item modifier.'
  ].join('\n');
  const weapon = pobItemPreviewListing(
    { summary: summarizePobItem(weaponRaw), raw: weaponRaw },
    baseDetail('Plate Piercer')
  );
  assert.deepEqual(weapon.preview.tags, ['Dagger']);
  assert.deepEqual(weapon.preview.properties, [
    { name: 'Physical Damage', values: ['78-153'] },
    { name: 'Cold Damage', values: ['40-62'] },
    { name: 'Critical Hit Chance', values: ['22.05%'] },
    { name: 'Attacks per Second', values: ['2.21'] }
  ]);
  assert.deepEqual(weapon.preview.requirements, [
    { name: 'Level', values: ['75'] },
    { name: 'Dex', values: ['94'] },
    { name: 'Int', values: ['74'] }
  ]);
  assert.deepEqual(weapon.stats, { pdps: 255.3, edps: 112.7, dps: 368 });
  const weaponHtml = gggListingDetailHtml(weapon);
  assert.match(weaponHtml, /<div class="ggg-tags"><span class="ggg-tag">Dagger<\/span><\/div>/);
  assert.match(weaponHtml, /Physical Damage:<\/span><strong class="ggg-val">78-153<\/strong>/);
  assert.match(weaponHtml, /Cold Damage:<\/span><strong class="ggg-val-cold">40-62<\/strong>/);
  assert.match(weaponHtml, /Attacks per Second:<\/span><strong class="ggg-val">2.21<\/strong>/);
  assert.match(weaponHtml, /Requires: <strong>Level: 75, 94 Dex, 74 Int<\/strong>/);
  assert.match(weaponHtml, /DPS:<\/span><strong>368<\/strong>/);
  assert.doesNotMatch(weaponHtml, /ggg-description|This guide text is not an item modifier|ALERT ALERT/);

  const armour = pobItemPreviewListing(
    { summary: summarizePobItem(raw), raw },
    baseDetail('Reckoner Jacket')
  );
  assert.deepEqual(armour.preview.properties, [
    { name: 'Evasion Rating', values: ['998'] },
    { name: 'Energy Shield', values: ['307'] }
  ]);
  assert.deepEqual(armour.preview.requirements.map((entry) => entry.name), ['Level', 'Dex', 'Int']);
});

test('main-process base detail lookup resolves base item metadata for both games', () => {
  const require = createRequire(import.meta.url);
  const { pobItemDetails } = require('../src/main/pob.js');
  const [weapon, armour] = pobItemDetails(
    [{ baseType: 'Plate Piercer' }, { baseType: 'Reckoner Jacket' }],
    'poe2'
  );
  assert.equal(weapon.itemClass, 'Dagger');
  assert.equal(weapon.properties.attack_time, 556);
  assert.equal(weapon.properties.physical_damage_min, 24);
  assert.equal(armour.itemClass, 'Body Armour');
  assert.deepEqual(armour.properties.evasion, { max: 234, min: 234 });
  assert.equal(armour.requirements.dexterity, 62);
  assert.equal(pobItemDetails([{ baseType: 'Two-Toned Boots' }], 'poe1')[0].itemClass, 'Boots');
});

test('Builds loads the shared GGG styles/helper and its tooltip uses the shared renderer', () => {
  const html = fs.readFileSync(new URL('../src/renderer/builds.html', import.meta.url), 'utf8');
  const script = fs.readFileSync(new URL('../src/renderer/js/builds.js', import.meta.url), 'utf8');
  const preload = fs.readFileSync(new URL('../src/preload/preload.js', import.meta.url), 'utf8');
  const ipc = fs.readFileSync(new URL('../src/main/ipc.js', import.meta.url), 'utf8');
  assert.match(html, /styles\/search-ggg\.css/);
  assert.match(script, /import '\.\/search-card\.js'/);
  assert.match(script, /import \{ gggListingDetailHtml \} from '\.\/views\/price\.js'/);
  assert.match(script, /function artTooltipHtml\(entry, baseDetail = null\) \{\s*return gggListingDetailHtml\(pobItemPreviewListing\(entry, baseDetail\)\);/);
  assert.match(script, /hydrateArtDetails\(build\)/);
  assert.match(script, /pb-item-tip pb-ggg-tip rarity-/);
  assert.doesNotMatch(script, /<div class="pb-tip-mod/);
  assert.match(preload, /pobItemDetails: \(payload\) => ipcRenderer\.invoke\('nyxih:pob:item-details'/);
  assert.match(ipc, /nyxih:pob:item-details/);
});
