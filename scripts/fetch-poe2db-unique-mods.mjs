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

function rangesFor(text) {
  return [...String(text).matchAll(/\((\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)\)/g)].map((match) => ({
    min: Number(match[1]),
    max: Number(match[2])
  }));
}

function normalizedText(text) {
  return String(text)
    .replace(/\((\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)\)/g, '#')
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
    // Many fixed uniques have no random modifier pool tab. Nothing to ingest
    // for those pages — report and continue the batch.
    console.log(JSON.stringify({ slug, skipped: 'no modifier pool table' }));
    continue;
  }
  const declaredCount = Number(tab[3]);
  const desecratedPool = /\[Custom Desecrated/i.test(html);
  const rows = [...tab[4].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  const modifiers = rows.map((row) => {
    const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => plainText(cell[1]));
    // Tables vary: Heart has [Prefix/Suffix, template], Loreweave has
    // [unique variant, template], Against the Darkness has a single template
    // cell. Never mistake a one-cell template for a slot name.
    const hasLabel = cells.length > 1;
    const slot = hasLabel ? cells[0] || '' : '';
    const text = (hasLabel ? cells.slice(1).join(' ') : cells[0] || '').replace(/\s*[—–]\s*/g, '-');
    return {
      slot,
      text,
      normalized: normalizedText(text),
      ranges: rangesFor(text)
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
        const variants = new Set([modifier.normalized]);
        if (desecratedPool) variants.add(`${modifier.normalized} (jewel)`);
        // PoE2DB prints a leading "+" on some positive rolls while the official
        // trade template omits it. Also canonicalize a fixed printed 1 into the
        // official "#" placeholder for the specific fixed-value Rage template.
        variants.add(modifier.normalized.replace(/^\+/, ''));
        variants.add(modifier.normalized.replace(/\+#/g, '#'));
        if (/^\+\d+(?:\.\d+)?%/.test(modifier.normalized)) {
          variants.add(modifier.normalized.replace(/^\+\d+(?:\.\d+)?%/, '#%'));
        }
        if (/^gain \d+ rage on melee hit$/.test(modifier.normalized)) {
          variants.add(modifier.normalized.replace(/^gain \d+ rage/, 'gain # rage'));
        }
        if (modifier.normalized === '#% reduced slowing potency of debuffs on you') {
          // PoE2DB abbreviates the source template; the live official stat row
          // shown by the trade site includes the Charm-Recently condition.
          variants.add("#% reduced slowing potency of debuffs on you if you've used a charm recently");
        }
        if (/^regenerate #% of maximum life per second if you've used a life flask in the past 10 seconds$/.test(modifier.normalized)) {
          // Official normalization also turns the fixed "past 10 seconds"
          // window into "# seconds" even though the printed text says 10.
          variants.add(modifier.normalized.replace('past 10 seconds', 'past # seconds'));
        }
        const mapped = new Map();
        let matchedVariant = null;
        for (const variant of variants) {
          const rows = statement.all(variant);
          if (!rows.length) continue;
          if (matchedVariant === null) matchedVariant = variant;
          for (const row of rows) mapped.set(row.stat_id, { id: row.stat_id, type: row.stat_type });
        }
        const entries = [...mapped.values()].sort((a, b) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id));
        // This unique's pool is four custom Desecrated modifiers. The trade
        // site may also expose identical generic explicit templates, but the
        // item's actual family is Desecrated — prefer those official rows.
        modifier.tradeStats = desecratedPool
          ? entries.filter((entry) => entry.type === 'desecrated')
          : entries;
        if (matchedVariant && matchedVariant !== modifier.normalized) modifier.mappingVariant = matchedVariant;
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
