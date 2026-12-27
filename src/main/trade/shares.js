'use strict';

/**
 * Public saved-search folder snapshots (PoB-link style).
 *
 * Cloudflare stores one JSON snapshot behind an unguessable id. The link is
 * public read-only; the edit token is returned only when the link is created
 * and stays in the creator's local trade-search storage. No Services account,
 * cookies or bearer token are involved.
 */

const DEFAULT_BASE_URL = 'https://services.nyxih.com';
const FALLBACK_BASE_URL = 'https://nyxih-services.kyro-sohlen.workers.dev';
const SHARE_ID_RE = /ts_[a-f0-9]{24}/;
const EDIT_TOKEN_RE = /^[a-f0-9]{64}$/;
const TIMEOUT_MS = 15_000;

function baseUrl(value) {
  return String(value || DEFAULT_BASE_URL).trim().replace(/\/+$/, '') || DEFAULT_BASE_URL;
}

function allowedHosts(env) {
  const hosts = new Set(['services.nyxih.com', 'nyxih-services.kyro-sohlen.workers.dev']);
  for (const value of [env?.NYXIH_SERVICES_BASE_URL, env?.NYXIH_SHARE_BASE_URL]) {
    try {
      const url = new URL(String(value || '').trim());
      if (url.protocol === 'https:' || url.hostname === '127.0.0.1' || url.hostname === 'localhost') {
        hosts.add(url.host);
      }
    } catch {
      /* optional override */
    }
  }
  return hosts;
}

function shareIdFromLink(value) {
  const text = String(value || '').trim();
  const bare = SHARE_ID_RE.exec(text);
  if (bare && bare[0] === text) return bare[0];
  let url;
  try {
    url = new URL(text);
  } catch {
    return '';
  }
  if (!allowedHosts(process.env).has(url.host)) return '';
  if (!['https:', 'http:'].includes(url.protocol)) return '';
  const match = /^\/(?:s|trade-shares)\/(ts_[a-f0-9]{24})\/?$/.exec(url.pathname);
  return match ? match[1] : '';
}

async function responseError(response) {
  let body = null;
  try {
    body = await response.json();
  } catch {
    /* non-JSON edge response */
  }
  const message = body?.error?.message || body?.message || `Share request failed (${response.status}).`;
  const error = new Error(message);
  error.code = body?.error?.code || 'share_request_failed';
  error.status = response.status;
  return error;
}

async function requestJson(fetchImpl, url, options = {}) {
  let response;
  try {
    response = await fetchImpl(url, {
      ...options,
      headers: { accept: 'application/json', ...(options.headers || {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (error) {
    throw new Error(
      error?.name === 'TimeoutError'
        ? 'Cloudflare did not answer in time. Try the share link again.'
        : 'Could not reach Cloudflare for the saved-folder link.'
    );
  }
  if (!response.ok) throw await responseError(response);
  try {
    return await response.json();
  } catch {
    throw new Error('Cloudflare returned an invalid saved-folder response.');
  }
}

async function createShare(payload, { fetchImpl = fetch, baseUrlValue = '', env = process.env } = {}) {
  const base = baseUrl(baseUrlValue || env.NYXIH_SERVICES_BASE_URL);
  const result = await requestJson(fetchImpl, `${base}/trade-shares`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ payload })
  });
  if (!result?.ok || !SHARE_ID_RE.test(result.id || '') || !EDIT_TOKEN_RE.test(result.editToken || '')) {
    throw new Error('Cloudflare did not return a usable shared-folder link.');
  }
  return {
    ok: true,
    id: result.id,
    url: String(result.url || `${base}/s/${result.id}`),
    editToken: result.editToken,
    updatedAt: result.updatedAt || ''
  };
}

async function fetchShare(link, { fetchImpl = fetch } = {}) {
  const id = shareIdFromLink(link);
  if (!id) throw new Error('Paste a valid Nyxih saved-folder link.');
  const clean = String(link).trim();
  const url = /^https?:\/\//i.test(clean) ? clean : `${DEFAULT_BASE_URL}/s/${id}`;
  const result = await requestJson(fetchImpl, url, { method: 'GET' });
  if (!result?.ok || result.id !== id || !result.payload) {
    throw new Error('That link does not contain a Nyxih saved folder.');
  }
  return { ok: true, id: result.id, payload: result.payload, updatedAt: result.updatedAt || '' };
}

async function updateShare({ link, editToken, payload }, { fetchImpl = fetch } = {}) {
  const id = shareIdFromLink(link);
  if (!id) throw new Error('The saved-folder link is not valid.');
  if (!EDIT_TOKEN_RE.test(String(editToken || ''))) {
    throw new Error('This copy has no creator update key. Share it again to make a new link.');
  }
  let url;
  try {
    url = /^https?:\/\//i.test(String(link)) ? new URL(String(link)) : new URL(`${DEFAULT_BASE_URL}/s/${id}`);
  } catch {
    throw new Error('The saved-folder link is not valid.');
  }
  if (!allowedHosts(process.env).has(url.host)) throw new Error('The saved-folder link is not valid.');
  const result = await requestJson(fetchImpl, `${url.origin}/trade-shares/${id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ editToken, payload })
  });
  if (!result?.ok) throw new Error('Cloudflare did not accept the shared-folder update.');
  return { ok: true, id, url: String(link), updatedAt: result.updatedAt || '' };
}

module.exports = {
  DEFAULT_BASE_URL,
  FALLBACK_BASE_URL,
  shareIdFromLink,
  createShare,
  fetchShare,
  updateShare
};
