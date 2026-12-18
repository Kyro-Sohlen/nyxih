'use strict';

/**
 * HTTP client for the public Path of Exile trade API.
 *
 * Uses Node's https module rather than fetch on purpose: inside Electron the
 * global fetch runs on Chromium's network stack, where a cross-origin JSON POST
 * went unanswered indefinitely (GETs were fine). Node's stack has no CORS or
 * preflight semantics, so the same code path works in the app and in scripts.
 *
 * Every request goes through the sliding-window limiter (see limiter.js). If the
 * next legal slot is too far away the call fails fast with `rate-limited`
 * instead of parking a promise for minutes.
 */

const fs = require('node:fs');
const https = require('node:https');
const path = require('node:path');
const { URL } = require('node:url');
const { RateLimiter } = require('./limiter');

function electronModule() {
  try {
    return require('electron');
  } catch {
    return null;
  }
}

async function sessionCookieHeader(url) {
  const electron = electronModule();
  if (!electron || !electron.session) return '';
  try {
    const cookies = await electron.session.defaultSession.cookies.get({ url });
    return cookies
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join('; ');
  } catch {
    return '';
  }
}

/**
 * Inside Electron, use net.request: it runs on Chromium's network service, which
 * has its own threads and proxy/cert handling. Node's https in the Electron main
 * process stalled indefinitely on requests that a plain Node process completed in
 * 200 ms, which is exactly the kind of environment-specific failure this switch
 * exists to avoid.
 */
function electronNet() {
  try {
    const electron = require('electron');
    return electron.net && typeof electron.net.request === 'function' ? electron.net : null;
  } catch {
    return null;
  }
}

const USER_AGENT = 'Nyxih/1.0.0 (Path of Exile fan tool; +https://github.com/Kyro-Sohlen/nyxih)';
const TIMEOUT_MS = 20_000;
const MAX_REDIRECTS = 3;

/** Beyond this, do not hold the request open — tell the user how long it is. */
const MAX_SLEEP_MS = 90_000;
/**
 * GGG's edge answers invalid/over-quota trade traffic with a plain openresty
 * 405 (and sometimes 403) instead of a JSON 429. Retrying those requests both
 * burns the invalid-request threshold and keeps the popup spinning, so a
 * refusal pauses every trade policy and surfaces a clear wait message.
 */
const REFUSAL_BLOCK_MS = 180_000;
const REFUSAL_STATUSES = new Set([403, 405]);

const limiter = new RateLimiter({ floorMs: 400, safetyMs: 300 });

let statePath = process.env.APPDATA
  ? path.join(process.env.APPDATA, 'Nyxih', 'rate-limit.json')
  : null;
// Serialize within one endpoint/policy only. A shared global chain used to let
// background exchange-rate warm-up (~1.7 s per request) sit in front of the next
// price search, delaying the result by one or more seconds for no reason.
const chains = new Map();
const lastRates = new Map();

/** The most recent rate-limit description a policy returned, for diagnostics. */
function lastRateFor(policy) {
  return lastRates.get(policy) || null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class HttpError extends Error {
  constructor(message, { status = 0, code = 'http', retryAfter = 0 } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

/** Map an edge refusal status to the user-facing temporary-block error. */
function refusalError(status) {
  if (!REFUSAL_STATUSES.has(Number(status))) return null;
  return new HttpError(
    'GGG is temporarily refusing trade requests. Wait a few minutes and try again.',
    { status: Number(status), code: 'rate-limited', retryAfter: Math.ceil(REFUSAL_BLOCK_MS / 1000) }
  );
}

/**
 * A Cloudflare challenge is not a GGG trade-rate refusal. During a trade-site
 * outage or bot-check, Cloudflare can answer a valid request with 403/405/429
 * plus a "Just a moment..." HTML page. Treating that as a 180 s refusal made a
 * completely fresh price check claim the user was rate-limited and paused all
 * trade policies. Surface it as a temporary site check instead.
 */
function isEdgeChallenge(response) {
  const headers = response?.headers || {};
  const read = (name) => {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === name) return String(headers[key] || '');
    }
    return '';
  };
  if (read('cf-mitigated').toLowerCase() === 'challenge') return true;
  const server = read('server').toLowerCase();
  const text = String(response?.text || '');
  return /Just a moment|cf-challenge|Attention Required|Enable JavaScript and cookies to continue/i.test(text)
    && (/cloudflare/i.test(server) || /challenge/i.test(text));
}

/**
 * Optional persistence: a 30-minute block survived a restart is still true.
 * @param {{stateFile?: string}} options
 */
function configure({ stateFile } = {}) {
  // Scripts and the app must share one limiter history, or a probe run starts with
  // a clean slate and bursts straight into GGG's long bans.
  statePath =
    stateFile ||
    (process.env.APPDATA ? path.join(process.env.APPDATA, 'Nyxih', 'rate-limit.json') : null);
  if (!statePath) return;
  try {
    const saved = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    limiter.restore(saved);
  } catch {
    /* no saved state yet */
  }
}

function persist() {
  if (!statePath) return;
  try {
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    fs.writeFileSync(
      statePath,
      JSON.stringify({ ...limiter.snapshotState(), savedAt: Date.now() }, null, 2),
      'utf8'
    );
  } catch {
    /* persistence is best effort */
  }
}

/** Milliseconds until the next request on this policy would be legal. */
function cooldownFor(policy) {
  return limiter.waitFor(policy);
}

/** Per-policy budget usage for the Price Check ambient bar. */
function budgetFor(policy) {
  return {
    ...limiter.budgetFor(policy),
    cooldownMs: cooldownFor(policy),
    reported: Boolean(lastRateFor(policy))
  };
}

/**
 * Warning summary for the Price Check search budget. The warning is only about
 * whether the next Search can run: fetch/exchange activity (listing details,
 * chaos-rate lookups) must never make it appear, and there is no "one request
 * left" warning. A global 405/403 pause blocks all policies via blockAll(), so
 * it still shows up on the search policy.
 */
function searchBudgetState(policies = {}) {
  const search = policies.search || {};
  const used = Number(search.used);
  const remaining = Number(search.remaining);
  const cooldownMs = Number(search.cooldownMs);
  return {
    used: Number.isFinite(used) ? used : 0,
    exhausted: Boolean(search.exhausted),
    blocked: Boolean(search.blocked),
    remaining: Number.isFinite(remaining) ? remaining : null,
    cooldownMs: Number.isFinite(cooldownMs) ? Math.ceil(cooldownMs) : 0
  };
}

/**
 * Price Check search budget + per-policy diagnostics. GGG's reported limits
 * (Ip/Account scopes), the local IpSafety window and any 405/429 pause are
 * reflected in `policies`; the top-level fields describe only `search`.
 */
function tradeBudget() {
  const policies = ['search', 'fetch', 'exchange'];
  const detail = {};
  for (const policy of policies) detail[policy] = budgetFor(policy);
  return { ...searchBudgetState(detail), policies: detail };
}

function serialize(task, key = 'default') {
  const previous = chains.get(key) || Promise.resolve();
  const run = previous.then(task, task);
  chains.set(
    key,
    run.then(
    () => undefined,
    () => undefined
    )
  );
  return run;
}

/**
 * GGG reports the applicable scopes in x-rate-limit-rules (e.g. "Ip,Account")
 * with one header pair per scope.
 */
function readRateHeaders(headers) {
  const ruleHeader = headers['x-rate-limit-rules'] || '';
  const rules = ruleHeader
    .split(',')
    .map((rule) => rule.trim())
    .filter(Boolean);

  const limits = {};
  const states = {};
  for (const rule of rules) {
    const key = rule.toLowerCase();
    limits[rule] = headers[`x-rate-limit-${key}`] || '';
    states[rule] = headers[`x-rate-limit-${key}-state`] || '';
  }

  return { rules, limits, states };
}

/** One HTTPS round trip. Resolves with status, headers and decoded text. */
async function send(url, options) {
  const net = electronNet();
  if (!net) return nodeSend(url, options);
  if (typeof net.fetch === 'function') return netFetchSend(net, url, options);
  const cookie = await sessionCookieHeader(url);
  if (cookie) {
    options.headers = { ...(options.headers || {}), Cookie: cookie };
  }
  return netSend(net, url, options);
}

async function netFetchSend(net, url, { method, headers, body }) {
  const electron = electronModule();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await net.fetch(url, {
      method,
      headers,
      body: body || undefined,
      redirect: 'follow',
      credentials: 'include',
      session: electron?.session?.defaultSession,
      signal: controller.signal
    });
    const responseHeaders = {};
    response.headers.forEach((value, key) => {
      responseHeaders[String(key).toLowerCase()] = value;
    });
    return {
      status: response.status,
      headers: responseHeaders,
      text: await response.text()
    };
  } finally {
    clearTimeout(timer);
  }
}

function netSend(net, url, { method, headers, body }) {
  return new Promise((resolve, reject) => {
    const request = net.request({ method, url, redirect: 'follow', useSessionCookies: true });
    for (const [name, value] of Object.entries(headers)) {
      try {
        request.setHeader(name, value);
      } catch {
        /* restricted header in Chromium's stack; leave it out */
      }
    }

    const timer = setTimeout(() => {
      request.abort();
      reject(new HttpError('The trade API did not answer in time.', { code: 'network' }));
    }, TIMEOUT_MS);

    request.on('response', (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => {
        clearTimeout(timer);
        resolve({
          status: response.statusCode,
          headers: response.headers,
          text: Buffer.concat(chunks).toString('utf8')
        });
      });
      response.on('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });

    request.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });

    if (body) request.write(body);
    request.end();
  });
}

function nodeSend(url, { method, headers, body, redirects = 0 }) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const request = https.request(
      {
        method,
        hostname: target.hostname,
        path: `${target.pathname}${target.search}`,
        port: target.port || 443,
        headers: {
          ...headers,
          ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {})
        }
      },
      (response) => {
        const status = response.statusCode || 0;
        const location = response.headers.location;

        if (status >= 300 && status < 400 && location && redirects < MAX_REDIRECTS) {
          response.resume();
          const next = new URL(location, url).toString();
          nodeSend(next, { method, headers, body, redirects: redirects + 1 }).then(resolve, reject);
          return;
        }

        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          resolve({
            status,
            headers: response.headers,
            text: Buffer.concat(chunks).toString('utf8')
          });
        });
        response.on('error', reject);
      }
    );

    request.setTimeout(TIMEOUT_MS, () => {
      request.destroy(new HttpError('The trade API did not answer in time.', { code: 'network' }));
    });
    request.on('error', reject);
    if (body) request.write(body);
    request.end();
  });
}

/**
 * @param {string} url
 * @param {{method?: string, body?: object, policy?: 'search'|'fetch'|'data'|'leagues'}} options
 */
function requestOnce(url, { method = 'GET', body = null, policy = 'data', parallel = false } = {}) {
  const task = async () => {
    const wait = cooldownFor(policy);
    if (wait > MAX_SLEEP_MS) {
      const seconds = Math.ceil(wait / 1000);
      throw new HttpError(`Rate limited by GGG — ${seconds}s to go.`, {
        code: 'rate-limited',
        retryAfter: seconds
      });
    }
    if (wait > 0) await sleep(wait);

    const headers = {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Origin: 'https://www.pathofexile.com',
      Referer: 'https://www.pathofexile.com/'
    };
    const payload = body ? JSON.stringify(body) : null;
    if (payload) headers['Content-Type'] = 'application/json';

    limiter.record(policy);

    let response;
    try {
      response = await send(url, { method, headers, body: payload });
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError('Could not reach pathofexile.com.', { code: 'network' });
    }

    const rate = readRateHeaders(response.headers);
    lastRates.set(policy, rate);
    limiter.adopt(policy, rate);

    if (isEdgeChallenge(response)) {
      throw new HttpError('GGG is checking the trade request (Cloudflare). Wait a moment and try again.', {
        status: response.status,
        code: 'http'
      });
    }

    if (response.status === 429) {
      const retryAfter = Number(response.headers['retry-after']) || 10;
      limiter.block(policy, retryAfter * 1000);
      persist();
      throw new HttpError(`Rate limited by GGG — try again in ${retryAfter}s.`, {
        status: 429,
        code: 'rate-limited',
        retryAfter
      });
    }

    const refusal = refusalError(response.status);
    if (refusal) {
      limiter.blockAll(REFUSAL_BLOCK_MS);
      persist();
      throw refusal;
    }

    persist();

    if (response.status < 200 || response.status >= 300) {
      let detail = '';
      try {
        const parsed = JSON.parse(response.text);
        detail = parsed?.error?.message || '';
      } catch {
        /* not JSON */
      }
      throw new HttpError(detail || `Trade API returned ${response.status}.`, {
        status: response.status,
        code: 'http'
      });
    }

    let json = {};
    if (response.text) {
      try {
        json = JSON.parse(response.text);
      } catch {
        throw new HttpError('Trade API returned a response that is not JSON.', { code: 'parse' });
      }
    }
    return { json, rate };
  };
  return parallel ? task() : serialize(task, policy);
}

/**
 * A 502/503 during a GGG deployment is worth one quiet retry. The request body
 * is replayed unchanged; the limiter still records both attempts.
 */
function request(url, options = {}) {
  return (async () => {
    try {
      return await requestOnce(url, options);
    } catch (error) {
      if (![502, 503, 504].includes(error.status)) throw error;
      await sleep(1200);
      try {
        return await requestOnce(url, options);
      } catch (retryError) {
        if (retryError.status === 502) {
          retryError.message = 'Path of Exile trade is restarting (502). Try again shortly.';
        }
        throw retryError;
      }
    }
  })();
}

// Restore the persisted limiter history at load time. Scripts and the app then
// share the same budget instead of each starting clean and bursting.
if (statePath) {
  try {
    limiter.restore(JSON.parse(fs.readFileSync(statePath, 'utf8')));
  } catch {
    /* no history yet */
  }
}

module.exports = {
  request,
  configure,
  cooldownFor,
  budgetFor,
  tradeBudget,
  searchBudgetState,
  lastRateFor,
  HttpError,
  USER_AGENT,
  MAX_SLEEP_MS,
  REFUSAL_BLOCK_MS,
  REFUSAL_STATUSES,
  refusalError,
  isEdgeChallenge
};
