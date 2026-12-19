'use strict';

/**
 * Pure login-verification helpers. A cookie, a redirect or a site-local
 * session token can exist without proving who is signed in. Nyxih's login flow
 * uses these helpers to classify authenticated profile responses and to match
 * the profile account against the session/character identity before it marks
 * the account logged in.
 */

function text(value) {
  return String(value ?? '').trim();
}

/** Compare GGG account names without case or a trailing `#1234` discriminator. */
function normalizeAccount(value) {
  return text(value).toLowerCase().replace(/#\d+$/, '');
}

function accountsMatch(left, right) {
  const a = text(left).toLowerCase();
  const b = text(right).toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  const aHasDiscriminator = /#\d+$/.test(a);
  const bHasDiscriminator = /#\d+$/.test(b);
  // Two different discriminators are two different accounts, even when the
  // display-name part matches. Only compare the base name when exactly one
  // source omitted the discriminator.
  if (aHasDiscriminator && bHasDiscriminator) return false;
  return normalizeAccount(a) === normalizeAccount(b) && (aHasDiscriminator || bHasDiscriminator);
}

function profileAccountFromJson(json) {
  if (!json || typeof json !== 'object') return '';
  return text(json.name || (json.account && json.account.name));
}

/**
 * Classify a /api/profile check.
 * - 2xx JSON with an account: authenticated
 * - 401/403: definitely not signed in
 * - 429/5xx/network: retryable, never a login success
 * - 2xx HTML or anything unexpected: a diagnostic failure, never a login success
 */
function classifyProfileCheck({ status = 0, account = '', json = null, contentType = '', html = false, error = '' } = {}) {
  const code = Number(status) || 0;
  const contentTypeText = text(contentType).toLowerCase();
  const accountName = text(account || profileAccountFromJson(json));
  const message = text(error);
  const htmlResponse = Boolean(html) || /\bhtml\b/.test(contentTypeText);

  if (message && code === 0) {
    return {
      ok: false,
      authenticated: false,
      account: '',
      status: 0,
      reason: 'network-error',
      retryable: true,
      error: message
    };
  }
  if (code === 401 || code === 403) {
    return { ok: false, authenticated: false, account: '', status: code, reason: 'unauthenticated', retryable: false, error: '' };
  }
  if (code === 429) {
    return { ok: false, authenticated: false, account: '', status: code, reason: 'rate-limited', retryable: true, error: message };
  }
  if (code >= 500) {
    return { ok: false, authenticated: false, account: '', status: code, reason: 'server-error', retryable: true, error: message };
  }
  if (code >= 200 && code < 300 && accountName) {
    return { ok: true, authenticated: true, account: accountName, status: code, reason: null, retryable: false, error: '' };
  }
  if (code >= 200 && code < 300 && htmlResponse) {
    return { ok: false, authenticated: false, account: '', status: code, reason: 'login-page', retryable: false, error: '' };
  }
  return {
    ok: false,
    authenticated: false,
    account: '',
    status: code,
    reason: message ? 'network-error' : 'unexpected-profile-response',
    retryable: Boolean(message),
    error: message
  };
}

/**
 * Confirm that the authenticated profile account owns the session account and
 * the character rows Nyxih is about to show. Missing account fields on an
 * individual character are tolerated, but any conflicting account is fatal.
 */
function identityCheck({ profileAccount = '', sessionAccount = '', characters = [] } = {}) {
  const expected = text(profileAccount);
  if (!expected) {
    return { ok: false, reason: 'profile-account-missing' };
  }
  const sessionName = text(sessionAccount);
  const characterAccounts = (Array.isArray(characters) ? characters : [])
    .map((entry) => text(entry && entry.account))
    .filter(Boolean);
  if (!sessionName && !characterAccounts.length) {
    return { ok: false, reason: 'session-account-missing' };
  }
  if (sessionName && !accountsMatch(expected, sessionName)) {
    return { ok: false, reason: 'session-account-mismatch' };
  }
  if (characterAccounts.some((name) => !accountsMatch(expected, name))) {
    return { ok: false, reason: 'character-account-mismatch' };
  }
  return { ok: true, reason: null };
}

module.exports = {
  normalizeAccount,
  accountsMatch,
  profileAccountFromJson,
  classifyProfileCheck,
  identityCheck
};
