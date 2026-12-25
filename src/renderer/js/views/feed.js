import { esc } from '../lib.js';
import { POE1_LEVELING_TIPS, POE2_LEVELING_TIPS, actQuickTips } from '../guide-tips.js';

const TYPE_LABEL = {
  skill: 'skill point',
  trial: 'trial',
  lab: 'lab',
  respec: 'respec',
  quest: 'quest',
  pantheon: 'pantheon'
};

function empty(text) {
  return `<div class="empty"><span class="small">${esc(text)}</span></div>`;
}

function objectiveMeta(objective, showZone = false) {
  const bits = [];
  if (objective.type && objective.type !== 'quest') bits.push(TYPE_LABEL[objective.type] || objective.type);
  if (objective.lab) bits.push(`${objective.lab} lab`);
  if (isOptionalObjective(objective)) bits.push('optional');
  if (showZone) {
    bits.unshift([objective.actName, objective.zone].filter(Boolean).join(' · '));
  }
  return bits.filter(Boolean).join(' · ');
}

function withoutUncutSpiritGems(text) {
  return String(text || '').replace(/\buncut\s+spirit\s+gems?\b/gi, '');
}

// Mirror of the pinned Helper rule: Spirit and point rewards are permanent
// progress, even when the source data calls the quest optional.
function isPermanentProgress(text) {
  const value = String(text || '');
  return (
    /\b(?:passive\s+)?skill\s+points?\b/i.test(value) ||
    /\bweapon\s+set\s+points?\b/i.test(value) ||
    /\bascendan(?:cy|t)\b/i.test(value) ||
    /\brespec\s+points?\b/i.test(value) ||
    /\bbook of (?:skill|speciali[sz]ation)\b/i.test(value) ||
    /\bspirit\b/i.test(withoutUncutSpiritGems(value)) ||
    /\bmax(?:imum)?\s+(?:life|mana|energy shield|spirit)\b/i.test(value) ||
    /\b\d+(?:\.\d+)?%\s+(?:to\s+)?(?:all\s+)?(?:elemental\s+)?(?:cold|fire|lightning|chaos)?\s*resistances?\b/i.test(value) ||
    /\bcharm slot\b/i.test(value) ||
    /\bstun threshold\b/i.test(value) ||
    /\bailment threshold\b/i.test(value) ||
    /\bmana regeneration rate\b/i.test(value) ||
    /\btattoo choices?\b/i.test(value) ||
    /(?:Kaom|Rakiata)['’]s Lesson/i.test(value) ||
    /\bflask (?:life|mana) recovery\b/i.test(value)
  );
}

function isOptionalObjective(objective) {
  if (!objective.optional) return false;
  if (['skill', 'trial', 'lab', 'respec'].includes(objective.type)) return false;
  return !isPermanentProgress(objective.text);
}

function isOptionalStep(step) {
  return Boolean(step.optional) && !isPermanentProgress(step.rewardText);
}

function rewardClass(reward) {
  if (/\bspirit\b/i.test(withoutUncutSpiritGems(reward))) return 'is-spirit';
  if (
    /\b(?:passive\s+)?skill\s+points?\b/i.test(reward) ||
    /\bweapon\s+set\s+points?\b/i.test(reward) ||
    /\bascendan(?:cy|t)\b/i.test(reward) ||
    /\brespec\s+points?\b/i.test(reward) ||
    /\bbook of (?:skill|speciali[sz]ation)\b/i.test(reward) ||
    /\bpassive\b/i.test(reward)
  ) {
    return 'is-passive';
  }
  return '';
}

function objectiveLine(objective, { showZone = false } = {}) {
  const meta = objectiveMeta(objective, showZone);
  return `
    <li class="guide-objective">
      <span class="guide-dot" aria-hidden="true"></span>
      <div class="guide-objective-body">
        <span class="guide-objective-text">${esc(objective.text)}</span>
        ${meta ? `<span class="guide-objective-meta">${esc(meta)}</span>` : ''}
      </div>
    </li>`;
}

function guideStep(step) {
  if (step.divider) {
    return `<li class="guide-divider"><span></span><em>${esc(step.title || '')}</em><span></span></li>`;
  }
  const tags = [];
  if (isOptionalStep(step)) tags.push('<span class="guide-optional">optional</span>');
  if (step.direction) tags.push(`<span class="guide-direction">${esc(step.direction)}</span>`);
  for (const reward of String(step.rewardText || '').split('·').map((value) => value.trim()).filter(Boolean)) {
    const kind = rewardClass(reward);
    tags.push(`<span class="guide-reward ${kind}">${esc(reward)}</span>`);
  }
  return `
    <li class="guide-objective ${isOptionalStep(step) ? 'is-optional' : ''}">
      <span class="guide-dot" aria-hidden="true"></span>
      <div class="guide-objective-body">
        <span class="guide-objective-text">${esc(step.title || 'Continue through the area')}</span>
        ${tags.length ? `<span class="guide-tags">${tags.join('')}</span>` : ''}
        ${step.bossTip ? `<span class="guide-objective-meta">${esc(step.bossTip)}</span>` : ''}
      </div>
    </li>`;
}

function nextAreaBlock(nextZone) {
  if (!nextZone) return '';
  const first = Array.isArray(nextZone.guide) ? nextZone.guide[0] : null;
  const label = nextZone.actName ? `${nextZone.actName} · ${nextZone.name}` : nextZone.name;
  return `
    <div class="guide-next">
      <span class="guide-next-label">Next area</span>
      <div class="guide-next-area">${esc(label)}</div>
      ${first ? `<p class="guide-hint">${esc(first.title || '')}${first.direction ? ` — ${esc(first.direction)}` : ''}</p>` : ''}
    </div>`;
}

function areaCard(tracker, gameProfile) {
  const active = tracker.character;
  const zone = tracker.zone;
  const areaName = (zone && zone.name) || tracker.pendingZone || 'Waiting for an area…';
  const unknown = Boolean(zone && zone.known === false);
  const hideout = /Hideout$/i.test(areaName);
  const town = Boolean(zone && (zone.isTown || (zone.town && zone.name === zone.town)));
  const map = Boolean(tracker.isMap) || /(?:^|\s)Map$/i.test(areaName) || /Maven's Invitation/i.test(areaName);
  const inCampaign = !hideout && !town && !map && !unknown;
  const acts = Array.isArray(tracker.acts) ? tracker.acts : [];
  const currentAct = acts.find((act) => act.current);
  const actId = (zone && zone.actId) || (currentAct && currentAct.id) || '';
  const actNameFallback = (currentAct && currentAct.name) || '';
  const actName = hideout
    ? 'Hideout'
    : town
      ? zone.actName || 'Town'
      : map
        ? 'Atlas'
        : (zone && zone.actName) || actNameFallback || (unknown ? 'Area' : 'Campaign');
  const here = Array.isArray(tracker.here) ? tracker.here : [];
  const guide = inCampaign && Array.isArray(tracker.guide) ? tracker.guide : [];
  const nextZone = inCampaign ? tracker.nextZone : null;
  const actTips =
    !hideout && !town && !map && !guide.length && !here.length ? actQuickTips(gameProfile, actId) : [];
  const actLabel = actNameFallback || actName;

  let body;
  if (town) {
    body = `<p class="guide-hint">A safe town. Vendors, your stash and the waypoint are here — buy, sell or drop off loot, then head back out when you're ready.</p>`;
  } else if (guide.length) {
    body = `
      <div class="guide-section-label">In this area</div>
      <ul class="guide-list">${guide.map(guideStep).join('')}</ul>`;
  } else if (here.length) {
    body = `
      <div class="guide-section-label">In this area</div>
      <ul class="guide-list">${here.map((objective) => objectiveLine(objective)).join('')}</ul>`;
  } else if (hideout) {
    body = `<p class="guide-hint">Home sweet home. Stash, vendors and portals are all here.</p>`;
  } else if (map) {
    body = `<p class="guide-hint">${
      gameProfile === 'poe1'
        ? 'You are mapping. Campaign guidance is hidden here. Check mods before opening — Thorns, cannot regenerate and reduced aura effect can brick a run. Use Regex Builder → Maps to filter stash maps by Atlas Drops, pack size and rarity.'
        : 'You are mapping. Campaign guidance is hidden here.'
    }</p>`;
  } else if (actTips.length) {
    body = `
      <div class="guide-section-label">${esc(actLabel)} quick guide</div>
      <p class="guide-hint" style="margin:0 0 7px">No area-specific steps are stored for this zone yet — these are the act must-dos.</p>
      <ul class="guide-list">
        ${actTips
          .map(
            (text) => `<li class="guide-objective">
              <span class="guide-dot" aria-hidden="true"></span>
              <div class="guide-objective-body"><span class="guide-objective-text">${esc(text)}</span></div>
            </li>`
          )
          .join('')}
      </ul>`;
  } else {
    body = `<p class="guide-hint">Follow the exits and pick up the waypoint. No detailed guide is stored for this area yet.</p>`;
  }

  return `
    <section class="card guide-area-card">
      <div class="guide-top">
        <div class="guide-identity">
          <div class="guide-heading">
            <span class="eyebrow">${esc(actName)}</span>
            <h2 class="guide-area">${esc(areaName)}</h2>
          </div>
        </div>
        ${unknown ? `<span class="chip">${hideout ? 'hideout' : map ? 'atlas' : 'area'}</span>` : ''}
      </div>
      ${body}
      ${nextAreaBlock(nextZone)}
    </section>`;
}

function campaignChecklist(tracker, gameProfile) {
  // The area is a map: this is the point where "what should I have finished?" is
  // useful. It is a reminder, not a claim that Nyxih knows what the character is
  // missing.
  const knownCampaignZone = Boolean(tracker.zone && tracker.zone.known !== false);
  if (knownCampaignZone && !tracker.isMap) return '';
  if (!tracker.character) return '';
  const name = (tracker.zone && tracker.zone.name) || '';
  const hideout = /Hideout$/i.test(name);
  const mapZone = Boolean(tracker.isMap) || /(?:^|\s)Map$/i.test(name) || /Maven's Invitation/i.test(name);
  if (Number(tracker.character.level || 0) < 60 && !mapZone) return '';
  if (
    !(
      mapZone ||
      (hideout && tracker.endgameSeen)
    )
  ) {
    return '';
  }

  const game = gameProfile || 'poe1';
  const items =
    game === 'poe2'
      ? [
          'Weapon Set points collected (4 per act from 12 rewards = 24 total; regular passives come from level-ups)',
          'Ascendancy points from Sekhemas / Trial of Chaos (up to 8 later)',
          'Spirit from the three skulls (+30/+30/+40 = +100) and other rewards',
          'All three elemental resistances capped at 75% (−60% endgame penalty)',
          'Flasks and charms upgraded (up to 6 charm slots in 1.0)',
          'First Waystone unlocked; Atlas started',
          'Atlas points: 75 total, earned only from Fortress-icon maps and quest objectives — not plain maps',
          'Expedition permanent boons: 10-rune Verisium Remnants (level 78+) — Olroth +1 Weapon Set point · Vorana +5% all elemental resistances · Uhtred +10 Spirit · Medved +5% maximum Life and Mana',
          'Mote of the Martyr’s Power: +1 passive point at the Site of the Chosen (foot of the Origin Tower) — already claimable in Conquerors softcore trade',
          'Weapon-set points / respecs checked'
        ]
      : [
          'Passive points: 22 books = 23; 24 if all bandits killed (23 if one saved) — audit with /passives',
          'Ascendancy: 6 campaign lab points (Normal/Cruel/Merciless); Merciless Lab before A10 Kitava; Eternal Lab for 7–8',
          'Bandit choice: Alira +15% all res · Oak +40 life · Kraityn 8% movement speed · Eramir +1 point',
          'All 12 campaign trials completed (once per league)',
          'Divine Vessel: use it on a non-unique Map to make it Deified; kill the specific boss that drops a captured soul, then use the filled vessel to upgrade a Pantheon power',
          'Respec points checked',
          'Elemental resistances capped at 75% (−60% after Act 10); chaos resistance and spell suppression/armour checked',
          'Map regex ready (Regex Builder → Maps): Atlas Drops, pack size, rarity and dangerous mods'
        ];

  return `
    <section class="card guide-checklist-card">
      <div class="card-head">
        <span class="eyebrow">After the campaign</span>
        <span class="chip">checklist</span>
      </div>
      <p class="guide-hint">You are outside the campaign areas. Nyxih cannot verify these from zone data — use this as a reminder before mapping.</p>
      <ul class="guide-list">
        ${items
          .map(
            (text) => `<li class="guide-objective">
              <span class="guide-dot" aria-hidden="true"></span>
              <div class="guide-objective-body"><span class="guide-objective-text">${esc(text)}</span></div>
            </li>`
          )
          .join('')}
      </ul>
      <p class="guide-footnote">Check your character sheet / quest log for the real status.</p>
    </section>`;
}

function levelingTipsCard(tracker, gameProfile) {
  const zone = tracker.zone;
  const name = (zone && zone.name) || '';
  const hideout = /Hideout$/i.test(name);
  const mapZone = Boolean(tracker.isMap) || /(?:^|\s)Map$/i.test(name) || /Maven's Invitation/i.test(name);
  if (mapZone) return '';
  if (hideout && tracker.endgameSeen) return '';
  const game = gameProfile || 'poe1';
  const tips = game === 'poe2' ? POE2_LEVELING_TIPS : POE1_LEVELING_TIPS;
  const groups = tips.groups
    .map(
      (group, index) => `<details class="guide-tip-group"${index === 0 ? ' open' : ''}>
        <summary>${esc(group.label)}</summary>
        <ul class="guide-list">
          ${group.items
            .map(
              (item) => `<li class="guide-objective">
                <span class="guide-dot" aria-hidden="true"></span>
                <div class="guide-objective-body"><span class="guide-objective-text">${esc(item)}</span></div>
              </li>`
            )
            .join('')}
        </ul>
      </details>`
    )
    .join('');
  return `<section class="card guide-tips-card">
    <div class="card-head">
      <span class="eyebrow">Leveling tips</span>
      <span class="chip">${esc(tips.badge)}</span>
    </div>
    <p class="guide-hint">${esc(tips.subtitle)}</p>
    ${groups}
  </section>`;
}

export function render(ctx) {
  const tracker = ctx.tracker;
  if (!tracker) {
    return `<section class="card">${empty('Area guide is starting…')}</section>`;
  }
  if (tracker.ok === false) {
    return `<section class="card">
      <div class="card-head"><span class="eyebrow">Area guide</span><span class="chip chip-warn">unavailable</span></div>
      ${empty(
        tracker.dataError === 'missing'
          ? 'No campaign data for this game profile.'
          : 'Campaign tracking is not running.'
      )}
    </section>`;
  }

  const gameProfile = ctx.state && ctx.state.settings.gameProfile;
  return [areaCard(tracker, gameProfile), levelingTipsCard(tracker, gameProfile), campaignChecklist(tracker, gameProfile)]
    .filter(Boolean)
    .join('');
}

export function bind() {
  // Read-only guidance; no progress buttons.
}
