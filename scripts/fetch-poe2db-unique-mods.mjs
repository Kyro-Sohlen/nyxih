#!/usr/bin/env node
/**
 * Ingest one PoE2DB unique modifier pool (possible mods + roll ranges) into a
 * versioned local JSON file. The page is a supplement to official trade data;
 * it is never used to guess a runtime price.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const allIndex = args.includes('--all');
const limitArg = args.find((value) => /^--limit=\d+$/.test(value));
const limit = limitArg ? Number(limitArg.split('=')[1]) : 0;
let slugs = args.filter((value) => /^[A-Za-z0-9_]+$/.test(value));
if (allIndex) {
  const indexResponse = await fetch('https://poe2db.tw/us/Unique_item', {
    headers: { 'User-Agent': 'Nyxih knowledge-db ingest (+https://github.com/Kyro-Sohlen/nyxih)' }
  });
  if (!indexResponse.ok) throw new Error(`unique index returned ${indexResponse.status}`);
  const indexHtml = await indexResponse.text();
  slugs = [...new Set([...indexHtml.matchAll(/<a class="UniqueItems UniqueItem"[^>]*href="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((value) => /^[A-Za-z0-9_]+$/.test(value)))];
  if (limit) slugs = slugs.slice(0, limit);
}
if (!slugs.length) slugs.push('Heart_of_the_Well');

function decode(value) {
  return String(value || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_match, number) => String.fromCodePoint(Number(number)));
}

function plainText(html) {
  return decode(String(html || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ''))
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function modifierParts(html) {
  // Badges like "Elemental", "Fire", "Curse" are taxonomy labels, not printed
  // mod text. Remove them before extracting; split separate printed lines on
  // <br> so a multi-stat unique row keeps its individual identities.
  const cleaned = String(html || '').replace(
    /<span[^>]*class="[^"]*\bbadge\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi,
    ' '
  );
  return cleaned
    .split(/<br\s*\/?>/gi)
    .map((part) => plainText(part).replace(/\s*[—–]\s*/g, '-'))
    .filter(Boolean);
}

function rangesFor(text) {
  return [...String(text).matchAll(/\((-?\d+(?:\.\d+)?)\s*[-–—]\s*(-?\d+(?:\.\d+)?)\)/g)].map((match) => ({
    min: Number(match[1]),
    max: Number(match[2])
  }));
}

function normalizedText(text) {
  return String(text)
    .replace(/\((-?\d+(?:\.\d+)?)\s*[-–—]\s*(-?\d+(?:\.\d+)?)\)/g, '#')
    .replace(/\(\s*#\s*\)/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

for (const slug of slugs) {
  const url = `https://poe2db.tw/us/${slug}`;
  const response = await fetch(url, { headers: { 'User-Agent': 'Nyxih knowledge-db ingest (+https://github.com/Kyro-Sohlen/nyxih)' } });
  if (!response.ok) throw new Error(`${slug}: poe2db returned ${response.status}`);
  const html = await response.text();
  const tab = html.match(/<div id="([^"]+Modifiers)" class="tab-pane[^>]*>[\s\S]*?<h5[^>]*>([\s\S]*?)\s*\/\s*(\d+)\s*<\/h5>[\s\S]*?<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  if (!tab) {
    const fixedMods = [...html.matchAll(/class="explicitMod"[^>]*>([\s\S]*?)<\/div>/g)]
      .map((match) => plainText(match[1]).replace(/\s*[—–]\s*/g, '-'))
      .filter(Boolean);
    if (fixedMods.length) {
      const fixedDir = path.join(root, 'data', 'poe2', 'unique-fixed-definitions');
      fs.mkdirSync(fixedDir, { recursive: true });
      fs.writeFileSync(path.join(fixedDir, `${slug}.json`), JSON.stringify({
        schema: 1, source: 'poe2db.tw', sourceUrl: url, fetchedAt: new Date().toISOString(),
        slug, unique: slug.replace(/_/g, ' '), kind: 'fixed', modifierCount: fixedMods.length,
        modifiers: fixedMods.map((text) => ({ text, normalized: normalizedText(text), ranges: rangesFor(text) }))
      }, null, 2) + '\n', 'utf8');
      console.log(JSON.stringify({ slug, kind: 'fixed', modifiers: fixedMods.length }));
    } else {
      console.log(JSON.stringify({ slug, skipped: 'no modifier pool or explicitMod definitions' }));
    }
    continue;
  }
  const declaredCount = Number(tab[3]);
  const desecratedPool = /\[Custom Desecrated/i.test(html);
  const rows = [...tab[4].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  const modifiers = rows.map((row) => {
    const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => cell[1]);
    // Tables vary: Heart has [Prefix/Suffix, template], Loreweave has
    // [unique variant, template], Against the Darkness has a single template
    // cell. Never mistake a one-cell template for a slot name.
    const hasLabel = cells.length > 1;
    const slot = hasLabel ? plainText(cells[0] || '') : '';
    const parts = modifierParts((hasLabel ? cells.slice(1).join(' ') : cells[0] || '')).map((text) => ({
      text,
      normalized: normalizedText(text),
      ranges: rangesFor(text)
    }));
    const text = parts.map((part) => part.text).join(' ');
    return {
      slot,
      text,
      normalized: normalizedText(text),
      ranges: rangesFor(text),
      parts
    };
  });
  if (modifiers.length !== declaredCount) {
    throw new Error(`${slug}: page declared ${declaredCount} modifiers but parsed ${modifiers.length}`);
  }
  // Enrich templates with official trade stat IDs when the local trade-stat
  // database has an exact normalized text match. No fuzzy matching here: an
  // unresolved template stays visibly unresolved.
  const dbFile = path.join(root, 'data', 'poe2', 'db', 'nyxih-poe2.sqlite');
  if (fs.existsSync(dbFile)) {
    const db = new DatabaseSync(dbFile, { readOnly: true });
    try {
      const statement = db.prepare('select stat_id, stat_type from trade_stat_texts where normalized = ? order by stat_type, stat_id');
      for (const modifier of modifiers) {
        const mapped = new Map();
        const matchedVariants = [];
        for (const part of modifier.parts) {
          const variants = new Set([part.normalized]);
          if (desecratedPool) variants.add(`${part.normalized} (jewel)`);
          // PoE2DB prints a leading "+" on some positive rolls while the
          // official trade template omits it; also canonicalize a fixed
          // printed 1 into the official "#" placeholder for Rage.
          variants.add(part.normalized.replace(/^\+/, ''));
          variants.add(part.normalized.replace(/\+#/g, '#'));
          if (/^\+\d+(?:\.\d+)?%/.test(part.normalized)) {
            variants.add(part.normalized.replace(/^\+\d+(?:\.\d+)?%/, '#%'));
          }
          // Fixed numeric literals are compared only as an exact normalized
          // placeholder variant; ranges/rolled values remain in `ranges`.
          const numericPlaceholder = part.normalized.replace(/\b\d+(?:\.\d+)?\b/g, '#');
          variants.add(numericPlaceholder);
          variants.add(numericPlaceholder.replace(/^\+/, ''));
          variants.add(numericPlaceholder.replace(/\+#/g, '#'));
          if (/^\d+(?:\.\d+)?%/.test(part.normalized)) {
            // Fixed printed percentages such as 10% / 25% / 3% can be "#%"
            // in the official dictionary (e.g. Headhunter, Loreweave).
            variants.add(part.normalized.replace(/^\d+(?:\.\d+)?%/, '#%'));
          }
          if (/^(?:gain|when stealing|you gain|attacks have added|ignites you inflict|you can|minions have|allies in your presence).*\b\d+(?:\.\d+)?\b/i.test(part.normalized)) {
            // Only fixed numeric literals in known fixed-value templates are
            // tried as placeholders; the resulting lookup is still an exact
            // normalized match, never fuzzy.
            variants.add(part.normalized.replace(/\b\d+(?:\.\d+)?\b/g, '#'));
          }
          if (/^gain \d+ rage on melee hit$/.test(part.normalized)) {
            variants.add(part.normalized.replace(/^gain \d+ rage/, 'gain # rage'));
          }
          if (part.normalized === '#% reduced slowing potency of debuffs on you') {
            variants.add("#% reduced slowing potency of debuffs on you if you've used a charm recently");
          }
          if (/^regenerate #% of maximum life per second if you've used a life flask in the past 10 seconds$/.test(part.normalized)) {
            variants.add(part.normalized.replace('past 10 seconds', 'past # seconds'));
          }
          // Verified official wording aliases for legacy Loreweave rolls.
          if (part.normalized === 'you can apply an additional curse') {
            variants.add('you can apply # additional curses');
          }
          if (part.normalized === 'you can only socket 1 sapphire jewel in this item') {
            variants.add('you can only socket sapphire jewels in this item');
          }
          if (part.normalized === 'you can only socket 1 emerald jewel in this item') {
            variants.add('you can only socket emerald jewels in this item');
          }
          if (/^grants skill: his /.test(part.normalized)) {
            // GGG's official skill-grant stats include the skill-level
            // placeholder even when the item line omits a level number.
            variants.add(part.normalized.replace(/^grants skill: /, 'grants skill: level # '));
          }
          let partMatched = null;
          for (const variant of variants) {
            const rows = statement.all(variant);
            if (!rows.length) continue;
            if (partMatched === null) partMatched = variant;
            for (const row of rows) mapped.set(row.stat_id, { id: row.stat_id, type: row.stat_type });
          }
          part.tradeStats = [];
          if (partMatched && partMatched !== part.normalized) matchedVariants.push(partMatched);
          part.mappingVariant = partMatched && partMatched !== part.normalized ? partMatched : undefined;
          part.tradeStats = [...mapped.values()].map((entry) => entry.id);
        }
        // Some PoE2DB rows insert a presentational <br> mid-sentence where the
        // official template has a newline that normalized to a space. Try the
        // combined normalized template as well as its individual lines.
        if (modifier.parts.length > 1) {
          const fullVariants = new Set([modifier.normalized]);
          const numericFull = modifier.normalized.replace(/\b\d+(?:\.\d+)?\b/g, '#');
          fullVariants.add(numericFull);
          fullVariants.add(numericFull.replace(/^\+/, ''));
          fullVariants.add(numericFull.replace(/\+#/g, '#'));
          fullVariants.add(modifier.normalized.replace(/^\+/, ''));
          for (const variant of fullVariants) {
            const rows = statement.all(variant);
            if (!rows.length) continue;
            if (variant !== modifier.normalized) matchedVariants.push(variant);
            for (const row of rows) mapped.set(row.stat_id, { id: row.stat_id, type: row.stat_type });
          }
        }
        const entries = [...mapped.values()].sort((a, b) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id));
        // This unique's pool is four custom Desecrated modifiers. The trade
        // site may also expose identical generic explicit templates, but the
        // item's actual family is Desecrated — prefer those official rows.
        modifier.tradeStats = desecratedPool
          ? entries.filter((entry) => entry.type === 'desecrated' || entry.type === 'skill')
          : entries;
        if (matchedVariants.length) {
          modifier.mappingVariants = [...new Set(matchedVariants)];
          modifier.mappingVariant = modifier.mappingVariants[0];
        }
      }
    } finally {
      db.close();
    }
  }
  const nameMatch = html.match(/<div class="itemName">[\s\S]*?<span class="lc">([^<]+)<\/span>/i);
  const dir = path.join(root, 'data', 'poe2', 'unique-mod-pools');
  fs.mkdirSync(dir, { recursive: true });
  const output = {
    schema: 1,
    source: 'poe2db.tw',
    sourceUrl: url,
    fetchedAt: new Date().toISOString(),
    slug,
    unique: nameMatch ? decode(nameMatch[1]) : slug.replace(/_/g, ' '),
    poolFamily: desecratedPool ? 'desecrated' : 'mixed',
    modifierCount: modifiers.length,
    modifiers
  };
  const file = path.join(dir, `${slug}.json`);
  fs.writeFileSync(file, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ slug, unique: output.unique, modifiers: modifiers.length, mapped: modifiers.filter((modifier) => modifier.tradeStats?.length).length, file: path.relative(root, file) }));
}
