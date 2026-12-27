import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { POE1_LEVELING_TIPS, POE1_ACT_TIPS, POE2_LEVELING_TIPS, POE2_ACT_TIPS } from '../src/renderer/js/guide-tips.js';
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

test('PoE2 Acts 4-6 carry verified 1.0 guidance', () => {
  const byName = new Map(poe2.acts.flatMap((act) => act.zones.map((zone) => [`${act.id}|${zone.name}`, zone])));
  const guideText = (zone) =>
    zone.guide
      .map((step) => [step.title, step.direction, step.rewardText, step.bossTip].filter(Boolean).join(' '))
      .join(' ');

  const volcanic = byName.get('act4|Volcanic Warrens');
  assert.match(guideText(volcanic), /Matiki/);
  assert.match(guideText(volcanic), /Eye of Hinekora/);
  const shrike = byName.get('act4|Shrike Island');
  assert.doesNotMatch(guideText(shrike), /Release Matiki|Speak to Matiki/);
  const eye = byName.get('act4|Eye of Hinekora');
  assert.match(guideText(eye), /Navali's Rest/);
  assert.doesNotMatch(guideText(eye), /Silent Halls/);
  assert.match(guideText(byName.get("act4|Journey's End")), /Mist-shrouded Tome \(2 Weapon Set points\)/);
  assert.match(guideText(byName.get('act4|Isle of Kin')), /Blank Greater Rune/);
  assert.match(guideText(byName.get('act4|Isle of Kin')), /Uncut support gem \(level 4\) · Uncut skill gem \(level 12\)/);

  const act5 = poe2.acts.find((act) => act.id === 'act5');
  const harbour = byName.get('act5|Oriath Harbour');
  assert.ok(harbour.guide.some((step) => /−40% all res/.test(step.title)));
  assert.ok(
    act5.zones.every((zone) => !/late Act 5|−50%/.test(guideText(zone))),
    'Act 5 is −40% throughout and has no late −50% step'
  );
  assert.match(guideText(byName.get('act5|The Grand Arena')), /Thrax/);
  assert.match(guideText(byName.get('act5|The Grand Arena')), /Book of Specialisation \(2 Weapon Set points\)/);
  assert.match(guideText(byName.get('act5|Den of Pleasure')), /Armando/);
  assert.match(guideText(byName.get('act5|Blighted Crypt')), /Gemcrust Skull/);
  assert.match(guideText(byName.get('act5|Slums of Theopolis')), /No waypoint/);
  const square = byName.get('act5|Square of the Saviour');
  assert.match(guideText(square), /Lumerius/);
  assert.match(square.guide.find((step) => /Lumerius/.test(step.title)).bossTip, /1\.0\.0b/);

  const domain = byName.get('act6|Domain of the Beast');
  assert.ok(!domain.guide.some((step) => /Defeat The Beast/.test(step.title)));
  assert.match(guideText(domain), /Transition/);
  assert.match(guideText(domain), /Loose Membrane/);
  const nexus = byName.get('act6|Nexus of Nightmare');
  const beast = nexus.guide.find((step) => /Defeat The Beast/.test(step.title));
  assert.ok(beast, 'The Beast is in Nexus of Nightmare');
  assert.ok(!beast.rewardText, 'The Beast unlocks the book rather than granting it directly');
  assert.match(beast.bossTip, /Three forms/);
  assert.match(guideText(nexus), /1\.0\.0b/);
  assert.match(guideText(nexus), /Book of Specialisation from Doryani/);
  const ziggurat = byName.get('act6|The Ziggurat Refuge');
  assert.ok(ziggurat, 'The Ziggurat Refuge epilogue zone exists');
  assert.match(guideText(ziggurat), /Doryani/);
  assert.match(guideText(ziggurat), /first Waystone/i);
  assert.match(guideText(ziggurat), /Book of Specialisation \(2 Weapon Set points\)/);
  const oriana = byName.get("act6|Oriana's Dream");
  assert.ok(oriana.guide.some((step) => /use her book/i.test(step.title)));
  assert.match(oriana.guide[0].rewardText, /Book of Specialisation \(2 Weapon Set points\)/);
});

test('PoE2 leveling tips carry the corrected Act 4-6 facts', () => {
  const allTips = POE2_LEVELING_TIPS.groups.flatMap((group) => group.items).join('\n');
  const allActTips = Object.values(POE2_ACT_TIPS).flat().join('\n');
  assert.match(allTips, /Act 5 −40% throughout/);
  assert.doesNotMatch(allTips, /late Act 5|may read −50%/);
  assert.match(allTips, /Matiki in Volcanic Warrens/);
  assert.match(allTips, /Den of Pleasure/);
  assert.match(allTips, /Gemcrust Skull/);
  assert.doesNotMatch(allActTips, /max Life brew|Vagrant's Brew/);
  assert.match(allActTips, /choose a Ruby\/Sapphire\/Topaz Charm from Finn/);
  assert.match(allTips, /Ziggurat Refuge/);
  assert.match(allTips, /Slums has no waypoint/);
  assert.match(allTips, /Runeforging|Verisium Anvil/);
  assert.match(allTips, /Trial of the Ancestors \(Act 4\) is an optional 2-point side quest/);

  const act4 = POE2_ACT_TIPS[4].join(' ');
  assert.match(act4, /−30% resistance/);
  assert.match(act4, /Matiki in Volcanic Warrens/);
  assert.match(act4, /Navali's Rest/);
  assert.match(act4, /Singing Caverns, Shrike Island and Solitary Confinement/);

  const act5 = POE2_ACT_TIPS[5].join(' ');
  assert.match(act5, /−40% resistance throughout Act 5/);
  assert.doesNotMatch(act5, /late Act 5|may read −50%/);
  assert.match(act5, /Slums has no waypoint/);
  assert.match(act5, /The Grand Arena/);
  assert.match(act5, /Den of Pleasure/);
  assert.match(act5, /Gemcrust Skull/);

  const act6 = POE2_ACT_TIPS[6].join(' ');
  assert.match(act6, /−50% resistance/);
  assert.match(act6, /Nexus of Nightmare/);
  assert.match(act6, /Ziggurat Refuge/);
  assert.match(act6, /first Waystone/i);
});

test('PoE2 leveling tips carry the 2026-12-16 reward, weapon-set and trial corrections', () => {
  const allTips = POE2_LEVELING_TIPS.groups.flatMap((group) => group.items).join('\n');
  assert.match(allTips, /Weapon Set points: the campaign gives 24 \(12 rewards × 2/);
  assert.match(allTips, /Kabala \(Keth\) \+2 Weapon Set points/);
  assert.match(allTips, /Fallen Dekhara \/ Tradition's Toll \(Deshar\) \+2 Weapon Set points/);
  assert.match(allTips, /convert regular passive points/);
  assert.match(allTips, /keystones\/jewel sockets cannot be weapon-set specific/);
  assert.match(allTips, /Manifold Master adds Weapon Set III/);
  assert.match(allTips, /If a Weapon Set looks wrong after an update, restart the client and reallocate that set/);
  assert.match(allTips, /Embrace the Night \(Nightguard\) does not reduce Honour loss/);
  assert.match(allTips, /Scorching Blast burn/);
  assert.match(allTips, /Uncut Support Gem tiers L2–L5 start at area levels 16\/33\/45\/55/);
  assert.match(allTips, /Uncut Skill and Spirit Gems L15\+ start at area level 62/);
  assert.doesNotMatch(allTips, /cap lightning first and then fire/);
  // Permanent campaign choice stats and corrected Act 1-3 rewards.
  assert.match(allTips, /Candlemass \+20 max Life/);
  assert.match(allTips, /The Lost Lute \(Ogham Farmlands\) \+2 Weapon Set points/);
  assert.doesNotMatch(allTips, /Vagrant's Brew/);
  assert.match(allTips, /choose a Ruby\/Sapphire\/Topaz Charm from Finn in Clearfell Encampment/);
  assert.match(allTips, /Sacrificial Heart \+2 Weapon Set points \(drops in Utzaal\/Aggorat; sacrifice at the Aggorat altar\)/);
  assert.match(allTips, /Ancient Vows = \+1 Charm Slot plus \+30% Charm Charges gained or \+30% Charm Effect Duration/);
  assert.match(allTips, /Venom Crypts \(Servi, Ziggurat Encampment\) = \+25% Stun Threshold, \+30% Elemental Ailment Threshold or \+25% Mana Regeneration Rate/);
  assert.match(allTips, /Kaom's Lesson = \+30% Armour, Evasion and Energy Shield/);
  assert.match(allTips, /Rakiata's Lesson = 15% of Armour also applies to Elemental Damage, Deflection equal to 12% of Evasion, 12% faster ES recharge/);
  assert.match(allTips, /Goddess of Justice = \+30% flask Life or Mana recovery/);
  assert.doesNotMatch(allTips, /30% Mana Regeneration Rate/);
  assert.ok(
    POE2_LEVELING_TIPS.groups.some((group) => group.label === 'Passive & weapon set points'),
    'weapon-set group is present'
  );

  const act1 = POE2_ACT_TIPS[1].join(' ');
  assert.match(act1, /Candlemass \(\+20 max Life\)/);
  assert.match(act1, /Crowbell \(\+2 Weapon Set points\)/);
  assert.match(act1, /choose a Ruby\/Sapphire\/Topaz Charm from Finn/);
  assert.doesNotMatch(act1, /max Life brew|Vagrant's Brew/);
  const act2 = POE2_ACT_TIPS[2].join(' ');
  assert.match(act2, /Kabala \(Keth\) and Fallen Dekhara \(Deshar\) each give \+2 Weapon Set points/);
  assert.match(act2, /Embrace the Night \(Nightguard\) does not prevent Honour loss/);
  const act3 = POE2_ACT_TIPS[3].join(' ');
  assert.match(act3, /Sacrificial Dagger at the Aggorat altar/);
  assert.match(act3, /30% Elemental Ailment Threshold or 25% Mana Regeneration Rate/);
  assert.match(POE2_ACT_TIPS[3].join(' '), /Ignagduk \+30 Spirit \+ L10 Uncut Spirit Gem \+ a charm choice/);
  const act5 = POE2_ACT_TIPS[5].join(' ');
  assert.match(act5, /Scorching Blast burn/);
  assert.match(act5, /triple-pulse slam; Cannon Fire and Beam Barrage don't lock onto your position/);
  assert.match(act5, /turn Veronica in at The Hideaway/);
});

test('PoE2 leveling tips stay general and do not carry patch-note/endgame change bullets', () => {
  const allTips = POE2_LEVELING_TIPS.groups.flatMap((group) => group.items).join('\n');
  const allActTips = Object.values(POE2_ACT_TIPS).flat().join('\n');
  assert.match(POE2_LEVELING_TIPS.subtitle, /^1\.0 campaign reminders/);
  assert.equal(POE2_LEVELING_TIPS.groups.length, 6, 'tips keep the 6 general groups');
  assert.ok(
    POE2_LEVELING_TIPS.groups.every((group) => !/1\.0\.0/.test(group.label)),
    'no patch-version group labels in the tips card'
  );
  // Patch-note/change-log material belongs in the area guide and release notes,
  // never in the evergreen leveling-tips card.
  for (const text of [allTips, allActTips]) {
    assert.doesNotMatch(text, /1\.0\.0[a-z]|hotfix/i);
    assert.doesNotMatch(text, /GGG said|Endgame, maps|Blood Marked|Sanguar|Atsak|Igniferis|Perfect Draw \(Makoto\)|Thunderstep|Pathfinder's starting point/);
    assert.doesNotMatch(text, /10 new endgame maps|new hideouts|Estate, Farmlands and Prison/);
  }
  assert.match(allTips, /Runeforging at the Verisium Anvil/);
  assert.match(allTips, /Not every unique has a Runeforging outcome yet — check the anvil before planning around a specific item/);
  assert.match(POE2_ACT_TIPS[4].join(' '), /upgrade your weapon around level 45 and again in Act 5 \(48–55\)/);
  assert.match(allTips, /Weapon bases step up at roughly levels 5, 11, 16, 22, 27, 33, 38–40, 45 and 48–55/);
});

test('PoE1 tips cover general weapons, recipes and act rewards for parity', () => {
  const allTips = POE1_LEVELING_TIPS.groups.flatMap((group) => group.items).join('\n');
  assert.match(POE1_LEVELING_TIPS.subtitle, /^3\.30-era reminders/);
  for (const label of [
    'Bandits & passive points',
    'Trials & Labyrinth',
    'Resistances & XP pacing',
    'Vendor recipes & gems',
    'Weapons, flasks & links',
    'Crafting, vendors & loot',
    'Act rewards to grab'
  ]) {
    assert.ok(
      POE1_LEVELING_TIPS.groups.some((group) => group.label === label),
      `${label} group is present`
    );
  }
  assert.match(allTips, /Safe XP rule: full XP while the area is within floor\(3 \+ character level \/ 16\) levels of you/);
  assert.match(allTips, /The Blood Aqueduct \(Act 9, area level 61\)/);
  assert.match(allTips, /4 sockets at ilvl 25, 5 at ilvl 35, 6 at ilvl 50/);
  assert.match(allTips, /Kitava applies −30% to all resistances \(including chaos\)/);
  assert.match(allTips, /Izaro: kill Essence golems before they bond with him/);
  assert.match(allTips, /Darkshrines are always beneficial/);
  assert.match(allTips, /Since 3\.27 the town caster\/jewellery vendor identifies everything in your inventory for free/);
  assert.match(allTips, /Since 3\.27 act vendors respec passive points for gold/);
  assert.match(allTips, /Since 3\.29 any gem fits any socket regardless of colour/);
  assert.match(allTips, /Covens league: clear covenite packs around cauldrons/);
  assert.match(POE1_ACT_TIPS[6].join(' '), /Talk to Faustus in Lioneye's Watch to unlock Merchant's Tabs/);
  assert.match(allTips, /From Act 6 on, Magic and Rare drops can roll Item Tiers 2–5/);
  assert.match(allTips, /6-linked item sells for 20 Orbs of Fusing/);
  assert.match(allTips, /linked red\+green\+blue sockets for 1 Chromatic Orb/);
  assert.match(allTips, /Crafting bench: set all sockets on an item to white for 1 Orb of Scouring/);
  assert.doesNotMatch(allTips, /3\.30 vendor|3\.30 item tiers|3\.30 campaign extras|3\.30:/);
});

test('leveling tips render in campaign and stay hidden in maps', () => {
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
  assert.match(poe1Html, /Weapons, flasks &amp; links/);
  assert.match(poe1Html, /Crafting, vendors &amp; loot/);
  assert.match(poe1Html, /Act rewards to grab/);
  assert.match(poe1Html, /3\.30-era reminders/);
  assert.equal(POE1_LEVELING_TIPS.groups.some((group) => group.items.some((item) => /24/.test(item))), true);

  const poe2Html = render({
    tracker: { ...base, zone: { name: 'The Cisterns', known: true, actName: 'Act 5', isTown: false } },
    state: { settings: { gameProfile: 'poe2' } }
  });
  assert.match(poe2Html, /guide-tips-card/);
  assert.match(poe2Html, /Resistance penalties by act/);
  assert.match(poe2Html, /Trial of the Sekhemas/);
  assert.match(poe2Html, /Forgemaster/);
  assert.match(poe2Html, /Act 5 −40% throughout/);
  assert.match(poe2Html, /Crafting, vendors &amp; loot/);
  assert.match(poe2Html, /1\.0 campaign reminders/);
  assert.doesNotMatch(poe2Html, /1\.0\.0c|Endgame, maps|Blood Marked|Sanguar/);
  assert.doesNotMatch(poe2Html, /late Act 5|may read −50%/);
  assert.equal(POE2_LEVELING_TIPS.groups.some((group) => group.items.some((item) => /Balbala/.test(item))), true);

  const mapHtml = render({
    tracker: { ...base, zone: { name: 'Cemetery Map', known: true, actName: 'Atlas' } },
    state: { settings: { gameProfile: 'poe1' } }
  });
  assert.doesNotMatch(mapHtml, /guide-tips-card/);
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

  const act5Unknown = render({
    tracker: {
      ...tracker,
      zone: { name: 'Theopolis Side Area', known: false, actName: 'Act 5', actId: 'act5' },
      acts: [{ id: 'act5', name: 'Act 5', current: true }]
    },
    state: { settings: { gameProfile: 'poe2' } }
  });
  assert.match(act5Unknown, /Act 5 quick guide/);
  assert.match(act5Unknown, /−40% resistance throughout Act 5/);
  assert.doesNotMatch(act5Unknown, /late Act 5/);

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
  assert.match(mapHtml, /You are mapping/);
  assert.doesNotMatch(mapHtml, /guide-tips-card/);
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

test('unidentified unique chooser shows artwork cards and clicking one starts its search', () => {
  const cards = [
    {
      name: 'Controlled Metamorphosis',
      base: 'Diamond',
      icon: 'nyxih-icon://base/controlled-metamorphosis.png'
    },
    {
      name: "Pale Sovereign's Demand",
      base: 'Diamond',
      icon: 'nyxih-icon://base/pale-sovereigns-demand.png'
    }
  ];
  const html = renderPrice({
    state: { settings: { hotkeys: { priceCheck: 'Alt+Q' } } },
    compact: false,
    openListings: new Set(),
    tradeStatus: 'idle',
    trade: {
      ok: true,
      needsUnique: true,
      uniqueCandidates: cards.map((card) => card.name),
      uniqueCandidateCards: cards,
      item: {
        rarity: 'unique',
        name: 'Diamond',
        baseType: 'Diamond',
        unidentified: true,
        game: 'poe2'
      },
      filters: [],
      listings: [],
      total: null
    }
  });
  for (const card of cards) {
    const safeName = card.name.replace(/'/g, '&#39;');
    assert.ok(html.includes(`src="${card.icon}"`), `${card.name} artwork should be rendered`);
    assert.ok(html.includes(`>${safeName}</span>`), `${card.name} label should be rendered`);
    assert.ok(html.includes(`data-action="pick-unique" data-name="${safeName}"`));
  }
  assert.match(html, /class="unique-choice-img"[^>]*alt=""/);
  assert.match(html, /class="unique-choice-base">Diamond<\/span>/);
  const source = fs.readFileSync(new URL('../src/renderer/js/price-window.js', import.meta.url), 'utf8');
  assert.match(
    source,
    /function pickUnique\(name\)[\s\S]{0,260}ctx\.uniqueName = value;[\s\S]{0,160}void runCheck\(\{ exactSelection: true \}\);/,
    'choosing a card must price that exact unidentified unique immediately'
  );
});
