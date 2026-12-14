import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { POE1_LEVELING_TIPS, POE2_LEVELING_TIPS } from '../src/renderer/js/guide-tips.js';
import { render } from '../src/renderer/js/views/feed.js';
import { render as renderPrice } from '../src/renderer/js/views/price.js';

const poe1 = JSON.parse(fs.readFileSync(new URL('../data/poe1-act-steps.json', import.meta.url), 'utf8'));
const poe2 = JSON.parse(fs.readFileSync(new URL('../data/poe2-campaign.json', import.meta.url), 'utf8'));
const allPoe1 = poe1.flatMap((zone) => zone.steps.map((step) => ({ zone: zone.zone, ...step })));

test('PoE1 guide carries the current bandit, trial and lab facts', () => {
  const bandit = allPoe1.find((step) => /Plan your bandit choice/i.test(step.title));
  assert.ok(bandit, 'bandit planning step exists');
  assert.match(bandit.rewardText, /Alira \+15% all res/);
  assert.match(bandit.rewardText, /Oak \+40 life/);
  assert.match(bandit.rewardText, /Kraityn 8% movement speed/);
  assert.match(bandit.rewardText, /kill all = \+1 skill point/);
  assert.ok(!allPoe1.some((step) => /2 passive points \(kill all\)/.test(step.rewardText || '')), 'stale 2-point bandit reward is gone');

  const sacred = allPoe1.find((step) => /Through Sacred Ground/i.test(step.title));
  assert.match(sacred.rewardText, /1 skill point/);
  assert.match(sacred.rewardText, /2 respec points/);

  const lab = allPoe1.find((step) => /Run the Labyrinth when ready/i.test(step.title));
  assert.ok(lab);
  assert.match(lab.rewardText, /2 ascendancy points per lab/);
  assert.match(lab.rewardText, /6 campaign points total/);
  assert.match(lab.bossTip, /Merciless ~65–70/);

  const ossuary = allPoe1.find((zone) => zone.zone === 'The Ossuary' && /Merciless/i.test(zone.title || ''));
  assert.ok(ossuary, 'Act 10 Ossuary trial step exists');
  assert.match(ossuary.title, /Merciless Lab before Kitava/i);
});

test('PoE2 Acts 5-6 carry verified 1.0 guidance', () => {
  const byName = new Map(poe2.acts.flatMap((act) => act.zones.map((zone) => [`${act.id}|${zone.name}`, zone])));
  const act5 = byName.get('act5|Oriath Harbour');
  assert.ok(act5.guide.some((step) => /−40% all res/.test(step.title)));
  assert.ok(act5.guide.some((step) => /Lumerius/.test(step.bossTip || '')));
  const beast = byName.get('act6|Domain of the Beast');
  assert.ok(beast.guide.some((step) => /Defeat The Beast/.test(step.title)));
  assert.match(beast.guide[0].bossTip, /Three forms/);
  const oriana = byName.get('act6|Oriana\'s Dream');
  assert.ok(oriana.guide.some((step) => /use her book/i.test(step.title)));
  assert.match(oriana.guide[0].rewardText, /\+2 passive points/);
});

test('leveling tips render in campaign and in maps', () => {
  const base = {
    ok: true,
    character: { name: 'Test', level: 20 },
    zone: { name: 'The Wetlands', known: true, actName: 'Act 2', isTown: false },
    guide: [],
    here: [],
    nextZone: null
  };
  const poe1Html = render({ tracker: base, state: { settings: { gameProfile: 'poe1' } } });
  assert.match(poe1Html, /guide-tips-card/);
  assert.match(poe1Html, /Leveling tips/);
  assert.match(poe1Html, /Bandits &amp; passive points/);
  assert.match(poe1Html, /12 campaign trials/);
  assert.match(poe1Html, /Movement speed boots/);
  assert.equal(POE1_LEVELING_TIPS.groups.some((group) => group.items.some((item) => /24/.test(item))), true);

  const poe2Html = render({
    tracker: { ...base, zone: { name: 'The Cisterns', known: true, actName: 'Act 5', isTown: false } },
    state: { settings: { gameProfile: 'poe2' } }
  });
  assert.match(poe2Html, /guide-tips-card/);
  assert.match(poe2Html, /Resistance penalties by act/);
  assert.match(poe2Html, /Trial of the Sekhemas/);
  assert.match(poe2Html, /Forgemaster/);
  assert.equal(POE2_LEVELING_TIPS.groups.some((group) => group.items.some((item) => /Balbala/.test(item))), true);

  const mapHtml = render({
    tracker: { ...base, zone: { name: 'Cemetery Map', known: true, actName: 'Atlas' } },
    state: { settings: { gameProfile: 'poe1' } }
  });
  assert.match(mapHtml, /guide-tips-card/);
  assert.match(mapHtml, /Mapping tips/);
});

test('unknown and high-level leveling zones still show act guidance and tips', () => {
  const tracker = {
    ok: true,
    character: { name: 'Friend', level: 72 },
    zone: { name: 'Arid Reservoir', known: false, actName: 'Act 2', actId: 'act2' },
    isMap: false,
    acts: [{ id: 'act2', name: 'Act 2', current: true }],
    guide: [],
    here: [],
    nextZone: null
  };
  const html = render({ tracker, state: { settings: { gameProfile: 'poe2' } } });
  assert.match(html, /Act 2 quick guide/);
  assert.match(html, /Garukhan gives \+10% lightning/);
  assert.match(html, /guide-tips-card/);
  assert.doesNotMatch(html, /No detailed guide is stored/);

  const poe1HighLevel = render({
    tracker: {
      ...tracker,
      character: { name: 'Friend', level: 90 },
      zone: { name: 'The Wetlands', known: true, actName: 'Act 2', actId: 'act2' },
      guide: [],
      here: []
    },
    state: { settings: { gameProfile: 'poe1' } }
  });
  assert.match(poe1HighLevel, /guide-tips-card/);
  assert.match(poe1HighLevel, /Bandits &amp; passive points/);

  // PoE2 map whose name collides with a campaign zone still renders as a map.
  const mapHtml = render({
    tracker: {
      ...tracker,
      zone: { name: 'Molten Vault', known: true, actName: 'Act 3', actId: 'act3' },
      isMap: true
    },
    state: { settings: { gameProfile: 'poe2' } }
  });
  assert.match(mapHtml, /Mapping tips/);
  assert.match(mapHtml, /guide-tips-card/);
  assert.doesNotMatch(mapHtml, /Act 3 quick guide/);
});

test('unidentified unique chooser renders one button per candidate', () => {
  const html = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    trade: {
      ok: true,
      needsUnique: true,
      uniqueCandidates: ['Glorious Vanity', 'Brutal Restraint', 'Militant Faith'],
      item: {
        rarity: 'unique',
        name: 'Timeless Jewel',
        baseType: 'Timeless Jewel',
        unidentified: true,
        game: 'poe1'
      },
      filters: [],
      listings: [],
      total: null
    }
  });
  assert.match(html, /choose unique/i);
  for (const name of ['Glorious Vanity', 'Brutal Restraint', 'Militant Faith']) {
    assert.match(html, new RegExp(`data-action="pick-unique" data-name="${name}"`));
  }
  assert.doesNotMatch(html, /No priced listings/);
});
