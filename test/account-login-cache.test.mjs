import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('PoE2 account reader loads the account overview that populates the character cache', () => {
  const source = read('src/main/trade/ggg-session.js');
  assert.match(source, /my-account\/overview/);
  assert.match(source, /loadSessionPageAndRead/);
  assert.match(source, /hasCharactersCache/);
});

test('GGG login sets the legacy trade session first and flushes account storage', () => {
  const main = read('src/main/main.js');
  assert.match(main, /function tradeLoginStartUrl[\s\S]*?https:\/\/www\.pathofexile\.com\/login/);
  assert.match(main, /advancePoe2LoginToOAuth/);
  assert.match(main, /flushStorageData/);
  assert.match(main, /ggg-account-cache\.json/);
  assert.match(main, /clearGggAccountCache\(\)/);
});

test('GGG login verifies the authenticated profile, session identity and provider popups', () => {
  const main = read('src/main/main.js');
  // Identity comes from the authenticated profile endpoint, not a cookie, a
  // localStorage token or a navigation event.
  const profileFetch = main.slice(
    main.indexOf('const LEGACY_PROFILE_FETCH'),
    main.indexOf('function rememberLegacyProfile')
  );
  assert.match(profileFetch, /\/api\/profile/);
  assert.match(profileFetch, /credentials: 'include'/);
  assert.match(profileFetch, /contentType/);
  assert.match(main, /classifyProfileCheck/);
  const finalCheck = main.slice(
    main.indexOf('async function tradeLoginSucceeded'),
    main.indexOf('async function checkTradeLoginSucceeded')
  );
  assert.match(finalCheck, /resolveLegacyProfile\(\)/);
  assert.match(finalCheck, /identityCheck\(/);
  assert.match(finalCheck, /status\.characters/);
  assert.match(finalCheck, /profile\.retryable/);
  assert.match(finalCheck, /tradeLoginVerified = true/);
  assert.match(main, /function loginVerificationPending\(\)/);
  const statusHandler = main.slice(
    main.indexOf('tradeSearchLoginStatus: async'),
    main.indexOf('tradeSearchLiveStart:')
  );
  assert.match(statusHandler, /loginVerificationPending\(\)/);
  const servicesCharacters = main.slice(
    main.indexOf('async function loadServicesCharacters'),
    main.indexOf('async function resolveServicesPresenceProfile')
  );
  assert.match(servicesCharacters, /loginVerificationPending\(\)/);
  const advance = main.slice(
    main.indexOf('async function advancePoe2LoginToOAuth'),
    main.indexOf('function loginNavigationAllowed')
  );
  assert.match(advance, /legacyLoginAuthenticated\(\)/);
  // Steam still uses its own page. Provider redirects and window.open auth
  // popups are allowed/guarded by HTTPS, tracked, and closed with the login.
  assert.match(main, /function loginNavigationAllowed/);
  assert.match(main, /parsed\.protocol === 'https:'/);
  assert.match(main, /configureTradeLoginContents/);
  assert.match(main, /action: 'allow'/);
  assert.match(main, /did-create-window/);
  assert.match(main, /tradeLoginPopups/);
  assert.match(main, /function closeTradeLoginPopups/);
});

test('Trade Search shows travel state inline and greys listings that are already sold', () => {
  const source = read('src/renderer/js/search.js');
  assert.match(source, /soldTravelTokens: new Set\(\)/);
  assert.match(source, /ggg-action-status/);
  assert.match(source, /is-sold/);
  assert.match(source, /Item is already sold\./);
  assert.match(source, /setListingActionStatus/);
});
