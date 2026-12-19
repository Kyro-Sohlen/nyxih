import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('PoE2 account reader uses the DPoP character API instead of the Cloudflare-challenged overview route', () => {
  const source = read('src/main/trade/ggg-session.js');
  assert.match(source, /poe2: 'https:\/\/pathofexile2\.com\/'/);
  assert.match(source, /function readPoe2Session/);
  assert.match(source, /readGggSiteSession[\s\S]*?target === 'poe2'[\s\S]*?readPoe2Session/);
  assert.match(source, /\/internal-api\/my-account\/characters\?realm=poe2&meta=latestCharacterId/);
  assert.match(source, /Authorization: 'DPoP ' \+ token/);
  assert.match(source, /credentials: 'include'/);
  assert.match(source, /hasCharactersCache/);
  assert.match(source, /else if \(raw\.hasCharactersCache\)/);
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
  // The visible login window loads the account overview after the OAuth
  // callback so the site can populate common.characters-pcache; the hidden
  // reader is Cloudflare-challenged there.
  assert.match(main, /tradeLoginOverviewRequested/);
  assert.match(main, /async function loadPoe2OverviewForLogin/);
  assert.match(main, /login-characters-load/);
  assert.match(main, /login-overview-load/);
  assert.match(main, /pathofexile2\.com\/my-account\/characters/);
  assert.match(main, /pathofexile2\.com\/my-account\/overview/);
  assert.match(finalCheck, /status\.charactersKnown !== true/);
  assert.match(finalCheck, /login-characters-timeout/);
  // The visible sign-in window warns that Nyxih closes it by itself.
  assert.match(main, /function showLoginWaitBanner/);
  assert.match(main, /nyxih-login-wait-banner/);
  assert.match(main, /closes automatically/);
  assert.match(main, /close it to cancel/);
  assert.match(main, /textContent = 'Close'/);
  assert.match(main, /contents\.on\('dom-ready'/);
  assert.match(read('src/main/trade/live-search.js'), /charactersKnown: Boolean\(login\.charactersKnown\)/);
});

test('auth windows are normal taskbar windows and cannot hand off custom protocols', () => {
  const main = read('src/main/main.js');
  const popup = main.slice(
    main.indexOf('function configureTradeLoginContents'),
    main.indexOf('async function loadPoe2OverviewForLogin')
  );
  assert.doesNotMatch(popup, /alwaysOnTop:\s*true/);
  assert.doesNotMatch(popup, /skipTaskbar:\s*true/);
  assert.doesNotMatch(popup, /parent:\s*tradeLoginWindow/);
  assert.match(popup, /will-frame-navigate/);
  assert.match(popup, /loginFrameNavigationAllowed/);
  assert.match(popup, /dom-ready/);
  assert.match(popup, /showLoginWaitBanner/);
  assert.match(popup, /Nyxih — sign in/);
  assert.match(popup, /page-title-updated/);

  const loginWindow = main.slice(
    main.indexOf("const isPoe2 = target === 'poe2';"),
    main.indexOf('const loginWindow = tradeLoginWindow;')
  );
  assert.doesNotMatch(loginWindow, /alwaysOnTop:\s*true/);
  assert.doesNotMatch(loginWindow, /skipTaskbar:\s*true/);
  assert.doesNotMatch(main, /tradeLoginWindow\.setAlwaysOnTop\(true, 'screen-saver'\)/);
  assert.doesNotMatch(main, /child\.setAlwaysOnTop\(true, 'screen-saver'\)/);
});

test('Trade Search shows travel state inline and greys listings that are already sold', () => {
  const source = read('src/renderer/js/search.js');
  assert.match(source, /soldTravelTokens: new Set\(\)/);
  assert.match(source, /ggg-action-status/);
  assert.match(source, /is-sold/);
  assert.match(source, /Item is already sold\./);
  assert.match(source, /setListingActionStatus/);
});
