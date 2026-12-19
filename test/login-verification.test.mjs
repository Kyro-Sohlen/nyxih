import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  normalizeAccount,
  accountsMatch,
  profileAccountFromJson,
  classifyProfileCheck,
  identityCheck
} = require('../src/main/trade/login-verification.js');

test('anonymous cookies, login pages and redirects cannot authenticate a profile', () => {
  const anon = classifyProfileCheck({ status: 401, contentType: 'application/json', json: { error: 'not logged in' } });
  assert.equal(anon.ok, false);
  assert.equal(anon.authenticated, false);
  assert.equal(anon.reason, 'unauthenticated');

  const loginPage = classifyProfileCheck({ status: 200, contentType: 'text/html; charset=utf-8', html: true });
  assert.equal(loginPage.ok, false);
  assert.equal(loginPage.reason, 'login-page');

  const malformed = classifyProfileCheck({ status: 200, contentType: 'application/json', json: { error: 'unexpected' } });
  assert.equal(malformed.ok, false);
  assert.equal(malformed.reason, 'unexpected-profile-response');
});

test('only a 2xx profile payload with an account is authenticated', () => {
  const profile = classifyProfileCheck({
    status: 200,
    contentType: 'application/json',
    json: { name: 'Exile#1234' }
  });
  assert.equal(profile.ok, true);
  assert.equal(profile.authenticated, true);
  assert.equal(profile.account, 'Exile#1234');
  assert.equal(profileAccountFromJson({ account: { name: 'Exile#1234' } }), 'Exile#1234');
});

test('profile failures are classified for retry without ever becoming a login success', () => {
  const limited = classifyProfileCheck({ status: 429, error: 'too many requests' });
  assert.equal(limited.ok, false);
  assert.equal(limited.reason, 'rate-limited');
  assert.equal(limited.retryable, true);

  const server = classifyProfileCheck({ status: 503, error: 'unavailable' });
  assert.equal(server.ok, false);
  assert.equal(server.reason, 'server-error');
  assert.equal(server.retryable, true);

  const network = classifyProfileCheck({ status: 0, error: 'ERR_CONNECTION_RESET' });
  assert.equal(network.ok, false);
  assert.equal(network.reason, 'network-error');
  assert.equal(network.retryable, true);
});

test('the session and every character row must belong to the verified profile account', () => {
  assert.equal(accountsMatch('Exile#1234', 'exile'), true);
  assert.equal(accountsMatch('Exile#1234', 'Exile#5678'), false);
  assert.equal(normalizeAccount(' Exile#1234 '), 'exile');
  assert.equal(accountsMatch('Exile#1234', 'Other#1234'), false);

  assert.deepEqual(
    identityCheck({
      profileAccount: 'Exile#1234',
      sessionAccount: 'exile',
      characters: [{ name: 'One', account: 'Exile#1234' }, { name: 'Two', account: 'exile' }]
    }),
    { ok: true, reason: null }
  );
  assert.equal(
    identityCheck({ profileAccount: 'Exile#1234', sessionAccount: 'Other#1234', characters: [] }).reason,
    'session-account-mismatch'
  );
  assert.equal(
    identityCheck({
      profileAccount: 'Exile#1234',
      sessionAccount: 'Exile#1234',
      characters: [{ name: 'One', account: 'Other#1234' }]
    }).reason,
    'character-account-mismatch'
  );
  assert.equal(
    identityCheck({ profileAccount: 'Exile#1234', sessionAccount: '', characters: [] }).reason,
    'session-account-missing'
  );
  assert.equal(
    identityCheck({ profileAccount: '', sessionAccount: 'Exile#1234', characters: [] }).reason,
    'profile-account-missing'
  );
});
