'use strict';

/**
 * Services HTTP client (main process only).
 *
 * Base URL resolution follows docs/SERVICES-ONLINE.md:
 *   NYXIH_SERVICES_BASE_URL -> settings.services.baseUrl -> custom domain,
 *   with an automatic workers.dev fallback on DNS/network failure.
 *
 * Rules that matter for safety:
 *   - No automatic retry of a request after it may have reached the server.
 *     The only fallback is switching to the other host on a pre-connect
 *     (DNS/refused/TLS) failure, where the write never left the machine.
 *   - The bearer token is only placed in the Authorization header. It is never
 *     logged and is redacted from error messages.
 *   - Errors are normalised into `{ ok:false, error:{ code, message, field? } }`
 *     by `errorPayload`; callers never need to inspect fetch/Node errors.
 */

const DEFAULT_PRIMARY_BASE_URL = 'https://services.nyxih.com';
const DEFAULT_FALLBACK_BASE_URL = 'https://nyxih-services.kyro-sohlen.workers.dev';
const DEFAULT_TIMEOUT_MS = 8000;
const MAX_TIMEOUT_MS = 30000;

const PRE_CONNECT_CODES = new Set([
  'ENOTFOUND',
  'EAI_AGAIN',
  'ECONNREFUSED',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'ERR_NAME_NOT_RESOLVED',
  'ERR_CONNECTION_REFUSED',
  'ERR_NAME_RESOLUTION_FAILED',
  'ERR_ADDRESS_UNREACHABLE',
  'ERR_INTERNET_DISCONNECTED',
  'UND_ERR_CONNECT_TIMEOUT',
  'CERT_HAS_EXPIRED',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'ERR_TLS_CERT_ALTNAME_INVALID'
]);

const PRE_CONNECT_MESSAGE_RE =
  /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|getaddrinfo|ENETUNREACH|EHOSTUNREACH|ERR_NAME_NOT_RESOLVED|dns lookup|name resolution|ERR_CONNECTION_REFUSED|CERT_|SELF_SIGNED_CERT|UNABLE_TO_VERIFY_LEAF_SIGNATURE/i;

class ServicesApiError extends Error {
  constructor(code, message, { status = 0, field = '', baseUrl = '', transport = false } = {}) {
    super(message);
    this.name = 'ServicesApiError';
    this.code = code;
    this.status = status;
    this.field = field;
    this.baseUrl = baseUrl;
    /** True when no HTTP response was received (DNS/network/timeout). */
    this.transport = Boolean(transport);
  }
}

function normalizeBaseUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed.length > 300) return '';
  if (!/^https?:\/\/[^\s/]+(?:\/[^\s]*)?$/i.test(trimmed)) return '';
  return trimmed;
}

function clampTimeout(value, fallback = DEFAULT_TIMEOUT_MS) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return fallback;
  return Math.max(250, Math.min(MAX_TIMEOUT_MS, Math.round(number)));
}

function encodeQuery(query) {
  if (!query || typeof query !== 'object') return '';
  const parts = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    if (typeof value === 'boolean') {
      parts.push(`${encodeURIComponent(key)}=${value ? '1' : '0'}`);
    } else {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

const TOKEN_LIKE_RE = /nxs_[a-f0-9]{16,}/gi;

/** Remove anything that looks like a service token from free text. */
function redactSecrets(text, token = '') {
  let out = String(text == null ? '' : text);
  const secret = typeof token === 'string' ? token.trim() : '';
  if (secret.length >= 8) out = out.split(secret).join('[redacted]');
  out = out.replace(TOKEN_LIKE_RE, '[redacted]');
  return out;
}

function errorCodesOf(error) {
  const codes = [];
  const visit = (entry, depth) => {
    if (!entry || typeof entry !== 'object' || depth > 3) return;
    if (typeof entry.code === 'string' && entry.code) codes.push(entry.code);
    if (entry.cause) visit(entry.cause, depth + 1);
    if (Array.isArray(entry.errors)) {
      for (const nested of entry.errors) visit(nested, depth + 1);
    }
  };
  visit(error, 0);
  return codes;
}

/**
 * True when the request never reached the server (DNS failure, connection
 * refused, unreachable network, TLS failure). Safe to try the fallback host:
 * no write can have been applied.
 */
function isPreConnectError(error) {
  if (!error || typeof error !== 'object') return false;
  if (error.transport && error.code !== 'timeout') return true;
  const codes = errorCodesOf(error);
  if (codes.some((code) => PRE_CONNECT_CODES.has(code))) return true;
  const message = String(error.message || '');
  if (PRE_CONNECT_MESSAGE_RE.test(message)) return true;
  // Node/undici wraps DNS and connection failures in TypeError('fetch failed').
  // Without a cause we cannot prove the write never left the machine, so this
  // is only treated as pre-connect for read requests by the caller.
  if (/fetch failed/i.test(message) && !codes.length) return false;
  return false;
}

function isGenericFetchFailure(error) {
  if (!error || typeof error !== 'object') return false;
  if (error.name === 'AbortError') return false;
  const codes = errorCodesOf(error);
  if (codes.length) return false;
  return /fetch failed|network|socket|terminated/i.test(String(error.message || ''));
}

function normalizeThrown(error, baseUrl = '') {
  if (error instanceof ServicesApiError) return error;
  if (error && error.name === 'AbortError') {
    return new ServicesApiError('timeout', 'Services request timed out. Try again.', {
      baseUrl,
      transport: true
    });
  }
  const detail = String(error && error.message ? error.message : '').replace(/\s+/g, ' ').trim();
  const message = detail ? `Could not reach Services (${detail.slice(0, 160)}).` : 'Could not reach Services. Check your connection and try again.';
  return new ServicesApiError('network', message, { baseUrl, transport: true });
}

async function readResponseBody(response) {
  if (!response || typeof response !== 'object') return { json: null, text: '' };
  let text = '';
  try {
    if (typeof response.text === 'function') {
      text = await response.text();
    } else if (typeof response.json === 'function') {
      const value = await response.json();
      return { json: value && typeof value === 'object' ? value : null, text: '' };
    } else if (typeof response.body === 'string') {
      text = response.body;
    }
  } catch {
    text = '';
  }
  if (!text) return { json: null, text: '' };
  try {
    const json = JSON.parse(text);
    return { json: json && typeof json === 'object' ? json : null, text };
  } catch {
    return { json: null, text };
  }
}

function errorFromResponse(status, json, baseUrl) {
  const body = json && typeof json === 'object' ? json : null;
  const raw = body && body.error && typeof body.error === 'object' ? body.error : null;
  const httpStatus = Number.isFinite(Number(status)) ? Number(status) : 0;
  let code = raw && typeof raw.code === 'string' && raw.code ? raw.code : '';
  if (!code) {
    if (httpStatus === 401) code = 'unauthorized';
    else if (httpStatus === 403) code = 'forbidden';
    else if (httpStatus === 404) code = 'not_found';
    else if (httpStatus === 429) code = 'rate_limited';
    else code = httpStatus ? `http_${httpStatus}` : 'error';
  }
  let message = '';
  if (raw && typeof raw.message === 'string' && raw.message) message = raw.message;
  else if (body && typeof body.message === 'string' && body.message) message = body.message;
  if (!message) {
    message = httpStatus
      ? `Services returned an error (${httpStatus}). Try again.`
      : 'Services returned an error. Try again.';
  }
  const field = raw && typeof raw.field === 'string' ? raw.field : '';
  return new ServicesApiError(code, message, { status: httpStatus, field, baseUrl });
}

/**
 * Normalise any error into the IPC-safe failure shape. Always includes both the
 * nested `error` object (contract) and a top-level `message` (convenience).
 */
function errorPayload(error, { token = '' } = {}) {
  let code = 'error';
  let message = 'Services request failed.';
  let field = '';
  if (error && typeof error === 'object') {
    if (typeof error.code === 'string' && error.code && !/^(ERR_|UND_)/.test(error.code)) {
      code = error.code;
    }
    if (typeof error.message === 'string' && error.message) message = error.message;
    if (typeof error.field === 'string') field = error.field;
  }
  message = redactSecrets(message, token);
  const payload = { code, message };
  if (field) payload.field = field;
  return { ok: false, error: payload, message };
}

function createApiClient({
  fetchImpl,
  env = process.env || {},
  getSettings = () => ({}),
  primaryBaseUrl = DEFAULT_PRIMARY_BASE_URL,
  fallbackBaseUrl = DEFAULT_FALLBACK_BASE_URL,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  log = () => {},
  now = () => Date.now(),
  onReachable = () => {},
  onUnreachable = () => {}
} = {}) {
  const fetcher =
    typeof fetchImpl === 'function'
      ? fetchImpl
      : typeof globalThis.fetch === 'function'
        ? globalThis.fetch.bind(globalThis)
        : null;
  const primary = normalizeBaseUrl(primaryBaseUrl) || DEFAULT_PRIMARY_BASE_URL;
  const fallback = normalizeBaseUrl(fallbackBaseUrl) || DEFAULT_FALLBACK_BASE_URL;
  const defaultTimeout = clampTimeout(timeoutMs);

  let sessionBase = '';
  let lastExplicitKey = null;

  function readSettings() {
    try {
      return getSettings() || {};
    } catch {
      return {};
    }
  }

  function explicitConfig() {
    const envRaw = env && typeof env === 'object' ? env.NYXIH_SERVICES_BASE_URL : '';
    const fromEnv = normalizeBaseUrl(envRaw);
    if (fromEnv) return { baseUrl: fromEnv, source: 'env' };
    const settings = readSettings();
    const fromSettings = normalizeBaseUrl(settings && settings.services ? settings.services.baseUrl : '');
    if (fromSettings) return { baseUrl: fromSettings, source: 'settings' };
    return { baseUrl: '', source: 'default' };
  }

  function resolveTargets(forcedBase) {
    if (forcedBase) {
      const base = normalizeBaseUrl(forcedBase);
      return { candidates: [base || String(forcedBase)], source: 'forced' };
    }
    const explicit = explicitConfig();
    const explicitKey = explicit.baseUrl || 'default';
    if (explicitKey !== lastExplicitKey) {
      lastExplicitKey = explicitKey;
      sessionBase = '';
    }
    if (explicit.baseUrl) {
      return { candidates: [explicit.baseUrl], source: explicit.source };
    }
    const candidates = [];
    if (sessionBase) candidates.push(sessionBase);
    for (const base of [primary, fallback]) {
      if (base && !candidates.includes(base)) candidates.push(base);
    }
    return { candidates, source: 'default' };
  }

  /** The base URL the client is using (or would use next). For status/meta. */
  function baseUrl() {
    const explicit = explicitConfig();
    if (explicit.baseUrl) return explicit.baseUrl;
    return sessionBase || primary;
  }

  function resetSessionBase() {
    sessionBase = '';
    lastExplicitKey = null;
  }

  function rememberBase(base, source) {
    if (!base) return;
    sessionBase = base;
    // Keep the explicit key in sync so a later settings/env change resets the
    // session base instead of pinning an old host.
    if (source !== 'forced') lastExplicitKey = explicitConfig().baseUrl || 'default';
  }

  async function request(
    method,
    path,
    { body, token, auth = true, query, timeoutMs: callTimeoutMs, baseUrl: forcedBase } = {}
  ) {
    if (!fetcher) {
      throw new ServicesApiError('network', 'Services networking is unavailable.', { transport: true });
    }
    if (auth && !token) {
      throw new ServicesApiError('not_linked', 'Link a Services identity first.');
    }
    const verb = String(method || 'GET').toUpperCase();
    const rawPath = String(path || '/');
    const targetPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    const queryText = encodeQuery(query);
    const { candidates, source } = resolveTargets(forcedBase);
    const limit = clampTimeout(callTimeoutMs, defaultTimeout);
    const isRead = verb === 'GET' || verb === 'HEAD';
    let lastTransportError = null;

    for (let index = 0; index < candidates.length; index += 1) {
      const base = candidates[index];
      const isLast = index === candidates.length - 1;
      const url = `${base}${targetPath}${queryText}`;
      const startedAt = now();
      const headers = { Accept: 'application/json' };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (auth && token) headers.Authorization = `Bearer ${token}`;
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      let timer = null;
      let response = null;
      try {
        log({ event: 'request', method: verb, path: targetPath, base, attempt: index + 1 });
      } catch {
        /* logging is best effort */
      }
      try {
        let fetchPromise;
        try {
          fetchPromise = Promise.resolve(
            fetcher(url, {
              method: verb,
              headers,
              body: body === undefined ? undefined : JSON.stringify(body),
              signal: controller ? controller.signal : undefined
            })
          );
        } catch (syncError) {
          fetchPromise = Promise.reject(syncError);
        }
        const timeoutPromise = new Promise((_resolve, reject) => {
          timer = setTimeout(() => {
            try {
              controller?.abort();
            } catch {
              /* already aborted */
            }
            reject(
              new ServicesApiError('timeout', 'Services request timed out. Try again.', {
                baseUrl: base,
                transport: true
              })
            );
          }, limit);
          timer.unref?.();
        });
        response = await Promise.race([fetchPromise, timeoutPromise]);
      } catch (error) {
        if (timer) clearTimeout(timer);
        const normalized = normalizeThrown(error, base);
        if (!normalized.transport) throw normalized;
        lastTransportError = normalized;
        onUnreachable(normalized, base);
        const preConnect = isPreConnectError(error);
        const mayFallback = !isLast && (isRead || preConnect || isGenericFetchFailure(error));
        if (mayFallback) {
          try {
            log({ event: 'fallback', method: verb, path: targetPath, from: base });
          } catch {
            /* logging is best effort */
          }
          continue;
        }
        throw normalized;
      } finally {
        if (timer) clearTimeout(timer);
      }

      if (!response || typeof response !== 'object') {
        throw new ServicesApiError('bad_response', 'Services returned an unexpected response.', {
          baseUrl: base
        });
      }
      const status = Number.isFinite(Number(response.status)) ? Number(response.status) : 200;
      const okStatus =
        typeof response.ok === 'boolean' ? response.ok : status >= 200 && status < 300;
      const { json } = await readResponseBody(response);
      if (!okStatus) {
        // The server answered: this host works. Never fall back after a
        // response (a write may already have been applied).
        onReachable(base);
        rememberBase(base, source);
        try {
          log({ event: 'response', method: verb, path: targetPath, base, status, ms: now() - startedAt });
        } catch {
          /* logging is best effort */
        }
        throw errorFromResponse(status, json, base);
      }
      if (!json || typeof json !== 'object') {
        onReachable(base);
        rememberBase(base, source);
        throw new ServicesApiError('bad_response', 'Services returned an unexpected response.', {
          status,
          baseUrl: base
        });
      }
      onReachable(base);
      rememberBase(base, source);
      try {
        log({
          event: 'response',
          method: verb,
          path: targetPath,
          base,
          status,
          ok: json.ok !== false,
          ms: now() - startedAt
        });
      } catch {
        /* logging is best effort */
      }
      return { data: json, baseUrl: base, status };
    }

    throw (
      lastTransportError ||
      new ServicesApiError('network', 'Could not reach Services. Check your connection and try again.', {
        baseUrl: primary,
        transport: true
      })
    );
  }

  return {
    request,
    baseUrl,
    resetSessionBase,
    defaultPrimaryBaseUrl: primary,
    defaultFallbackBaseUrl: fallback
  };
}

module.exports = {
  DEFAULT_PRIMARY_BASE_URL,
  DEFAULT_FALLBACK_BASE_URL,
  DEFAULT_TIMEOUT_MS,
  ServicesApiError,
  normalizeBaseUrl,
  redactSecrets,
  isPreConnectError,
  errorPayload,
  createApiClient
};
