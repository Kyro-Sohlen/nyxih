#!/usr/bin/env node
/**
 * Nyxih Services — online two-identity smoke check.
 *
 * Runs the full listing/request lifecycle against a deployed (or local) Nyxih
 * Services backend:
 *
 *   health/meta → link requires a character → link seller (explicit display
 *   name) + buyer (no display name → character fallback) → heartbeats → listing → board
 *   → pause/resume → prepare request (code-free whisper) → seller code lookup
 *   → accept → invite → done → buyer complete → review → report
 *   → DELETE /me for both identities → confirm the board is clean again.
 *
 * Usage:
 *   node scripts/services-online-check.mjs [baseUrl]
 *   NYXIH_SERVICES_BASE_URL=http://127.0.0.1:8787 node scripts/services-online-check.mjs
 *
 * Base URL resolution: positional argument, then NYXIH_SERVICES_BASE_URL. With
 * neither set, it tries https://services.nyxih.com and falls back to the
 * workers.dev host when the custom domain does not resolve/reach (the dev
 * machine's system resolver can cache NXDOMAIN for a while).
 *
 * Safety:
 *   - Service tokens live only in memory and are never printed.
 *   - Both temporary identities are deleted in a finally-style cleanup, even
 *     when a step fails, so the board and D1 are left without test data.
 *   - No admin token, PoE cookie or game input is involved.
 */
import { randomBytes } from 'node:crypto';
import { parseRequestCode } from '../services/src/domain.js';

const CUSTOM_DOMAIN = 'https://services.nyxih.com';
const FALLBACK_BASE_URL = 'https://nyxih-services.kyro-sohlen.workers.dev';
const GAME = 'poe2';
const LEAGUE = 'Standard';
const REQUEST_TIMEOUT_MS = 15000;
const PROBE_TIMEOUT_MS = 8000;
const SELLER_CLASS = 'Monk';
const BUYER_CLASS = 'Ranger';

class CheckError extends Error {}

function expect(condition, message) {
  if (!condition) throw new CheckError(message);
}

function usage() {
  return [
    'Usage: node scripts/services-online-check.mjs [baseUrl]',
    '',
    'Two-identity online smoke for Nyxih Services: link, presence, listing,',
    'board, pause/resume, request, accept/invite/done/complete, review, report,',
    'then DELETE /me cleanup and an empty-board check.',
    '',
    'Base URL: positional arg, else NYXIH_SERVICES_BASE_URL, else',
    `${CUSTOM_DOMAIN} with ${FALLBACK_BASE_URL} fallback.`,
    'Tokens are never printed; temporary identities are always deleted.'
  ].join('\n');
}

function parseCli(argv) {
  let base = '';
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (arg === '--base-url') {
      base = argv[index + 1] || '';
      index += 1;
      continue;
    }
    if (arg.startsWith('--base-url=')) {
      base = arg.slice('--base-url='.length);
      continue;
    }
    if (arg.startsWith('-')) throw new CheckError(`Unknown option: ${arg}`);
    if (base) throw new CheckError(`Unexpected argument: ${arg}`);
    base = arg;
  }
  return { base: base || process.env.NYXIH_SERVICES_BASE_URL || '' };
}

function normalizeBase(raw) {
  const value = String(raw || '').trim().replace(/\/+$/, '');
  if (!value) return '';
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new CheckError(`Invalid base URL: ${value}`);
  }
  expect(['http:', 'https:'].includes(url.protocol), `Base URL must be http(s): ${value}`);
  return value;
}

function networkReason(error, timeoutMs) {
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return `timed out after ${timeoutMs} ms`;
  }
  const code = error?.cause?.code || error?.code;
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return `DNS lookup failed (${code})`;
  if (code === 'ECONNREFUSED') return `connection refused (${code})`;
  if (code === 'ECONNRESET') return `connection reset (${code})`;
  if (code === 'UND_ERR_CONNECT_TIMEOUT') return 'connect timed out';
  return error?.cause?.message || error?.message || 'network error';
}

/** Minimal JSON HTTP client. Errors never include request headers/tokens. */
function createClient(baseUrl) {
  async function call(method, path, { token, body, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
    const headers = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    let response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (error) {
      throw new CheckError(`${method} ${path} failed: ${networkReason(error, timeoutMs)}`);
    }
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return { status: response.status, body: data, headers: response.headers };
  }
  return { call };
}

function apiError(response) {
  const code = response.body?.error?.code || 'error';
  const message = response.body?.error?.message || response.body?.message || 'request failed';
  return `${response.status} ${code}: ${message}`;
}

function assertStatus(response, status, label) {
  expect(response.status === status, `${label}: expected HTTP ${status}, got ${apiError(response)}`);
}

function assertOk(response, label) {
  assertStatus(response, 200, label);
  expect(response.body?.ok === true, `${label}: response is not ok`);
}

async function main() {
  let cli;
  try {
    cli = parseCli(process.argv.slice(2));
  } catch (error) {
    console.error(`error: ${error.message}`);
    console.error(usage());
    return 1;
  }
  if (cli.help) {
    console.log(usage());
    return 0;
  }

  const results = [];
  const notes = [];
  const suffix = `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
  const sellerChar = `OcSeller${suffix}`;
  const buyerChar = `OcBuyer${suffix}`;
  const ctx = {
    baseUrl: '',
    source: '',
    client: null,
    healthVersion: '',
    seller: null,
    buyer: null,
    listingId: null,
    requestId: null,
    reviewId: null,
    reportId: null,
    baselineTotal: null,
    cleanupComplete: false,
    cleanupBoardTotal: null,
    cleanupListingPresent: null
  };
  let bust = 0;
  const cacheBust = () => `_=${Date.now()}_${++bust}`;
  const steps = {
    pass: 0,
    fail: 0
  };

  function record(name, ok, detail = '') {
    results.push({ name, ok, detail });
    if (ok) steps.pass += 1;
    else steps.fail += 1;
    const tag = ok ? 'PASS' : 'FAIL';
    console.log(`${tag}  ${name}${detail ? ` — ${detail}` : ''}`);
  }

  async function step(name, fn) {
    try {
      const detail = await fn();
      record(name, true, detail || '');
      return detail;
    } catch (error) {
      record(name, false, error.message);
      throw error;
    }
  }

  /** Cleanup step: never throws, but a failure still fails the run. */
  async function softStep(name, fn) {
    try {
      const detail = await fn();
      record(name, true, detail || '');
      return true;
    } catch (error) {
      record(name, false, error.message);
      return false;
    }
  }

  async function resolveBase() {
    if (cli.base) {
      ctx.baseUrl = normalizeBase(cli.base);
      ctx.source = process.env.NYXIH_SERVICES_BASE_URL === cli.base ? 'NYXIH_SERVICES_BASE_URL' : 'argument';
      return `base URL from ${ctx.source}: ${ctx.baseUrl}`;
    }
    const probe = createClient(CUSTOM_DOMAIN);
    try {
      await probe.call('GET', '/health', { timeoutMs: PROBE_TIMEOUT_MS });
      ctx.baseUrl = CUSTOM_DOMAIN;
      ctx.source = 'custom domain';
      return `custom domain reachable: ${CUSTOM_DOMAIN}`;
    } catch (error) {
      ctx.baseUrl = FALLBACK_BASE_URL;
      ctx.source = 'workers.dev fallback';
      const note = `custom domain ${CUSTOM_DOMAIN} unreachable from this machine (${error.message}); using ${FALLBACK_BASE_URL}`;
      notes.push(note);
      return note;
    }
  }

  console.log(`Nyxih Services online check — ${new Date().toISOString()}`);

  let fatal = null;
  try {
    await step('resolve base URL', resolveBase);
    ctx.client = createClient(ctx.baseUrl);
    console.log(`      base ${ctx.baseUrl} (${ctx.source})`);

    await step('GET /health', async () => {
      const response = await ctx.client.call('GET', '/health');
      assertOk(response, 'health');
      expect(response.body.service === 'nyxih-services', `unexpected service: ${response.body.service}`);
      expect(typeof response.body.now === 'number', 'health.now must be a timestamp');
      expect(typeof response.body.version === 'string' && response.body.version, 'health.version must be set');
      ctx.healthVersion = response.body.version;
      return `service=${response.body.service} version=${response.body.version ?? '?'}`;
    });

    await step('GET /meta', async () => {
      const response = await ctx.client.call('GET', '/meta');
      assertOk(response, 'meta');
      expect(
        response.body.version === ctx.healthVersion,
        `health/meta version mismatch: health ${ctx.healthVersion}, meta ${response.body.version}`
      );
      const labels = (response.body.categories || []).map((group) => group.label);
      for (const label of ['Carries', 'Crafting services', 'Bulk exchange']) {
        expect(labels.includes(label), `meta.categories is missing "${label}"`);
      }
      expect(response.body.currencies?.includes('divine'), 'meta.currencies is missing divine');
      expect(response.body.reportReasons?.other, 'meta.reportReasons is missing other');
      expect(response.body.ttl?.presence === 180, 'meta.ttl.presence should be 180');
      const boss = response.body.categories
        .find((group) => group.key === 'carries')
        ?.subtypes?.map((subtype) => subtype.key);
      expect(boss?.includes('boss'), 'meta.carries is missing the boss subtype');
      return `version=${response.body.version}; categories=${labels.join(', ')}; presence TTL=${response.body.ttl.presence}s`;
    });

    await step('board baseline', async () => {
      const response = await ctx.client.call('GET', '/board?available=0&limit=50');
      assertOk(response, 'board baseline');
      expect(Array.isArray(response.body.listings), 'board.listings must be an array');
      ctx.baselineTotal = Number(response.body.total) || 0;
      return `listings before: ${ctx.baselineTotal}`;
    });

    await step('link requires poeCharacter (400)', async () => {
      const response = await ctx.client.call('POST', '/auth/link', {
        body: { displayName: 'No Character', region: 'EU' }
      });
      assertStatus(response, 400, 'link without character');
      expect(response.body?.error?.field === 'poeCharacter', `expected field poeCharacter, got ${response.body?.error?.field}`);
      return 'character missing → 400 poeCharacter (no identity created)';
    });

    await step('link two temporary identities (POST /auth/link)', async () => {
      const sellerLink = await ctx.client.call('POST', '/auth/link', {
        body: {
          poeAccount: `OcAcct${suffix}`,
          poeCharacter: sellerChar,
          displayName: `OC Seller ${suffix}`,
          region: 'EU'
        }
      });
      assertStatus(sellerLink, 201, 'seller link');
      expect(/^nxs_[a-f0-9]{64}$/.test(sellerLink.body?.token || ''), 'seller token has unexpected format');
      expect(sellerLink.body?.user?.banned === false, 'seller identity must not be banned');
      expect(sellerLink.body.user.poeCharacter === sellerChar, 'seller poeCharacter mismatch');
      expect(sellerLink.body.user.displayName === `OC Seller ${suffix}`, 'seller explicit displayName not kept');
      ctx.seller = {
        token: sellerLink.body.token,
        id: sellerLink.body.user.id,
        character: sellerChar,
        displayName: sellerLink.body.user.displayName
      };

      // Buyer omits displayName: the server must fall back to the character
      // (old clients that send both are covered by the seller link above).
      const buyerLink = await ctx.client.call('POST', '/auth/link', {
        body: {
          poeAccount: `OcAcctB${suffix}`,
          poeCharacter: buyerChar,
          region: 'EU'
        }
      });
      assertStatus(buyerLink, 201, 'buyer link');
      expect(/^nxs_[a-f0-9]{64}$/.test(buyerLink.body?.token || ''), 'buyer token has unexpected format');
      expect(buyerLink.body?.user?.banned === false, 'buyer identity must not be banned');
      expect(buyerLink.body.user.poeCharacter === buyerChar, 'buyer poeCharacter mismatch');
      expect(buyerLink.body.user.displayName === buyerChar, 'buyer displayName did not fall back to character');
      ctx.buyer = {
        token: buyerLink.body.token,
        id: buyerLink.body.user.id,
        character: buyerChar,
        displayName: buyerLink.body.user.displayName
      };
      return `seller=${ctx.seller.id} buyer=${ctx.buyer.id}; buyer displayName fell back to ${buyerChar} (tokens held in memory only)`;
    });

    await step('presence heartbeats (seller accepting, buyer in game)', async () => {
      const sellerBeat = await ctx.client.call('POST', '/presence', {
        token: ctx.seller.token,
        body: {
          game: GAME,
          league: LEAGUE,
          character: sellerChar,
          class: SELLER_CLASS,
          level: 95,
          inGame: true,
          afk: false,
          accepting: true
        }
      });
      assertStatus(sellerBeat, 200, 'seller heartbeat');
      expect(sellerBeat.body.online === true && sellerBeat.body.accepting === true, 'seller heartbeat not online/accepting');
      expect(sellerBeat.body.ttlSeconds === 180, 'seller presence TTL should be 180s');

      const buyerBeat = await ctx.client.call('POST', '/presence', {
        token: ctx.buyer.token,
        body: {
          game: GAME,
          league: LEAGUE,
          character: buyerChar,
          class: BUYER_CLASS,
          level: 42,
          inGame: true,
          afk: false,
          accepting: false
        }
      });
      assertStatus(buyerBeat, 200, 'buyer heartbeat');
      expect(buyerBeat.body.online === true, 'buyer heartbeat not online');

      const me = await ctx.client.call('GET', '/me', { token: ctx.seller.token });
      assertOk(me, 'seller /me');
      expect(me.body.presence?.fresh === true, 'seller presence is not fresh');
      expect(me.body.presence?.inGame === true && me.body.presence?.accepting === true, 'seller presence mismatch');
      expect(me.body.presence?.league === LEAGUE, 'seller presence league mismatch');
      return `seller ${sellerChar} accepting in ${GAME}/${LEAGUE}; buyer ${buyerChar} in game`;
    });

    await step('create listing + public board availability', async () => {
      const created = await ctx.client.call('POST', '/listings', {
        token: ctx.seller.token,
        body: {
          game: GAME,
          league: LEAGUE,
          category: 'carries',
          subtype: 'boss',
          title: 'Online check boss carry',
          description: 'Temporary listing from services-online-check; deleted automatically.',
          priceAmount: 1,
          priceCurrency: 'divine',
          region: 'EU',
          details: { target: 'Online Check Target', lootRule: 'your_loot', spots: 1 }
        }
      });
      assertStatus(created, 201, 'create listing');
      const listing = created.body?.listing;
      expect(listing?.id?.startsWith('lst_'), 'listing id has unexpected format');
      expect(listing.status === 'open', `listing status should be open, got ${listing.status}`);
      expect(listing.seller?.available === true, 'listing seller should be available');
      expect(listing.priceLabel === '1 divine', `unexpected priceLabel: ${listing.priceLabel}`);
      expect(listing.seller?.character === sellerChar, 'listing seller character mismatch');
      ctx.listingId = listing.id;

      const board = await ctx.client.call(
        'GET',
        `/board?available=1&game=${GAME}&league=${encodeURIComponent(LEAGUE)}&category=carries&subtype=boss`
      );
      assertOk(board, 'board available');
      const card = board.body.listings.find((item) => item.id === ctx.listingId);
      expect(card, 'new listing is missing from the available board');
      expect(card.seller?.available === true, 'board listing is not available');
      expect(card.title === 'Online check boss carry', 'board listing title mismatch');
      return `listing ${ctx.listingId} open; visible on available board`;
    });

    await step('pause/resume listing (leaves and returns to board)', async () => {
      const paused = await ctx.client.call('POST', `/listings/${ctx.listingId}/pause`, {
        token: ctx.seller.token
      });
      assertOk(paused, 'pause listing');
      expect(paused.body.listing?.status === 'paused', `pause returned status ${paused.body.listing?.status}`);

      let board = await ctx.client.call(
        'GET',
        `/board?available=1&game=${GAME}&league=${encodeURIComponent(LEAGUE)}&${cacheBust()}`
      );
      assertOk(board, 'board while paused');
      expect(!board.body.listings.some((item) => item.id === ctx.listingId), 'paused listing is still on the available board');
      board = await ctx.client.call('GET', `/board?available=0&limit=50&${cacheBust()}`);
      assertOk(board, 'board all while paused');
      expect(!board.body.listings.some((item) => item.id === ctx.listingId), 'paused listing is still on the all-listings board');

      const resumed = await ctx.client.call('POST', `/listings/${ctx.listingId}/resume`, {
        token: ctx.seller.token
      });
      assertOk(resumed, 'resume listing');
      expect(resumed.body.listing?.status === 'open', `resume returned status ${resumed.body.listing?.status}`);
      board = await ctx.client.call(
        'GET',
        `/board?available=1&game=${GAME}&league=${encodeURIComponent(LEAGUE)}&${cacheBust()}`
      );
      assertOk(board, 'board after resume');
      expect(board.body.listings.some((item) => item.id === ctx.listingId), 'resumed listing is missing from the board');
      return 'paused (hidden from board) → resumed (open, on board)';
    });

    await step('prepare request (POST /listings/:id/request)', async () => {
      const response = await ctx.client.call('POST', `/listings/${ctx.listingId}/request`, {
        token: ctx.buyer.token
      });
      assertStatus(response, 201, 'create request');
      const request = response.body?.request;
      expect(request?.id?.startsWith('req_'), 'request id has unexpected format');
      expect(request.status === 'pending', `request status should be pending, got ${request.status}`);
      expect(request.role === 'buyer', `request role should be buyer, got ${request.role}`);
      expect(request.buyerCharacter === buyerChar, 'request buyer character mismatch');
      expect(request.sellerCharacter === sellerChar, 'request seller character mismatch');
      expect(/^NX-[A-Z0-9]{8}$/.test(request.code || ''), 'request code has unexpected format');
      expect(request.actions?.canAccept === false, 'buyer should not be able to accept');

      const expectedSummary = 'Boss carry — Online Check Target — 1 divine';
      expect(request.summary === expectedSummary, `unexpected summary: ${request.summary}`);
      const expectedWhisper = `requests: ${expectedSummary}`;
      expect(response.body.whisperText === expectedWhisper, `unexpected whisperText: ${response.body.whisperText}`);
      expect(!response.body.whisperText.includes(request.code), 'initial whisper must not contain the request code');
      expect(!response.body.whisperText.includes('Nyxih'), 'initial whisper must not contain Nyxih branding');
      expect(parseRequestCode(response.body.whisperText) === null, 'code parser matched the code-free initial whisper');
      expect(response.body.sellerCharacter === sellerChar, 'response sellerCharacter mismatch');
      expect(response.body.buyerCharacter === buyerChar, 'response buyerCharacter mismatch');
      ctx.requestId = request.id;
      ctx.requestCode = request.code;
      return `whisper: /w ${sellerChar} ${response.body.whisperText}`;
    });

    await step('seller code lookup marks request seen (GET /requests/code/:code)', async () => {
      const response = await ctx.client.call('GET', `/requests/code/${encodeURIComponent(ctx.requestCode)}`, {
        token: ctx.seller.token
      });
      assertOk(response, 'request by code');
      expect(response.body.request?.id === ctx.requestId, 'code lookup returned a different request');
      expect(response.body.request.status === 'seen', `expected seen, got ${response.body.request.status}`);
      expect(response.body.request.actions?.canAccept === true, 'seller should be able to accept');
      expect(response.body.request.buyer?.character === buyerChar, 'code lookup buyer character mismatch');
      return `code ${ctx.requestCode} → seen`;
    });

    await step('seller accept + invite', async () => {
      const accepted = await ctx.client.call('POST', `/requests/${ctx.requestId}/accept`, {
        token: ctx.seller.token
      });
      assertOk(accepted, 'accept request');
      expect(accepted.body.request?.status === 'accepted', `expected accepted, got ${accepted.body.request?.status}`);
      const expectedReply = `Nyxih #${ctx.requestCode} accepted — invite coming`;
      expect(accepted.body.replyWhisper === expectedReply, `unexpected replyWhisper: ${accepted.body.replyWhisper}`);
      expect(
        parseRequestCode(accepted.body.replyWhisper) === ctx.requestCode,
        'reply whisper code did not parse back to the request code'
      );
      expect(accepted.body.request.actions?.canInvite === true, 'seller should be able to invite');

      const invited = await ctx.client.call('POST', `/requests/${ctx.requestId}/invite`, {
        token: ctx.seller.token
      });
      assertOk(invited, 'invite buyer');
      expect(invited.body.request?.status === 'invited', `expected invited, got ${invited.body.request?.status}`);
      expect(invited.body.inviteCommand === `/invite ${buyerChar}`, `unexpected inviteCommand: ${invited.body.inviteCommand}`);
      return `reply "${accepted.body.replyWhisper}" parses to ${ctx.requestCode}; invite ${invited.body.inviteCommand}`;
    });

    await step('seller done + buyer complete', async () => {
      const done = await ctx.client.call('POST', `/requests/${ctx.requestId}/done`, {
        token: ctx.seller.token
      });
      assertOk(done, 'mark done');
      expect(done.body.request?.sellerDone === true, 'sellerDone should be true');
      expect(done.body.request?.status === 'invited', `done should keep invited, got ${done.body.request?.status}`);

      const mine = await ctx.client.call('GET', '/requests/mine?role=buyer', { token: ctx.buyer.token });
      assertOk(mine, 'buyer requests');
      const buyerView = mine.body.requests.find((item) => item.id === ctx.requestId);
      expect(buyerView, 'buyer cannot see the request');
      expect(buyerView.status === 'invited', `buyer view status should be invited, got ${buyerView.status}`);
      expect(buyerView.actions?.canComplete === true, 'buyer should be able to complete');
      expect(buyerView.sellerDone === true, 'buyer should see sellerDone');

      const completed = await ctx.client.call('POST', `/requests/${ctx.requestId}/complete`, {
        token: ctx.buyer.token
      });
      assertOk(completed, 'complete request');
      expect(completed.body.request?.status === 'completed', `expected completed, got ${completed.body.request?.status}`);
      expect(completed.body.request?.completedAt > 0, 'completedAt should be set');
      expect(completed.body.request?.actions?.canReview === true, 'buyer should be able to review');
      return 'seller done → buyer confirmed completion';
    });

    await step('buyer review + public seller reviews', async () => {
      const review = await ctx.client.call('POST', `/requests/${ctx.requestId}/review`, {
        token: ctx.buyer.token,
        body: { value: 1, body: 'Online check — fast and friendly.' }
      });
      assertStatus(review, 201, 'create review');
      expect(review.body.request?.review?.value === 1, 'review value mismatch');
      expect(review.body.request.review.body === 'Online check — fast and friendly.', 'review body mismatch');
      expect(review.body.request.actions?.canReview === false, 'review should close canReview');
      expect(review.body.sellerReviews?.positive === 1, 'seller positive count should be 1');
      expect(review.body.sellerReviews?.completedRequests === 1, 'completed request count should be 1');
      ctx.reviewId = review.body.request.review.id;

      const publicReviews = await ctx.client.call('GET', `/sellers/${ctx.seller.id}/reviews`);
      assertOk(publicReviews, 'public seller reviews');
      expect(publicReviews.body.reviews?.some((item) => item.id === ctx.reviewId), 'new review is not public');
      expect(publicReviews.body.summary?.positive === 1, 'public review summary should count one positive');
      return `review ${ctx.reviewId} public; summary 👍 1 · 👎 0`;
    });

    await step('report listing (POST /reports)', async () => {
      const response = await ctx.client.call('POST', '/reports', {
        token: ctx.buyer.token,
        body: {
          targetType: 'listing',
          targetId: ctx.listingId,
          reason: 'other',
          note: 'Automated services-online-check; removed with the test identity.'
        }
      });
      assertStatus(response, 201, 'create report');
      expect(response.body.id?.startsWith('rpt_'), 'report id has unexpected format');
      ctx.reportId = response.body.id;
      return `report ${ctx.reportId} filed against ${ctx.listingId} (buyer is deleted in cleanup)`;
    });
  } catch (error) {
    fatal = error;
  }

  // Cleanup always runs: delete the temporary identities (which cascades their
  // listings/presence/requests/reviews/reports) and confirm the board is clean.
  let cleanupFailed = false;
  let cleanupAttempted = false;
  if (ctx.client) {
    const accounts = ['buyer', 'seller']
      .map((role) => ({ role, account: ctx[role] }))
      .filter((entry) => entry.account?.token);
    cleanupAttempted = accounts.length > 0 || Boolean(ctx.listingId);
    for (const role of ['buyer', 'seller']) {
      const account = ctx[role];
      if (!account?.token) continue;
      const ok = await softStep(`cleanup: DELETE /me (${role} ${account.id})`, async () => {
        const response = await ctx.client.call('DELETE', '/me', { token: account.token });
        assertOk(response, `delete ${role}`);
        expect(response.body.deleted === true, `${role} delete did not confirm deleted`);
        return 'identity + listings/presence/requests/reviews/reports removed';
      });
      if (!ok) cleanupFailed = true;
    }

    for (const role of ['buyer', 'seller']) {
      const account = ctx[role];
      if (!account?.token) continue;
      const ok = await softStep(`cleanup: ${role} token revoked`, async () => {
        const me = await ctx.client.call('GET', '/me', { token: account.token });
        expect(me.status === 401, `expected 401 for deleted ${role} token, got ${me.status}`);
        return 'GET /me → 401';
      });
      if (!ok) cleanupFailed = true;
    }

    if (ctx.listingId) {
      const ok = await softStep('cleanup: board has no test listing', async () => {
        const board = await ctx.client.call('GET', `/board?available=0&limit=50&${cacheBust()}`);
        assertOk(board, 'board after cleanup');
        const present = board.body.listings.some((item) => item.id === ctx.listingId);
        ctx.cleanupListingPresent = present;
        ctx.cleanupBoardTotal = Number(board.body.total) || 0;
        expect(!present, `test listing ${ctx.listingId} is still on the board`);
        if (ctx.baselineTotal != null) {
          expect(
            ctx.cleanupBoardTotal === ctx.baselineTotal,
            `board total changed: before ${ctx.baselineTotal}, after ${ctx.cleanupBoardTotal}`
          );
        }
        const preexisting = ctx.baselineTotal > 0 ? ` (${ctx.baselineTotal} pre-existing listing(s) untouched)` : '';
        return `board total ${ctx.cleanupBoardTotal}, test listing gone${preexisting}`;
      });
      if (!ok) cleanupFailed = true;
    }
    ctx.cleanupComplete = cleanupAttempted && !cleanupFailed;
  }

  if (!ctx.client) {
    notes.push('cleanup skipped: no reachable base URL, so no test data was created');
  } else if (!cleanupAttempted) {
    notes.push('cleanup: no identities were linked, so no test data was created');
  }

  console.log('');
  for (const note of notes) console.log(`NOTE  ${note}`);
  if (ctx.client) {
    let cleanupNote = 'no test data created';
    if (cleanupAttempted) {
      if (!ctx.cleanupComplete) {
        cleanupNote = 'CLEANUP INCOMPLETE — inspect the failures above';
      } else if (ctx.listingId) {
        cleanupNote = 'test data removed (both identities deleted, tokens revoked, board clean)';
      } else {
        cleanupNote = 'identities removed; no listing was created';
      }
    }
    console.log(`Cleanup: ${cleanupNote}`);
  }
  if (fatal) console.log(`Stopped at: ${fatal.message}`);
  const ok = steps.fail === 0 && !fatal;
  console.log(
    `Result: ${ok ? 'PASS' : 'FAIL'} — ${steps.pass}/${steps.pass + steps.fail} checks passed` +
      (steps.fail ? `, ${steps.fail} failed` : '')
  );
  console.log(`Base URL: ${ctx.baseUrl || '(not resolved)'}${ctx.source ? ` (${ctx.source})` : ''}`);
  return ok ? 0 : 1;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    console.error(`online check crashed: ${error?.message || error}`);
    process.exitCode = 1;
  });
