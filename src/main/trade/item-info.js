'use strict';

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');

/**
 * Item details for bulk-family rows (what it is, how to use it, known drop
 * sources). Price sources (poe.ninja / GGG trade) only provide names, icons and
 * numbers; this module reads the community wikis' Item template through their
 * MediaWiki API, batched per family, cached locally, and never blocks pricing.
 *
 * Content is fetched on demand from PoE Wiki / PoE 2 Wiki (CC BY-NC-SA 3.0) and
 * shown with a source link. No wiki text is bundled with the app.
 */

const WIKIS = {
  poe1: { host: 'www.poewiki.net', label: 'PoE Wiki' },
  poe2: { host: 'www.poe2wiki.net', label: 'PoE 2 Wiki' }
};
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MISSING_TTL_MS = 24 * 60 * 60 * 1000;
const USER_AGENT = 'Nyxih price checker (+https://github.com/Kyro-Sohlen/nyxih)';
const MAX_NAMES = 40;

const memory = new Map();

function normalizeGame(game) {
  return game === 'poe2' ? 'poe2' : 'poe1';
}

function clip(value, max = 900) {
  const text = String(value || '').trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > max * 0.6 ? space : max).trim()}…`;
}

/** Strip wiki markup into readable plain text. */
function cleanWikitext(value) {
  if (!value) return '';
  let text = String(value);
  text = text.replace(/<ref[^>]*\/>/gi, '');
  text = text.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<\/?[a-z][^>]*>/gi, '');
  text = text.replace(/\[\[(?:File|Image|Category):[^\]]*\]\]/gi, '');
  // External links: [https://example label] -> label
  text = text.replace(/\[https?:\/\/[^\s\]]+\s+([^\]]+)\]/gi, '$1');
  text = text.replace(/\[https?:\/\/[^\s\]]+\]/gi, '');

  // Templates: keep readable label/argument templates, drop maintenance/nav ones.
  const keepLast = new Set([
    'il',
    'item',
    'c',
    'hl',
    'keyword',
    'stl',
    'mod',
    'rarity',
    'colour',
    'color',
    'abbr',
    'tooltip',
    'section',
    'main'
  ]);
  for (let pass = 0; pass < 8 && text.includes('{{'); pass += 1) {
    text = text.replace(/\{\{([^{}]*)\}\}/g, (_full, inner) => {
      const parts = String(inner)
        .split('|')
        .map((part) => part.trim());
      const name = (parts.shift() || '').toLowerCase();
      const args = parts.filter((part) => part && !part.startsWith('=') && !/^[a-z0-9_]+\s*=/i.test(part));
      if (keepLast.has(name) && args.length) return args[args.length - 1];
      return '';
    });
  }
  text = text.replace(/\{\{[^{}]*\}\}/g, '');

  for (let pass = 0; pass < 3; pass += 1) {
    text = text.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2');
    text = text.replace(/\[\[([^\]]+)\]\]/g, '$1');
  }
  text = text.replace(/'''?/g, '');
  text = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
  text = text.replace(/^\s*[-*#]+\s*/gm, '');
  text = text.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n');
  return text.trim();
}

function extractItemTemplate(wikitext) {
  const start = wikitext.indexOf('{{Item');
  if (start === -1) return { fields: {}, body: wikitext };
  let index = start;
  let depth = 0;
  while (index < wikitext.length - 1) {
    if (wikitext[index] === '{' && wikitext[index + 1] === '{') {
      depth += 1;
      index += 2;
      continue;
    }
    if (wikitext[index] === '}' && wikitext[index + 1] === '}') {
      depth -= 1;
      index += 2;
      if (depth === 0) break;
      continue;
    }
    index += 1;
  }
  const block = wikitext.slice(start, index);
  const fields = {};
  let lastKey = '';
  for (const line of block.split(/\r?\n/)) {
    const match = /^\s*\|\s*([a-z0-9_]+)\s*=\s*(.*)$/i.exec(line);
    if (match) {
      lastKey = match[1].toLowerCase();
      fields[lastKey] = match[2].trim();
    } else if (lastKey && line.trim() && !/^\s*\}\}/.test(line)) {
      fields[lastKey] = `${fields[lastKey]} ${line.trim()}`.trim();
    }
  }
  return { fields, body: wikitext.slice(index) };
}

function extractSection(wikitext, name) {
  const re = new RegExp(`==\\s*${name}\\s*==\\s*([\\s\\S]*?)(?=\\n==|$)`, 'i');
  const match = re.exec(wikitext || '');
  return match ? match[1] : '';
}

function pageUrl(game, title) {
  return `https://${WIKIS[game].host}/wiki/${encodeURIComponent(String(title || '').replace(/ /g, '_'))}`;
}

function searchUrl(game, title) {
  return `https://${WIKIS[game].host}/wiki/Special:Search?search=${encodeURIComponent(String(title || ''))}`;
}

/**
 * Turn one wiki page's wikitext into the display shape. Pure, so parser tests
 * never touch the network.
 */
function parseItemWikitext(wikitext, { game = 'poe1', title = '' } = {}) {
  const normalizedGame = normalizeGame(game);
  const wiki = WIKIS[normalizedGame];
  const source = String(wikitext || '');
  if (!source.trim()) {
    return {
      found: false,
      title,
      game: normalizedGame,
      wikiLabel: wiki.label,
      url: searchUrl(normalizedGame, title),
      search: true
    };
  }

  const { fields, body } = extractItemTemplate(source);
  const description = cleanWikitext(fields.description || '');
  const effect = cleanWikitext(fields.augment_stat_text || '');
  const help = cleanWikitext(fields.help_text || '');
  const restrictedRaw = fields.is_drop_restricted || fields.drop_restricted || '';
  const dropRestricted = /^(true|1|yes)$/i.test(String(restrictedRaw).trim());
  const dropLevelRaw = Number(fields.drop_level);
  const dropLevel = Number.isFinite(dropLevelRaw) && dropLevelRaw > 0 ? dropLevelRaw : null;
  const acquisitionTags = cleanWikitext(fields.acquisition_tags || '');

  let drop = cleanWikitext(fields.drop_text || '');
  if (!drop) {
    const acquisition = cleanWikitext(extractSection(source, 'Item acquisition'));
    if (acquisition) drop = acquisition;
  }
  if (!drop) {
    drop = dropRestricted
      ? 'Drop restricted — see the wiki for details.'
      : 'Can drop anywhere (general drop pool).';
  }

  let summary = '';
  if (body) {
    const introRaw = body.split(/\n==/)[0] || '';
    summary = cleanWikitext(introRaw).split('\n\n')[0] || '';
  }
  const mechanics = cleanWikitext(extractSection(source, 'Mechanics'));

  const hasAny = Boolean(description || effect || help || summary || mechanics || fields.drop_text);
  if (!hasAny && !body.trim()) {
    return {
      found: false,
      title,
      game: normalizedGame,
      wikiLabel: wiki.label,
      url: searchUrl(normalizedGame, title),
      search: true
    };
  }

  return {
    found: true,
    name: fields.name ? cleanWikitext(fields.name) : title,
    title: title || (fields.name ? cleanWikitext(fields.name) : ''),
    game: normalizedGame,
    wikiLabel: wiki.label,
    url: pageUrl(normalizedGame, title || fields.name || ''),
    summary: clip(summary, 320),
    description: clip(description, 600),
    effect: clip(effect, 600),
    help: clip(help, 500),
    mechanics: clip(mechanics, 900),
    drop: clip(drop, 700),
    dropLevel,
    dropRestricted,
    acquisitionTags: clip(acquisitionTags, 120)
  };
}

function resolveRequestedPages(response, requested) {
  const pages = Object.values(response?.query?.pages || {});
  const normalized = new Map((response?.query?.normalized || []).map((entry) => [entry.from, entry.to]));
  const redirects = new Map((response?.query?.redirects || []).map((entry) => [entry.from, entry.to]));
  const byTitle = new Map(pages.map((page) => [page.title, page]));
  const byLower = new Map(pages.map((page) => [String(page.title || '').toLowerCase(), page]));
  const follow = (title) => {
    let current = title;
    const seen = new Set();
    for (let index = 0; index < 6; index += 1) {
      if (seen.has(current)) break;
      seen.add(current);
      const next = normalized.get(current) || redirects.get(current);
      if (!next || next === current) break;
      current = next;
    }
    return current;
  };
  const out = new Map();
  for (const title of requested) {
    const target = follow(title);
    out.set(title, byTitle.get(target) || byLower.get(target.toLowerCase()) || null);
  }
  return out;
}

function pageContent(page) {
  const revision = page && Array.isArray(page.revisions) ? page.revisions[0] : null;
  if (!revision) return '';
  const slot = revision.slots && revision.slots.main;
  if (!slot) return typeof revision.content === 'string' ? revision.content : '';
  return slot['*'] || slot.content || '';
}

function getJson(url, timeoutMs = 9000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } }, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`wiki returned ${res.statusCode}`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(error);
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error('wiki timed out')));
  });
}

function cacheFile(game) {
  return `wiki-items-${game}.json`;
}

function readDiskCache(cacheDir, game) {
  if (!cacheDir) return { items: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(cacheDir, cacheFile(game)), 'utf8'));
    return parsed && typeof parsed.items === 'object' ? parsed : { items: {} };
  } catch {
    return { items: {} };
  }
}

function writeDiskCache(cacheDir, game, data) {
  if (!cacheDir) return;
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(path.join(cacheDir, cacheFile(game)), JSON.stringify(data), 'utf8');
  } catch {
    /* cache is best effort */
  }
}

function freshEntry(entry, game) {
  if (!entry || !entry.info) return false;
  const ttl = entry.info.found ? TTL_MS : MISSING_TTL_MS;
  return Number.isFinite(entry.at) && Date.now() - entry.at < ttl;
}

function pruneCache(items, game) {
  const entries = Object.entries(items || {});
  const kept = entries
    .filter(([, entry]) => freshEntry(entry, game))
    .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
    .slice(0, 1200);
  return Object.fromEntries(kept);
}

function missingInfo(game, title, error = '') {
  const wiki = WIKIS[game];
  return {
    found: false,
    title,
    game,
    wikiLabel: wiki.label,
    url: searchUrl(game, title),
    search: true,
    ...(error ? { error } : {})
  };
}

async function fetchWikiBatch(game, titles) {
  const wiki = WIKIS[game];
  const url =
    `https://${wiki.host}/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main` +
    `&redirects=1&format=json&titles=${encodeURIComponent(titles.join('|'))}`;
  return getJson(url);
}

/**
 * Fetch details for a batch of item names. One request per up-to-40 names; the
 * price card requests the current item + its siblings (≤17) together. Results
 * are cached for 7 days (missing pages 1 day), so the next check in that family
 * does no wiki request.
 */
async function fetchItemInfo({ game = 'poe1', names = [], cacheDir } = {}) {
  const normalizedGame = normalizeGame(game);
  const wiki = WIKIS[normalizedGame];
  const requested = [
    ...new Set(
      (Array.isArray(names) ? names : [])
        .map((name) => String(name || '').trim().slice(0, 160))
        .filter(Boolean)
    )
  ].slice(0, MAX_NAMES);
  const result = { ok: true, game: normalizedGame, wiki: wiki.label, items: {} };
  if (!requested.length) return { ...result, ok: false, reason: 'empty' };

  for (const name of requested) {
    const key = `${normalizedGame}|${name}`;
    const cached = memory.get(key);
    if (cached && freshEntry(cached, normalizedGame)) result.items[name] = cached.info;
  }

  let missing = requested.filter((name) => !result.items[name]);
  if (missing.length) {
    const disk = readDiskCache(cacheDir, normalizedGame);
    for (const name of missing) {
      const entry = disk.items[name];
      if (entry && freshEntry(entry, normalizedGame)) {
        memory.set(`${normalizedGame}|${name}`, entry);
        result.items[name] = entry.info;
      }
    }
    missing = requested.filter((name) => !result.items[name]);
  }
  if (!missing.length) return result;

  const disk = readDiskCache(cacheDir, normalizedGame);
  for (let offset = 0; offset < missing.length; offset += MAX_NAMES) {
    const chunk = missing.slice(offset, offset + MAX_NAMES);
    try {
      const response = await fetchWikiBatch(normalizedGame, chunk);
      const resolved = resolveRequestedPages(response, chunk);
      for (const name of chunk) {
        const key = `${normalizedGame}|${name}`;
        const page = resolved.get(name);
        let info;
        if (!page || page.missing) {
          info = missingInfo(normalizedGame, name);
        } else {
          info = parseItemWikitext(pageContent(page), {
            game: normalizedGame,
            title: page.title || name
          });
        }
        const entry = { at: Date.now(), info };
        memory.set(key, entry);
        disk.items[name] = entry;
        result.items[name] = info;
      }
    } catch (error) {
      for (const name of chunk) {
        const key = `${normalizedGame}|${name}`;
        const stale = memory.get(key)?.info || disk.items[name]?.info;
        result.items[name] =
          stale || missingInfo(normalizedGame, name, error.message || 'wiki-unavailable');
      }
    }
  }
  writeDiskCache(cacheDir, normalizedGame, { items: pruneCache(disk.items, normalizedGame) });
  return result;
}

module.exports = {
  cleanWikitext,
  parseItemWikitext,
  resolveRequestedPages,
  fetchItemInfo
};
