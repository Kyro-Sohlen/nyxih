/**
 * Nyxih Services API (Cloudflare Worker-compatible fetch handler).
 *
 * No GGG calls are made here. Presence comes from the desktop client; the
 * server computes online/available/AFK from its heartbeat and timestamps.
 * Game input (whisper / invite) is always performed by the signed-in client
 * after an explicit user click — the server never talks to the game.
 */

import {
  ACTIVE_REQUEST_STATUSES,
  ACTIVE_REQUEST_TTL,
  BUMP_COOLDOWN,
  CATEGORY_TREE,
  LISTING_TTL,
  PENDING_REQUEST_TTL,
  PRESENCE_TTL,
  REQUEST_CODE_RE,
  REVIEW_WINDOW,
  ValidationError,
  categoryMeta,
  cleanAccount,
  cleanCharacter,
  cleanContact,
  cleanGame,
  cleanLeague,
  cleanRegion,
  cleanText,
  codeFromBytes,
  inviteCommand,
  listingSummary,
  parseRequestCode,
  priceLabel,
  publicMeta,
  replyWhisperText,
  reviewSummary,
  validateListingInput,
  whisperText
} from './domain.js';

const SERVICE_VERSION = '0.1.2';
const MAX_ACTIVE_LISTINGS = 5;
const MAX_BODY_BYTES = 32 * 1024;
const TOKEN_RE = /^nxs_[a-f0-9]{64}$/;
const UUID_RE = /^[a-z]+_[a-z0-9]+$/;

const LISTING_SELECT = `
  SELECT l.*, u.display_name, u.contact_discord, u.contact_ign,
         u.region AS user_region, u.show_level, u.banned_at,
         p.game AS p_game, p.league AS p_league, p.character_name AS p_character,
         p.class AS p_class, p.level AS p_level, p.in_game AS p_in_game,
         p.afk AS p_afk, p.afk_since AS p_afk_since, p.accepting AS p_accepting,
         p.updated_at AS p_updated_at, p.expires_at AS p_expires_at
  FROM listings l
  JOIN users u ON u.id = l.user_id
  LEFT JOIN presence p ON p.user_id = l.user_id`;

const REQUEST_SELECT = `
  SELECT r.*,
         bu.display_name AS buyer_display_name, bu.contact_discord AS buyer_discord,
         bu.contact_ign AS buyer_ign, bu.show_level AS buyer_show_level,
         su.display_name AS seller_display_name, su.contact_discord AS seller_discord,
         su.contact_ign AS seller_ign, su.show_level AS seller_show_level,
         bp.character_name AS buyer_presence_character, bp.class AS buyer_class,
         bp.level AS buyer_level,
         sp.character_name AS seller_presence_character, sp.class AS seller_class,
         sp.level AS seller_level,
         rv.id AS review_id, rv.value AS review_value, rv.body AS review_body,
         rv.created_at AS review_created_at, rv.updated_at AS review_updated_at,
         rv.removed_at AS review_removed_at
  FROM requests r
  JOIN users bu ON bu.id = r.buyer_user_id
  JOIN users su ON su.id = r.seller_user_id
  LEFT JOIN presence bp ON bp.user_id = r.buyer_user_id
  LEFT JOIN presence sp ON sp.user_id = r.seller_user_id
  LEFT JOIN reviews rv ON rv.request_id = r.id`;

class HttpError extends Error {
  constructor(status, code, message, field = '') {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

function bytesToHex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function safeError(error) {
  if (error instanceof HttpError) return error;
  if (error instanceof ValidationError) {
    return new HttpError(400, error.code || 'invalid_request', error.message, error.field || '');
  }
  return null;
}

function jsonResponse(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers
    }
  });
}

function errorResponse(error) {
  return jsonResponse(
    {
      ok: false,
      error: {
        code: error.code || 'error',
        message: error.message || 'Something went wrong.',
        ...(error.field ? { field: error.field } : {})
      }
    },
    error.status || 500
  );
}

export function createApp(env = {}, options = {}) {
  const db = env.DB;
  if (!db) throw new Error('DB binding is required');
  const clock = options.now || (() => Math.floor(Date.now() / 1000));
  const randomBytes =
    options.randomBytes ||
    ((size) => globalThis.crypto.getRandomValues(new Uint8Array(size)));
  const adminToken = options.adminToken || env.ADMIN_TOKEN || '';
  const now = () => clock();

  async function sha256Hex(text) {
    const digest = await globalThis.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(text)
    );
    return bytesToHex(new Uint8Array(digest));
  }

  function newId(prefix) {
    return `${prefix}_${bytesToHex(randomBytes(8))}`;
  }

  async function readJson(request) {
    const text = await request.text();
    if (!text) return {};
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
      throw new HttpError(413, 'payload_too_large', 'Request body is too large.');
    }
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      throw new HttpError(400, 'invalid_json', 'Invalid JSON body.');
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new HttpError(400, 'invalid_body', 'Body must be a JSON object.');
    }
    return body;
  }

  function bearerToken(request) {
    const value = String(request.headers.get('authorization') || '').trim();
    const match = /^Bearer\s+(.+)$/i.exec(value);
    return match ? match[1].trim() : '';
  }

  async function requireUser(request, { allowBanned = false } = {}) {
    const token = bearerToken(request);
    if (!TOKEN_RE.test(token)) {
      throw new HttpError(401, 'unauthorized', 'Missing or invalid service token.');
    }
    const hash = await sha256Hex(token);
    const user = await db
      .prepare('SELECT * FROM users WHERE token_hash = ?')
      .bind(hash)
      .first();
    if (!user) throw new HttpError(401, 'unauthorized', 'Service token is not valid.');
    if (user.banned_at && !allowBanned) {
      throw new HttpError(403, 'banned', user.banned_reason || 'This Services account is banned.');
    }
    return user;
  }

  async function hitRateLimit(key, limit, windowSeconds) {
    const ts = now();
    const row = await db
      .prepare('SELECT window_start, count FROM rate_limits WHERE key = ?')
      .bind(key)
      .first();
    if (!row || ts - row.window_start >= windowSeconds) {
      await db
        .prepare(
          `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
           ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1`
        )
        .bind(key, ts)
        .run();
      return;
    }
    if (Number(row.count) >= limit) {
      throw new HttpError(429, 'rate_limited', 'Too many requests. Try again later.');
    }
    await db
      .prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?')
      .bind(key)
      .run();
  }

  function publicUser(user, { self = false } = {}) {
    return {
      id: user.id,
      createdAt: user.created_at,
      updatedAt: user.updated_at,
      displayName: user.display_name,
      poeCharacter: user.poe_character || null,
      ...(self ? { poeAccount: user.poe_account || null } : {}),
      contactDiscord: user.contact_discord || null,
      contactIgn: user.contact_ign || null,
      region: user.region || null,
      showLevel: Boolean(user.show_level),
      banned: Boolean(user.banned_at),
      ...(self && user.banned_at
        ? { bannedReason: user.banned_reason || 'Banned from Services.' }
        : {})
    };
  }

  function listingPresence(row, ts) {
    const fresh = Boolean(row.p_expires_at && Number(row.p_expires_at) > ts);
    const online = fresh && Number(row.p_in_game) === 1;
    const afk = online && Number(row.p_afk) === 1;
    const sameGame = fresh && row.p_game === row.game;
    const sameLeague = sameGame && row.p_league === row.league;
    const available =
      online &&
      !afk &&
      Number(row.p_accepting) === 1 &&
      sameGame &&
      sameLeague &&
      Boolean(row.p_character);
    return {
      online,
      afk,
      available,
      accepting: online && Number(row.p_accepting) === 1,
      inGame: online,
      character: row.p_character || null,
      characterClass: row.show_level ? row.p_class || null : null,
      level: row.show_level && row.p_level != null ? Number(row.p_level) : null,
      league: row.p_league || null,
      lastSeenAt: row.p_updated_at || null,
      afkSince: afk ? row.p_afk_since || null : null
    };
  }

  function safeDetails(row) {
    try {
      const parsed = JSON.parse(row.details_json || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function emptyStats() {
    return {
      positive: 0,
      negative: 0,
      total: 0,
      positivePct: null,
      completedRequests: 0
    };
  }

  async function loadSellerStats(ids) {
    const unique = [...new Set(ids.filter(Boolean))];
    const map = new Map(unique.map((id) => [id, emptyStats()]));
    if (!unique.length) return map;
    const placeholders = unique.map(() => '?').join(',');
    const reviewRows = await db
      .prepare(
        `SELECT seller_user_id, value FROM reviews
         WHERE removed_at IS NULL AND seller_user_id IN (${placeholders})`
      )
      .bind(...unique)
      .all();
    const bySeller = new Map();
    for (const row of reviewRows.results || []) {
      const list = bySeller.get(row.seller_user_id) || [];
      list.push({ value: row.value });
      bySeller.set(row.seller_user_id, list);
    }
    const completedRows = await db
      .prepare(
        `SELECT seller_user_id, COUNT(*) AS count FROM requests
         WHERE status = 'completed' AND seller_user_id IN (${placeholders})
         GROUP BY seller_user_id`
      )
      .bind(...unique)
      .all();
    for (const row of completedRows.results || []) {
      const stats = map.get(row.seller_user_id) || emptyStats();
      stats.completedRequests = Number(row.count) || 0;
      map.set(row.seller_user_id, stats);
    }
    for (const [id, stats] of map) {
      const summary = reviewSummary(bySeller.get(id) || []);
      Object.assign(stats, summary);
      stats.completedRequests = stats.completedRequests || 0;
    }
    return map;
  }

  async function loadPresence(userId) {
    return db.prepare('SELECT * FROM presence WHERE user_id = ?').bind(userId).first();
  }

  function serializeListing(row, stats = emptyStats(), ts = now()) {
    const details = safeDetails(row);
    const meta = categoryMeta(row.category, row.subtype);
    return {
      id: row.id,
      userId: row.user_id,
      game: row.game,
      league: row.league,
      category: meta.category,
      categoryLabel: meta.categoryLabel,
      subtype: meta.subtype,
      subtypeLabel: meta.subtypeLabel,
      title: row.title,
      description: row.description,
      price: { amount: Number(row.price_amount) || 0, currency: row.price_currency },
      priceLabel: priceLabel(row.price_amount, row.price_currency),
      region: row.region || row.user_region || null,
      details,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      bumpedAt: row.bumped_at,
      expiresAt: row.expires_at,
      seller: {
        id: row.user_id,
        displayName: row.display_name,
        region: row.user_region || null,
        contact: {
          discord: row.contact_discord || null,
          ign: row.contact_ign || null
        },
        ...listingPresence(row, ts)
      },
      reviews: {
        positive: stats.positive || 0,
        negative: stats.negative || 0,
        total: stats.total || 0,
        positivePct: stats.positivePct,
        completedRequests: stats.completedRequests || 0
      }
    };
  }

  async function fetchListingPublic(id) {
    const row = await db
      .prepare(`${LISTING_SELECT} WHERE l.id = ?`)
      .bind(id)
      .first();
    if (!row) return null;
    const stats = await loadSellerStats([row.user_id]);
    return serializeListing(row, stats.get(row.user_id) || emptyStats());
  }

  function effectiveRequestStatus(row, ts = now()) {
    if (ACTIVE_REQUEST_STATUSES.includes(row.status) && Number(row.expires_at) <= ts) {
      return 'expired';
    }
    return row.status;
  }

  async function expireStaleRequest(row) {
    const status = effectiveRequestStatus(row);
    if (status === 'expired' && row.status !== 'expired') {
      const ts = now();
      await db
        .prepare(
          `UPDATE requests SET status = 'expired', closed_at = ?
           WHERE id = ? AND status IN ('pending','seen','accepted','invited')`
        )
        .bind(ts, row.id)
        .run();
      row.status = 'expired';
      row.closed_at = row.closed_at || ts;
    }
    return status;
  }

  function serializeRequest(row, viewerId, ts = now()) {
    const status = effectiveRequestStatus(row, ts);
    const isBuyer = viewerId === row.buyer_user_id;
    const isSeller = viewerId === row.seller_user_id;
    const review = row.review_id
      ? {
          id: row.review_id,
          value: Number(row.review_value),
          body: row.review_body || '',
          createdAt: row.review_created_at,
          updatedAt: row.review_updated_at || row.review_created_at,
          removed: row.review_removed_at != null
        }
      : null;
    const buyerCharacter = row.buyer_character || row.buyer_presence_character || null;
    const sellerCharacter = row.seller_character || row.seller_presence_character || null;
    const buyer = {
      id: row.buyer_user_id,
      displayName: row.buyer_display_name,
      character: buyerCharacter,
      characterClass: row.buyer_show_level ? row.buyer_class || null : null,
      level: row.buyer_show_level && row.buyer_level != null ? Number(row.buyer_level) : null,
      contact: {
        discord: row.buyer_discord || null,
        ign: row.buyer_ign || null
      }
    };
    const seller = {
      id: row.seller_user_id,
      displayName: row.seller_display_name,
      character: sellerCharacter,
      characterClass: row.seller_show_level ? row.seller_class || null : null,
      level: row.seller_show_level && row.seller_level != null ? Number(row.seller_level) : null,
      contact: {
        discord: row.seller_discord || null,
        ign: row.seller_ign || null
      }
    };
    const actions = {
      canAccept: isSeller && ['pending', 'seen'].includes(status),
      canDecline: isSeller && ['pending', 'seen', 'accepted'].includes(status),
      canInvite: isSeller && status === 'accepted',
      canMarkDone: isSeller && ['accepted', 'invited'].includes(status) && !row.seller_done_at,
      canComplete: isBuyer && ['accepted', 'invited'].includes(status),
      canCancel: isBuyer && ['pending', 'seen', 'accepted', 'invited'].includes(status),
      canReview:
        isBuyer &&
        status === 'completed' &&
        !review &&
        row.completed_at != null &&
        ts <= Number(row.completed_at) + REVIEW_WINDOW,
      canEditReview:
        isBuyer &&
        Boolean(review && !review.removed) &&
        row.review_created_at != null &&
        ts <= Number(row.review_created_at) + REVIEW_WINDOW
    };
    return {
      id: row.id,
      code: row.code,
      status,
      summary: row.summary,
      game: row.game,
      league: row.league,
      listingId: row.listing_id,
      buyerCharacter,
      sellerCharacter,
      sellerDone: Boolean(row.seller_done_at),
      createdAt: row.created_at,
      seenAt: row.seen_at,
      acceptedAt: row.accepted_at,
      invitedAt: row.invited_at,
      sellerDoneAt: row.seller_done_at,
      completedAt: row.completed_at,
      closedAt: row.closed_at,
      expiresAt: row.expires_at,
      role: isSeller ? 'seller' : isBuyer ? 'buyer' : null,
      buyer,
      seller,
      review,
      actions
    };
  }

  async function fetchRequestRow(where, params) {
    return db
      .prepare(`${REQUEST_SELECT} WHERE ${where}`)
      .bind(...params)
      .first();
  }

  async function fetchRequestForUser(id, user) {
    const row = await fetchRequestRow('r.id = ?', [id]);
    if (!row) throw new HttpError(404, 'not_found', 'Request not found.');
    if (row.buyer_user_id !== user.id && row.seller_user_id !== user.id) {
      throw new HttpError(404, 'not_found', 'Request not found.');
    }
    return row;
  }

  async function requestWithActions(id, user) {
    const row = await fetchRequestForUser(id, user);
    return serializeRequest(row, user.id);
  }

  function isUuid(value) {
    return UUID_RE.test(String(value || ''));
  }

  function getIpHash(request) {
    const ip =
      request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-forwarded-for') ||
      'local';
    return ip.split(',')[0].trim();
  }

  async function generateRequestCode() {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const code = codeFromBytes(randomBytes(8));
      const existing = await db
        .prepare('SELECT 1 AS found FROM requests WHERE code = ?')
        .bind(code)
        .first();
      if (!existing) return code;
    }
    throw new HttpError(500, 'code_generation_failed', 'Could not create a request code.');
  }

  function listingFields(data) {
    return {
      detailsJson: JSON.stringify(data.details)
    };
  }

  async function handleHealth() {
    return jsonResponse({ ok: true, service: 'nyxih-services', version: SERVICE_VERSION, now: now() });
  }

  async function handleMeta() {
    return jsonResponse({
      ok: true,
      version: SERVICE_VERSION,
      ...publicMeta(),
      ttl: {
        presence: PRESENCE_TTL,
        pendingRequest: PENDING_REQUEST_TTL,
        activeRequest: ACTIVE_REQUEST_TTL,
        review: REVIEW_WINDOW,
        listing: LISTING_TTL
      },
      maxActiveListings: MAX_ACTIVE_LISTINGS
    });
  }

  async function handleLink(request) {
    const ip = getIpHash(request);
    const ipHash = (await sha256Hex(ip)).slice(0, 20);
    await hitRateLimit(`link:${ipHash}`, 30, 3600);
    const body = await readJson(request);
    const poeAccount = cleanAccount(body.poeAccount, { field: 'poeAccount' }) || null;
    // The in-game character is the one identity field every client can supply
    // from Client.txt; it is required. A display name is optional — omitted or
    // blank falls back to the character. Old clients that send both still work.
    const poeCharacter = cleanCharacter(body.poeCharacter, {
      field: 'poeCharacter',
      required: true
    });
    const displayName =
      cleanCharacter(body.displayName, { field: 'displayName' }) || poeCharacter;
    const contactDiscord = cleanContact(body.contactDiscord, { field: 'contactDiscord' });
    const contactIgn = cleanContact(body.contactIgn, { field: 'contactIgn', max: 32 });
    const region = cleanRegion(body.region, { fallback: null });
    const token = `nxs_${bytesToHex(randomBytes(32))}`;
    const tokenHash = await sha256Hex(token);
    const id = newId('usr');
    const ts = now();
    await db
      .prepare(
        `INSERT INTO users
          (id, created_at, updated_at, token_hash, poe_account, poe_character, display_name,
           contact_discord, contact_ign, region, show_level, banned_at, banned_reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NULL, NULL)`
      )
      .bind(
        id,
        ts,
        ts,
        tokenHash,
        poeAccount,
        poeCharacter,
        displayName,
        contactDiscord,
        contactIgn,
        region
      )
      .run();
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
    return jsonResponse(
      {
        ok: true,
        user: publicUser(user, { self: true }),
        token,
        note: 'Store this token securely in Nyxih. It is shown only once.'
      },
      201
    );
  }

  async function handleMe(request, method) {
    if (method === 'GET') {
      const user = await requireUser(request, { allowBanned: true });
      const presence = await loadPresence(user.id);
      return jsonResponse({
        ok: true,
        user: publicUser(user, { self: true }),
        presence: presence
          ? {
              game: presence.game || null,
              league: presence.league || null,
              character: presence.character_name || null,
              class: presence.class || null,
              level: presence.level == null ? null : Number(presence.level),
              inGame: Number(presence.in_game) === 1,
              afk: Number(presence.afk) === 1,
              accepting: Number(presence.accepting) === 1,
              updatedAt: presence.updated_at,
              expiresAt: presence.expires_at,
              fresh: Number(presence.expires_at) > now()
            }
          : null
      });
    }
    if (method === 'PATCH') {
      const user = await requireUser(request);
      const body = await readJson(request);
      const updates = [];
      const values = [];
      if ('displayName' in body) {
        // A supplied display name must stay non-empty; the bridge sends the
        // character as its fallback when the user clears the display name.
        updates.push('display_name = ?');
        values.push(cleanCharacter(body.displayName, { field: 'displayName', required: true }));
      }
      if ('poeCharacter' in body) {
        updates.push('poe_character = ?');
        values.push(cleanCharacter(body.poeCharacter, { field: 'poeCharacter' }) || null);
      }
      if ('contactDiscord' in body) {
        updates.push('contact_discord = ?');
        values.push(cleanContact(body.contactDiscord, { field: 'contactDiscord' }));
      }
      if ('contactIgn' in body) {
        updates.push('contact_ign = ?');
        values.push(cleanContact(body.contactIgn, { field: 'contactIgn', max: 32 }));
      }
      if ('region' in body) {
        updates.push('region = ?');
        values.push(cleanRegion(body.region, { fallback: null }));
      }
      if ('showLevel' in body) {
        updates.push('show_level = ?');
        values.push(body.showLevel ? 1 : 0);
      }
      if (!updates.length) return jsonResponse({ ok: true, user: publicUser(user, { self: true }) });
      updates.push('updated_at = ?');
      values.push(now(), user.id);
      await db
        .prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`)
        .bind(...values)
        .run();
      const next = await db.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
      return jsonResponse({ ok: true, user: publicUser(next, { self: true }) });
    }
    if (method === 'DELETE') {
      const user = await requireUser(request);
      await db
        .prepare('DELETE FROM rate_limits WHERE key IN (?, ?, ?, ?, ?)')
        .bind(
          `listing-create:${user.id}`,
          `listing-edit:${user.id}`,
          `request-create:${user.id}`,
          `review:${user.id}`,
          `report:${user.id}`
        )
        .run();
      await db.prepare('DELETE FROM reviews WHERE buyer_user_id = ? OR seller_user_id = ?').bind(user.id, user.id).run();
      await db.prepare('DELETE FROM requests WHERE buyer_user_id = ? OR seller_user_id = ?').bind(user.id, user.id).run();
      await db.prepare('DELETE FROM listings WHERE user_id = ?').bind(user.id).run();
      await db.prepare('DELETE FROM presence WHERE user_id = ?').bind(user.id).run();
      await db.prepare('DELETE FROM reports WHERE reporter_user_id = ?').bind(user.id).run();
      await db.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
      return jsonResponse({ ok: true, deleted: true });
    }
    throw new HttpError(405, 'method_not_allowed', 'Method not allowed.');
  }

  async function handlePresence(request) {
    const user = await requireUser(request);
    const body = await readJson(request);
    const inGame = Boolean(body.inGame);
    const game = cleanGame(body.game);
    const league = inGame
      ? cleanLeague(body.league)
      : body.league
        ? cleanLeague(body.league)
        : null;
    const character = inGame
      ? cleanCharacter(body.character, { field: 'character', required: true })
      : cleanCharacter(body.character, { field: 'character' }) || null;
    const characterClass = inGame
      ? cleanText(body.class, { field: 'class', max: 24 }) || null
      : cleanText(body.class, { field: 'class', max: 24 }) || null;
    let level = null;
    if (body.level != null && body.level !== '') {
      level = Number(body.level);
      if (!Number.isInteger(level) || level < 1 || level > 100) {
        throw new ValidationError('level must be an integer from 1 to 100', 'level');
      }
    }
    if (inGame && !level) throw new ValidationError('level is required while in game', 'level');
    const accepting = inGame && Boolean(body.accepting);
    const afk = inGame && Boolean(body.afk);
    let afkSince = null;
    if (afk) {
      const requested = Number(body.afkSince);
      const ts = now();
      afkSince =
        Number.isFinite(requested) && requested <= ts && requested >= ts - 86400
          ? Math.floor(requested)
          : ts;
    }
    const ts = now();
    const expiresAt = inGame ? ts + PRESENCE_TTL : ts;
    await db
      .prepare(
        `INSERT INTO presence
          (user_id, game, league, character_name, class, level, in_game, afk, afk_since,
           accepting, updated_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           game = excluded.game,
           league = COALESCE(excluded.league, presence.league),
           character_name = COALESCE(excluded.character_name, presence.character_name),
           class = COALESCE(excluded.class, presence.class),
           level = COALESCE(excluded.level, presence.level),
           in_game = excluded.in_game,
           afk = excluded.afk,
           afk_since = CASE
             WHEN excluded.afk = 1 AND presence.afk = 1 THEN presence.afk_since
             ELSE excluded.afk_since
           END,
           accepting = excluded.accepting,
           updated_at = excluded.updated_at,
           expires_at = excluded.expires_at`
      )
      .bind(
        user.id,
        game,
        league,
        character,
        characterClass,
        level,
        inGame ? 1 : 0,
        afk ? 1 : 0,
        afkSince,
        accepting ? 1 : 0,
        ts,
        expiresAt
      )
      .run();
    return jsonResponse({
      ok: true,
      now: ts,
      ttlSeconds: inGame ? PRESENCE_TTL : 0,
      online: inGame,
      accepting
    });
  }

  async function handleBoard(request) {
    const url = new URL(request.url);
    const game = url.searchParams.get('game')
      ? cleanGame(url.searchParams.get('game'))
      : null;
    const league = url.searchParams.get('league')
      ? cleanLeague(url.searchParams.get('league'))
      : null;
    const category = url.searchParams.get('category')
      ? cleanText(url.searchParams.get('category'), { field: 'category', max: 24 })
      : '';
    const subtype = url.searchParams.get('subtype')
      ? cleanText(url.searchParams.get('subtype'), { field: 'subtype', max: 24 })
      : '';
    if (category) categoryMeta(category, subtype || (category === 'carries' ? '' : null));
    if (subtype && !category) throw new ValidationError('subtype requires category', 'subtype');
    const region = url.searchParams.get('region')
      ? cleanRegion(url.searchParams.get('region'))
      : null;
    const availableOnly = ['0', 'false', 'no'].includes(
      String(url.searchParams.get('available') ?? '1').toLowerCase()
    )
      ? false
      : true;
    const limitRaw = Number(url.searchParams.get('limit') || 30);
    const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, Math.floor(limitRaw))) : 30;
    const offsetRaw = Number(url.searchParams.get('offset') || 0);
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.floor(offsetRaw)) : 0;
    const q = cleanText(url.searchParams.get('q') || '', { field: 'q', max: 60 });
    const ts = now();
    const clauses = ["l.status = 'open'", 'l.expires_at > ?', 'u.banned_at IS NULL'];
    const params = [ts];
    if (game) {
      clauses.push('l.game = ?');
      params.push(game);
    }
    if (league) {
      clauses.push('l.league = ?');
      params.push(league);
    }
    if (category) {
      clauses.push('l.category = ?');
      params.push(category);
    }
    if (subtype) {
      clauses.push('l.subtype = ?');
      params.push(subtype);
    }
    if (region) {
      clauses.push("COALESCE(l.region, u.region, 'OTHER') = ?");
      params.push(region);
    }
    if (q) {
      clauses.push('(l.title LIKE ? OR l.description LIKE ? OR l.details_json LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    const rows = await db
      .prepare(`${LISTING_SELECT} WHERE ${clauses.join(' AND ')} ORDER BY l.bumped_at DESC LIMIT 500`)
      .bind(...params)
      .all();
    const statsMap = await loadSellerStats((rows.results || []).map((row) => row.user_id));
    let listings = (rows.results || []).map((row) =>
      serializeListing(row, statsMap.get(row.user_id) || emptyStats(), ts)
    );
    if (availableOnly) listings = listings.filter((listing) => listing.seller.available);
    listings.sort(
      (a, b) =>
        Number(b.seller.available) - Number(a.seller.available) ||
        Number(b.bumpedAt) - Number(a.bumpedAt)
    );
    const total = listings.length;
    const page = listings.slice(offset, offset + limit);
    return jsonResponse(
      {
        ok: true,
        now: ts,
        listings: page,
        total,
        offset,
        limit,
        nextOffset: offset + page.length < total ? offset + page.length : null
      },
      200,
      { 'cache-control': 'public, max-age=10' }
    );
  }

  async function handleCreateListing(request) {
    const user = await requireUser(request);
    await hitRateLimit(`listing-create:${user.id}`, 20, 3600);
    const body = await readJson(request);
    const data = validateListingInput(body, user);
    const ts = now();
    const active = await db
      .prepare(
        "SELECT COUNT(*) AS count FROM listings WHERE user_id = ? AND status = 'open' AND expires_at > ?"
      )
      .bind(user.id, ts)
      .first();
    if (Number(active?.count || 0) >= MAX_ACTIVE_LISTINGS) {
      throw new HttpError(
        409,
        'listing_limit',
        `You can have at most ${MAX_ACTIVE_LISTINGS} active listings.`
      );
    }
    const id = newId('lst');
    const { detailsJson } = listingFields(data);
    await db
      .prepare(
        `INSERT INTO listings
          (id, user_id, game, league, category, subtype, title, description,
           price_amount, price_currency, region, status, details_json,
           created_at, updated_at, bumped_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        user.id,
        data.game,
        data.league,
        data.category,
        data.subtype,
        data.title,
        data.description,
        data.priceAmount,
        data.priceCurrency,
        data.region,
        detailsJson,
        ts,
        ts,
        ts,
        ts + LISTING_TTL
      )
      .run();
    return jsonResponse({ ok: true, listing: await fetchListingPublic(id) }, 201);
  }

  async function handleListingsMine(request) {
    const user = await requireUser(request);
    const rows = await db
      .prepare(`${LISTING_SELECT} WHERE l.user_id = ? ORDER BY l.created_at DESC LIMIT 100`)
      .bind(user.id)
      .all();
    const statsMap = await loadSellerStats([user.id]);
    const listings = (rows.results || []).map((row) => {
      const listing = serializeListing(row, statsMap.get(row.user_id) || emptyStats());
      if (['open', 'paused'].includes(listing.status) && listing.expiresAt <= now()) {
        listing.status = 'expired';
      }
      return listing;
    });
    return jsonResponse({ ok: true, listings });
  }

  async function handleListingUpdate(request, method) {
    const url = new URL(request.url);
    const match = /^\/listings\/([^/]+)$/.exec(url.pathname.replace(/\/+$/, ''));
    if (!match) throw new HttpError(404, 'not_found', 'Not found.');
    const id = match[1];
    const user = await requireUser(request);
    const row = await db.prepare('SELECT * FROM listings WHERE id = ?').bind(id).first();
    if (!row) throw new HttpError(404, 'not_found', 'Listing not found.');
    if (row.user_id !== user.id) throw new HttpError(403, 'forbidden', 'Not your listing.');
    const ts = now();
    if (method === 'PATCH') {
      await hitRateLimit(`listing-edit:${user.id}`, 120, 3600);
      if (row.status === 'removed') {
        throw new HttpError(409, 'listing_removed', 'This listing was removed.');
      }
      const body = await readJson(request);
      const data = validateListingInput(body, user);
      const { detailsJson } = listingFields(data);
      await db
        .prepare(
          `UPDATE listings SET game = ?, league = ?, category = ?, subtype = ?, title = ?,
             description = ?, price_amount = ?, price_currency = ?, region = ?,
             details_json = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(
          data.game,
          data.league,
          data.category,
          data.subtype,
          data.title,
          data.description,
          data.priceAmount,
          data.priceCurrency,
          data.region,
          detailsJson,
          ts,
          id
        )
        .run();
      return jsonResponse({ ok: true, listing: await fetchListingPublic(id) });
    }
    if (method === 'DELETE') {
      await db
        .prepare("UPDATE listings SET status = 'removed', removed_at = ?, updated_at = ? WHERE id = ?")
        .bind(ts, ts, id)
        .run();
      await db
        .prepare(
          `UPDATE requests SET status = 'cancelled', closed_at = ?, expires_at = ?
           WHERE listing_id = ? AND status IN ('pending','seen','accepted','invited')`
        )
        .bind(ts, ts, id)
        .run();
      return jsonResponse({ ok: true, deleted: true });
    }
    throw new HttpError(405, 'method_not_allowed', 'Method not allowed.');
  }

  async function handleBump(request, id) {
    const user = await requireUser(request);
    const row = await db.prepare('SELECT * FROM listings WHERE id = ?').bind(id).first();
    if (!row) throw new HttpError(404, 'not_found', 'Listing not found.');
    if (row.user_id !== user.id) throw new HttpError(403, 'forbidden', 'Not your listing.');
    const ts = now();
    if (row.status !== 'open') throw new HttpError(409, 'listing_not_open', 'Listing is not open.');
    if (row.expires_at <= ts) throw new HttpError(409, 'listing_expired', 'Listing has expired.');
    if (ts - Number(row.bumped_at) < BUMP_COOLDOWN) {
      throw new HttpError(429, 'bump_cooldown', 'You can bump a listing once per hour.');
    }
    await db
      .prepare('UPDATE listings SET bumped_at = ?, expires_at = ?, updated_at = ? WHERE id = ?')
      .bind(ts, ts + LISTING_TTL, ts, id)
      .run();
    return jsonResponse({ ok: true, listing: await fetchListingPublic(id) });
  }

  /**
   * Seller-only pause/resume. A paused listing leaves the board (the feed only
   * reads `open` rows) and rejects new requests, but keeps its details and
   * expiry clock. Removed or expired listings cannot be paused/resumed; a
   * paused listing that runs past its expires_at is expired, not resumable.
   * Repeating pause/resume for the state the listing is already in is a no-op
   * so the desktop bridge can call it optimistically.
   */
  async function handleListingPauseResume(request, id, action) {
    const user = await requireUser(request);
    const row = await db.prepare('SELECT * FROM listings WHERE id = ?').bind(id).first();
    if (!row) throw new HttpError(404, 'not_found', 'Listing not found.');
    if (row.user_id !== user.id) throw new HttpError(403, 'forbidden', 'Not your listing.');
    const ts = now();
    if (row.status === 'removed') {
      throw new HttpError(409, 'listing_removed', 'This listing was removed.');
    }
    const expired = row.status === 'expired' || Number(row.expires_at) <= ts;
    if (expired) {
      if (row.status !== 'expired') {
        await db
          .prepare(
            "UPDATE listings SET status = 'expired', updated_at = ? WHERE id = ? AND status IN ('open','paused')"
          )
          .bind(ts, id)
          .run();
      }
      throw new HttpError(409, 'listing_expired', 'Listing has expired.');
    }
    const target = action === 'pause' ? 'paused' : 'open';
    if (row.status !== target) {
      await db
        .prepare('UPDATE listings SET status = ?, updated_at = ? WHERE id = ?')
        .bind(target, ts, id)
        .run();
    }
    return jsonResponse({ ok: true, listing: await fetchListingPublic(id) });
  }

  async function handleCreateRequest(request, listingId) {
    const buyer = await requireUser(request);
    await hitRateLimit(`request-create:${buyer.id}`, 30, 3600);
    const listing = await db.prepare('SELECT * FROM listings WHERE id = ?').bind(listingId).first();
    if (!listing) throw new HttpError(404, 'not_found', 'Listing not found.');
    const ts = now();
    if (listing.status !== 'open' || listing.expires_at <= ts) {
      throw new HttpError(409, 'listing_unavailable', 'This listing is no longer available.');
    }
    if (listing.user_id === buyer.id) {
      throw new HttpError(409, 'own_listing', 'You cannot request your own listing.');
    }
    const buyerPresence = await loadPresence(buyer.id);
    const buyerFresh =
      buyerPresence &&
      Number(buyerPresence.expires_at) > ts &&
      Number(buyerPresence.in_game) === 1 &&
      buyerPresence.character_name &&
      buyerPresence.game === listing.game &&
      buyerPresence.league === listing.league;
    if (!buyerFresh) {
      throw new HttpError(
        409,
        'buyer_not_in_game',
        'You need to be in game (same league) with Nyxih running to send a service request.'
      );
    }
    const sellerPresence = await loadPresence(listing.user_id);
    const seller = await db.prepare('SELECT * FROM users WHERE id = ?').bind(listing.user_id).first();
    if (!seller || seller.banned_at) {
      throw new HttpError(409, 'seller_unavailable', 'This seller is unavailable.');
    }
    const sellerFresh =
      sellerPresence &&
      Number(sellerPresence.expires_at) > ts &&
      Number(sellerPresence.in_game) === 1 &&
      Number(sellerPresence.afk) === 0 &&
      Number(sellerPresence.accepting) === 1 &&
      sellerPresence.game === listing.game &&
      sellerPresence.league === listing.league &&
      sellerPresence.character_name;
    if (!sellerFresh) {
      throw new HttpError(
        409,
        'seller_unavailable',
        'The seller is offline, AFK or not accepting services right now.'
      );
    }
    const active = await db
      .prepare(
        `SELECT id, code, status, expires_at FROM requests
         WHERE buyer_user_id = ? AND listing_id = ?
           AND status IN ('pending','seen','accepted','invited')
         ORDER BY created_at DESC LIMIT 1`
      )
      .bind(buyer.id, listing.id)
      .first();
    if (active && Number(active.expires_at) > ts) {
      throw new HttpError(
        409,
        'already_requested',
        `You already have an active request for this listing (${active.code}).`
      );
    }
    const last = await db
      .prepare('SELECT created_at FROM requests WHERE buyer_user_id = ? ORDER BY created_at DESC LIMIT 1')
      .bind(buyer.id)
      .first();
    if (last && ts - Number(last.created_at) < 10) {
      throw new HttpError(429, 'request_cooldown', 'Wait a few seconds before sending another request.');
    }
    const details = safeDetails(listing);
    const summary = listingSummary(listing, details);
    const code = await generateRequestCode();
    const id = newId('req');
    const buyerCharacter = buyerPresence.character_name;
    const sellerCharacter = sellerPresence.character_name;
    await db
      .prepare(
        `INSERT INTO requests
          (id, code, buyer_user_id, seller_user_id, listing_id, buyer_character, seller_character,
           game, league, summary, status, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .bind(
        id,
        code,
        buyer.id,
        listing.user_id,
        listing.id,
        buyerCharacter,
        sellerCharacter,
        listing.game,
        listing.league,
        summary,
        ts,
        ts + PENDING_REQUEST_TTL
      )
      .run();
    const row = await fetchRequestForUser(id, buyer);
    return jsonResponse(
      {
        ok: true,
        request: serializeRequest(row, buyer.id),
        whisperText: whisperText(summary),
        sellerCharacter,
        buyerCharacter
      },
      201
    );
  }

  async function handleRequestsMine(request) {
    const user = await requireUser(request);
    const url = new URL(request.url);
    const role = url.searchParams.get('role');
    const statusFilter = url.searchParams.get('status');
    const clauses = [];
    const params = [];
    if (role === 'buyer') {
      clauses.push('r.buyer_user_id = ?');
      params.push(user.id);
    } else if (role === 'seller') {
      clauses.push('r.seller_user_id = ?');
      params.push(user.id);
    } else {
      clauses.push('(r.buyer_user_id = ? OR r.seller_user_id = ?)');
      params.push(user.id, user.id);
    }
    const rows = await db
      .prepare(
        `${REQUEST_SELECT} WHERE ${clauses.join(' AND ')}
         ORDER BY r.created_at DESC LIMIT 100`
      )
      .bind(...params)
      .all();
    const ts = now();
    let requests = (rows.results || []).map((row) => serializeRequest(row, user.id, ts));
    if (statusFilter === 'active') {
      requests = requests.filter((item) => ACTIVE_REQUEST_STATUSES.includes(item.status));
    } else if (statusFilter && statusFilter !== 'all') {
      requests = requests.filter((item) => item.status === statusFilter);
    }
    return jsonResponse({ ok: true, requests });
  }

  async function handleIncomingRequests(request) {
    const user = await requireUser(request);
    const rows = await db
      .prepare(
        `${REQUEST_SELECT}
         WHERE r.seller_user_id = ? AND r.status IN ('pending','seen','accepted','invited')
         ORDER BY r.created_at DESC LIMIT 30`
      )
      .bind(user.id)
      .all();
    const ts = now();
    const requests = (rows.results || [])
      .filter((row) => Number(row.expires_at) > ts)
      .map((row) => serializeRequest(row, user.id, ts));
    return jsonResponse({ ok: true, requests });
  }

  async function handleRequestByCode(request, codeRaw) {
    const user = await requireUser(request);
    const code = String(codeRaw || '').trim().toUpperCase();
    if (!/^NX-[A-Z0-9]{8}$/.test(code)) throw new HttpError(404, 'not_found', 'Request not found.');
    const row = await fetchRequestRow('r.code = ?', [code]);
    if (!row || (row.buyer_user_id !== user.id && row.seller_user_id !== user.id)) {
      throw new HttpError(404, 'not_found', 'Request not found.');
    }
    const status = effectiveRequestStatus(row);
    if (row.seller_user_id === user.id && row.status === 'pending' && status !== 'expired') {
      const ts = now();
      await db
        .prepare("UPDATE requests SET status = 'seen', seen_at = ? WHERE id = ? AND status = 'pending'")
        .bind(ts, row.id)
        .run();
      row.status = 'seen';
      row.seen_at = row.seen_at || ts;
    }
    return jsonResponse({ ok: true, request: serializeRequest(row, user.id) });
  }

  async function handleRequestAction(request, id, action) {
    const user = await requireUser(request);
    if (action === 'review') return handleReviewCreate(request, id, user);
    const row = await fetchRequestForUser(id, user);
    const ts = now();
    await expireStaleRequest(row);
    const isBuyer = row.buyer_user_id === user.id;
    const isSeller = row.seller_user_id === user.id;
    const fail = (status, code, message) => {
      throw new HttpError(status, code, message);
    };
    const finish = async (extra = {}) => {
      const fresh = await fetchRequestForUser(id, user);
      return jsonResponse({ ok: true, request: serializeRequest(fresh, user.id), ...extra });
    };

    if (action === 'seen') {
      if (!isSeller) fail(403, 'forbidden', 'Only the seller can mark a request seen.');
      if (row.status === 'pending' && effectiveRequestStatus(row) !== 'expired') {
        await db
          .prepare("UPDATE requests SET status = 'seen', seen_at = ? WHERE id = ? AND status = 'pending'")
          .bind(ts, row.id)
          .run();
      }
      return finish();
    }

    if (action === 'accept') {
      if (!isSeller) fail(403, 'forbidden', 'Only the seller can accept a request.');
      if (['accepted', 'invited'].includes(row.status)) {
        return finish({ replyWhisper: replyWhisperText(row.code, 'accepted') });
      }
      if (!['pending', 'seen'].includes(row.status)) {
        fail(409, 'invalid_state', `Cannot accept a ${row.status} request.`);
      }
      await db
        .prepare(
          `UPDATE requests SET status = 'accepted', accepted_at = ?, expires_at = ?
           WHERE id = ? AND status IN ('pending','seen')`
        )
        .bind(ts, ts + ACTIVE_REQUEST_TTL, row.id)
        .run();
      return finish({ replyWhisper: replyWhisperText(row.code, 'accepted') });
    }

    if (action === 'decline') {
      if (!isSeller) fail(403, 'forbidden', 'Only the seller can decline a request.');
      if (row.status === 'declined') {
        return finish({ replyWhisper: replyWhisperText(row.code, 'declined') });
      }
      if (!['pending', 'seen', 'accepted'].includes(row.status)) {
        fail(409, 'invalid_state', `Cannot decline a ${row.status} request.`);
      }
      await db
        .prepare(
          `UPDATE requests SET status = 'declined', closed_at = ?, expires_at = ?
           WHERE id = ? AND status IN ('pending','seen','accepted')`
        )
        .bind(ts, ts, row.id)
        .run();
      return finish({ replyWhisper: replyWhisperText(row.code, 'declined') });
    }

    if (action === 'invite') {
      if (!isSeller) fail(403, 'forbidden', 'Only the seller can invite the buyer.');
      if (row.status === 'invited') {
        return finish({ inviteCommand: inviteCommand(row.buyer_character) });
      }
      if (row.status === 'completed') {
        fail(409, 'invalid_state', 'This request is already completed.');
      }
      if (row.status !== 'accepted') {
        fail(409, 'invalid_state', 'Accept the request before inviting the buyer.');
      }
      await db
        .prepare(
          `UPDATE requests SET status = 'invited', invited_at = ?, expires_at = ?
           WHERE id = ? AND status = 'accepted'`
        )
        .bind(ts, ts + ACTIVE_REQUEST_TTL, row.id)
        .run();
      return finish({ inviteCommand: inviteCommand(row.buyer_character) });
    }

    if (action === 'done') {
      if (!isSeller) fail(403, 'forbidden', 'Only the seller can mark a request done.');
      if (!['accepted', 'invited'].includes(row.status)) {
        fail(409, 'invalid_state', 'Only accepted/invited requests can be marked done.');
      }
      if (!row.seller_done_at) {
        await db
          .prepare('UPDATE requests SET seller_done_at = ? WHERE id = ?')
          .bind(ts, row.id)
          .run();
      }
      return finish();
    }

    if (action === 'complete') {
      if (!isBuyer) fail(403, 'forbidden', 'Only the buyer can confirm the service was received.');
      if (row.status === 'completed') return finish();
      if (!['accepted', 'invited'].includes(row.status)) {
        fail(409, 'invalid_state', 'Only accepted/invited requests can be completed.');
      }
      await db
        .prepare(
          `UPDATE requests SET status = 'completed', completed_at = ?, expires_at = ?
           WHERE id = ? AND status IN ('accepted','invited')`
        )
        .bind(ts, ts + REVIEW_WINDOW, row.id)
        .run();
      return finish();
    }

    if (action === 'cancel') {
      if (!isBuyer) fail(403, 'forbidden', 'Only the buyer can cancel a request.');
      if (row.status === 'cancelled') return finish();
      if (!ACTIVE_REQUEST_STATUSES.includes(row.status)) {
        fail(409, 'invalid_state', `Cannot cancel a ${row.status} request.`);
      }
      await db
        .prepare(
          `UPDATE requests SET status = 'cancelled', closed_at = ?, expires_at = ?
           WHERE id = ? AND status IN ('pending','seen','accepted','invited')`
        )
        .bind(ts, ts, row.id)
        .run();
      return finish();
    }

    throw new HttpError(404, 'not_found', 'Unknown request action.');
  }

  async function handleReviewCreate(request, requestId, user = null) {
    const buyer = user || (await requireUser(request));
    await hitRateLimit(`review:${buyer.id}`, 30, 3600);
    const body = await readJson(request);
    const row = await fetchRequestRow('r.id = ?', [requestId]);
    if (!row) throw new HttpError(404, 'not_found', 'Request not found.');
    if (row.buyer_user_id !== buyer.id) {
      throw new HttpError(403, 'forbidden', 'Only the buyer can review this service.');
    }
    const ts = now();
    if (effectiveRequestStatus(row, ts) !== 'completed') {
      throw new HttpError(409, 'not_completed', 'Only completed requests can be reviewed.');
    }
    if (row.completed_at == null || ts > Number(row.completed_at) + REVIEW_WINDOW) {
      throw new HttpError(409, 'review_window_closed', 'The review window for this request has closed.');
    }
    if (row.review_id) {
      throw new HttpError(409, 'already_reviewed', 'This request already has a review.');
    }
    const value = Number(body.value);
    if (value !== 1 && value !== -1) {
      throw new ValidationError('Review value must be 1 or -1', 'value');
    }
    const reviewBody = cleanText(body.body || '', {
      field: 'body',
      max: 200,
      multiline: true
    });
    const id = newId('rev');
    await db
      .prepare(
        `INSERT INTO reviews
          (id, request_id, buyer_user_id, seller_user_id, listing_id, value, body, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(id, row.id, buyer.id, row.seller_user_id, row.listing_id, value, reviewBody, ts)
      .run();
    const fresh = await fetchRequestForUser(row.id, buyer);
    const stats = await loadSellerStats([row.seller_user_id]);
    return jsonResponse(
      {
        ok: true,
        request: serializeRequest(fresh, buyer.id),
        sellerReviews: stats.get(row.seller_user_id) || emptyStats()
      },
      201
    );
  }

  async function handleReviewUpdate(request, id, method) {
    const user = await requireUser(request);
    const row = await db.prepare('SELECT * FROM reviews WHERE id = ?').bind(id).first();
    if (!row) throw new HttpError(404, 'not_found', 'Review not found.');
    if (row.buyer_user_id !== user.id) throw new HttpError(403, 'forbidden', 'Not your review.');
    if (row.removed_at) throw new HttpError(404, 'not_found', 'Review not found.');
    const ts = now();
    if (ts > Number(row.created_at) + REVIEW_WINDOW) {
      throw new HttpError(409, 'review_window_closed', 'The review edit window has closed.');
    }
    if (method === 'DELETE') {
      await db
        .prepare("UPDATE reviews SET removed_at = ?, removed_by = 'author', remove_reason = 'author', updated_at = ? WHERE id = ?")
        .bind(ts, ts, id)
        .run();
      return jsonResponse({ ok: true, deleted: true });
    }
    const body = await readJson(request);
    const nextValue = 'value' in body ? Number(body.value) : Number(row.value);
    if (nextValue !== 1 && nextValue !== -1) {
      throw new ValidationError('Review value must be 1 or -1', 'value');
    }
    const nextBody =
      'body' in body
        ? cleanText(body.body || '', { field: 'body', max: 200, multiline: true })
        : row.body || '';
    await db
      .prepare('UPDATE reviews SET value = ?, body = ?, updated_at = ? WHERE id = ?')
      .bind(nextValue, nextBody, ts, id)
      .run();
    const fresh = await fetchRequestRow('r.id = ?', [row.request_id]);
    const stats = await loadSellerStats([row.seller_user_id]);
    return jsonResponse({
      ok: true,
      request: serializeRequest(fresh, user.id),
      sellerReviews: stats.get(row.seller_user_id) || emptyStats()
    });
  }

  async function handleSellerReviews(request, sellerId) {
    const url = new URL(request.url);
    const limitRaw = Number(url.searchParams.get('limit') || 20);
    const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, Math.floor(limitRaw))) : 20;
    const seller = await db.prepare('SELECT id, display_name FROM users WHERE id = ?').bind(sellerId).first();
    if (!seller) throw new HttpError(404, 'not_found', 'Seller not found.');
    const rows = await db
      .prepare(
        `SELECT rv.*, r.buyer_character, r.summary
         FROM reviews rv LEFT JOIN requests r ON r.id = rv.request_id
         WHERE rv.seller_user_id = ? AND rv.removed_at IS NULL
         ORDER BY rv.created_at DESC LIMIT ?`
      )
      .bind(sellerId, limit)
      .all();
    const stats = await loadSellerStats([sellerId]);
    return jsonResponse({
      ok: true,
      seller: { id: seller.id, displayName: seller.display_name },
      summary: stats.get(sellerId) || emptyStats(),
      reviews: (rows.results || []).map((row) => ({
        id: row.id,
        requestId: row.request_id,
        value: Number(row.value),
        body: row.body || '',
        createdAt: row.created_at,
        updatedAt: row.updated_at || row.created_at,
        buyerCharacter: row.buyer_character || null,
        summary: row.summary || ''
      }))
    });
  }

  async function handleReport(request) {
    const user = await requireUser(request);
    await hitRateLimit(`report:${user.id}`, 20, 3600);
    const body = await readJson(request);
    const targetType = String(body.targetType || '').trim();
    if (!['listing', 'user', 'review', 'request'].includes(targetType)) {
      throw new ValidationError('targetType is invalid', 'targetType');
    }
    const targetId = String(body.targetId || '').trim();
    if (!isUuid(targetId)) throw new ValidationError('targetId is invalid', 'targetId');
    const reason = String(body.reason || '').trim();
    const reasons = ['scam', 'banned_service', 'abusive', 'abusive_review', 'spam', 'fake_listing', 'other'];
    if (!reasons.includes(reason)) throw new ValidationError('reason is invalid', 'reason');
    const note = cleanText(body.note || '', { field: 'note', max: 300, multiline: true });
    let found = null;
    if (targetType === 'listing') {
      found = await db.prepare('SELECT id FROM listings WHERE id = ?').bind(targetId).first();
    } else if (targetType === 'user') {
      found = await db.prepare('SELECT id FROM users WHERE id = ?').bind(targetId).first();
    } else if (targetType === 'review') {
      found = await db.prepare('SELECT id FROM reviews WHERE id = ?').bind(targetId).first();
    } else {
      found = await db.prepare('SELECT id FROM requests WHERE id = ?').bind(targetId).first();
    }
    if (!found) throw new HttpError(404, 'not_found', 'Report target not found.');
    const id = newId('rpt');
    await db
      .prepare(
        `INSERT INTO reports (id, target_type, target_id, reporter_user_id, reason, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(id, targetType, targetId, user.id, reason, note || null, now())
      .run();
    return jsonResponse({ ok: true, id }, 201);
  }

  async function adminRequired(request) {
    if (!adminToken) throw new HttpError(404, 'not_found', 'Not found.');
    const token = bearerToken(request);
    if (!token || token !== adminToken) {
      throw new HttpError(403, 'forbidden', 'Admin token required.');
    }
  }

  async function logModAction(targetType, targetId, action, note) {
    await db
      .prepare(
        `INSERT INTO mod_actions (id, mod_id, target_type, target_id, action, note, created_at)
         VALUES (?, 'admin', ?, ?, ?, ?, ?)`
      )
      .bind(newId('mod'), targetType, targetId, action, note || null, now())
      .run();
  }

  async function handleAdmin(request, method) {
    await adminRequired(request);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');
    if (method === 'GET' && path === '/admin/reports') {
      const status = url.searchParams.get('status') || 'open';
      const rows =
        status === 'all'
          ? await db.prepare('SELECT * FROM reports ORDER BY created_at DESC LIMIT 100').all()
          : await db
              .prepare('SELECT * FROM reports WHERE resolved_at IS NULL ORDER BY created_at DESC LIMIT 100')
              .all();
      return jsonResponse({
        ok: true,
        reports: (rows.results || []).map((row) => ({
          id: row.id,
          targetType: row.target_type,
          targetId: row.target_id,
          reporterUserId: row.reporter_user_id,
          reason: row.reason,
          note: row.note || '',
          createdAt: row.created_at,
          resolvedAt: row.resolved_at,
          resolvedBy: row.resolved_by,
          action: row.action
        }))
      });
    }
    let match = /^\/admin\/reports\/([^/]+)\/resolve$/.exec(path);
    if (method === 'POST' && match) {
      const ts = now();
      const body = await readJson(request);
      const action = String(body.action || 'dismissed');
      if (!['dismissed', 'removed', 'warned', 'banned'].includes(action)) {
        throw new ValidationError('action is invalid', 'action');
      }
      const note = cleanText(body.note || '', { field: 'note', max: 300, multiline: true });
      await db
        .prepare('UPDATE reports SET resolved_at = ?, resolved_by = ?, action = ? WHERE id = ?')
        .bind(ts, 'admin', action, match[1])
        .run();
      await logModAction('report', match[1], `resolved:${action}`, note);
      return jsonResponse({ ok: true });
    }
    match = /^\/admin\/users\/([^/]+)\/ban$/.exec(path);
    if (method === 'POST' && match) {
      const body = await readJson(request);
      const banned = body.banned !== false;
      const reason = cleanText(body.reason || (banned ? 'Banned from Services.' : ''), {
        field: 'reason',
        max: 200
      });
      const user = await db.prepare('SELECT id FROM users WHERE id = ?').bind(match[1]).first();
      if (!user) throw new HttpError(404, 'not_found', 'User not found.');
      const ts = now();
      await db
        .prepare('UPDATE users SET banned_at = ?, banned_reason = ?, updated_at = ? WHERE id = ?')
        .bind(banned ? ts : null, banned ? reason : null, ts, match[1])
        .run();
      if (banned) {
        await db
          .prepare(
            `UPDATE requests SET status = 'cancelled', closed_at = ?, expires_at = ?
             WHERE (buyer_user_id = ? OR seller_user_id = ?) AND status IN ('pending','seen','accepted','invited')`
          )
          .bind(ts, ts, match[1], match[1])
          .run();
      }
      await logModAction('user', match[1], banned ? 'banned' : 'unbanned', reason);
      return jsonResponse({ ok: true, banned });
    }
    match = /^\/admin\/listings\/([^/]+)\/remove$/.exec(path);
    if (method === 'POST' && match) {
      const listing = await db.prepare('SELECT id FROM listings WHERE id = ?').bind(match[1]).first();
      if (!listing) throw new HttpError(404, 'not_found', 'Listing not found.');
      const ts = now();
      await db
        .prepare("UPDATE listings SET status = 'removed', removed_at = ?, updated_at = ? WHERE id = ?")
        .bind(ts, ts, match[1])
        .run();
      await db
        .prepare(
          `UPDATE requests SET status = 'cancelled', closed_at = ?, expires_at = ?
           WHERE listing_id = ? AND status IN ('pending','seen','accepted','invited')`
        )
        .bind(ts, ts, match[1])
        .run();
      await logModAction('listing', match[1], 'removed', '');
      return jsonResponse({ ok: true });
    }
    match = /^\/admin\/reviews\/([^/]+)\/remove$/.exec(path);
    if (method === 'POST' && match) {
      const body = await readJson(request);
      const reason = cleanText(body.reason || 'Removed by moderator.', {
        field: 'reason',
        max: 200
      });
      const review = await db.prepare('SELECT id FROM reviews WHERE id = ?').bind(match[1]).first();
      if (!review) throw new HttpError(404, 'not_found', 'Review not found.');
      await db
        .prepare(
          "UPDATE reviews SET removed_at = ?, removed_by = 'admin', remove_reason = ?, updated_at = ? WHERE id = ?"
        )
        .bind(now(), reason, now(), match[1])
        .run();
      await logModAction('review', match[1], 'removed', reason);
      return jsonResponse({ ok: true });
    }
    throw new HttpError(404, 'not_found', 'Not found.');
  }

  async function route(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();
    if (method === 'OPTIONS') return new Response(null, { status: 204 });
    if (method === 'GET' && path === '/health') return handleHealth();
    if (method === 'GET' && path === '/meta') return handleMeta();
    if (method === 'POST' && path === '/auth/link') return handleLink(request);
    if (path === '/me') return handleMe(request, method);
    if (method === 'GET' && path === '/me/listings') return handleListingsMine(request);
    if (method === 'POST' && path === '/presence') return handlePresence(request);
    if (method === 'GET' && path === '/board') return handleBoard(request);
    if (method === 'POST' && path === '/listings') return handleCreateListing(request);
    if (method === 'PATCH' || method === 'DELETE') {
      if (/^\/listings\/[^/]+$/.test(path)) return handleListingUpdate(request, method);
    }
    let match = /^\/listings\/([^/]+)\/bump$/.exec(path);
    if (method === 'POST' && match) return handleBump(request, match[1]);
    match = /^\/listings\/([^/]+)\/(pause|resume)$/.exec(path);
    if (method === 'POST' && match) return handleListingPauseResume(request, match[1], match[2]);
    match = /^\/listings\/([^/]+)\/request$/.exec(path);
    if (method === 'POST' && match) return handleCreateRequest(request, match[1]);
    if (method === 'GET' && path === '/requests/mine') return handleRequestsMine(request);
    if (method === 'GET' && path === '/requests/incoming') return handleIncomingRequests(request);
    match = /^\/requests\/code\/([^/]+)$/.exec(path);
    if (method === 'GET' && match) return handleRequestByCode(request, match[1]);
    match = /^\/requests\/([^/]+)$/.exec(path);
    if (method === 'GET' && match) {
      const user = await requireUser(request);
      const row = await fetchRequestForUser(match[1], user);
      return jsonResponse({ ok: true, request: serializeRequest(row, user.id) });
    }
    match = /^\/requests\/([^/]+)\/(seen|accept|decline|invite|done|complete|cancel|review)$/.exec(path);
    if (method === 'POST' && match) return handleRequestAction(request, match[1], match[2]);
    match = /^\/reviews\/([^/]+)$/.exec(path);
    if ((method === 'PATCH' || method === 'DELETE') && match) {
      return handleReviewUpdate(request, match[1], method);
    }
    match = /^\/sellers\/([^/]+)\/reviews$/.exec(path);
    if (method === 'GET' && match) return handleSellerReviews(request, match[1]);
    if (method === 'POST' && path === '/reports') return handleReport(request);
    if (path === '/admin' || path.startsWith('/admin/')) return handleAdmin(request, method);
    throw new HttpError(404, 'not_found', 'Not found.');
  }

  async function fetch(request) {
    try {
      return await route(request);
    } catch (error) {
      const httpError = safeError(error);
      if (httpError) return errorResponse(httpError);
      console.error('[nyxih-services] unhandled error', error);
      return errorResponse(new HttpError(500, 'internal_error', 'Something went wrong.'));
    }
  }

  return { fetch };
}
