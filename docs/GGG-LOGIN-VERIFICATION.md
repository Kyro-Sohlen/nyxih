# GGG login verification

**Date:** 2026-12-19  
**Scope:** Companion GGG login for Path of Exile 1 and Path of Exile 2 (1.0.10)
**Status:** released in 1.0.10; fresh-account/Steam retest is rollout feedback

## Why cookies and redirects are not enough

GGG's legacy login page sets an **anonymous `POESESSID`** cookie as soon as it
loads. A fresh Electron profile proved that a login page can have that cookie
with no `__POESESSION` token and no signed-in account. Treating cookie presence
or a navigation event as authentication skipped the real legacy sign-in for
fresh PoE 2 users and left the login window open while Nyxih stayed logged out.

Navigation is a trigger to check authentication, not proof. The same applies to
Steam/Epic: the provider page must be allowed to finish its own flow, and the
resulting GGG session must be verified afterwards.

## The verified flow

```
1. Login window opens
2. Legacy login page loads
3. User completes GGG login (email, Steam, Epic, ...)
4. Nyxih checks the legacy profile endpoint from the login window
5. PoE 2 only: continue to pathofexile2.com to establish the new-site session
6. Nyxih matches the endpoint-verified account with the site/session data and
   every character row
7. Only now is the account marked logged in
```

### Identity check

- Primary identity: `https://www.pathofexile.com/api/profile`, fetched from the
  live login window with credentials and Cloudflare clearance. The response must
  be 2xx JSON containing an account name.
- Fallback when the login window is on the new site, a provider page or closed:
  `session.defaultSession.fetch`/the same profile endpoint, with a profile
  endpoint check still required. `searchService.loginProfile` is the last
  fallback.
- Account names are compared case-insensitively. If both sides carry a `#1234`
  discriminator they must match exactly; if only one side carries it, the base
  name is compared. Two different discriminators never match.
- The returned profile account must own the session account and every character
  row that carries an account field.
- For PoE 2, both sessions are required: the legacy session (trade/travel) and
  the pathofexile2.com site session/character cache. The legacy account is
  verified before the new-site step and reused for the final identity match, so
  a second legacy request cannot make a good login fragile.
- For PoE 1, the legacy profile and PoE 1 character data are checked.

### Failure handling

| Response | Meaning | Result |
| --- | --- | --- |
| 2xx JSON with account | authenticated profile | continue to identity match |
| 401 / 403 | not signed in / no permission | stay logged out |
| 429 | rate limited | backoff, retry later; never success |
| 5xx | GGG server problem | backoff, retry later; never success |
| 2xx HTML | login/challenge page | not authenticated |
| malformed/empty JSON | unexpected response | diagnostic; never success |
| network error | no verified profile | retry later; never success |

The login window stays open until the identity step succeeds. A recoverable
profile failure can use the account already verified through the profile endpoint
during this same login; a definitive 401/403 is never overridden by that record.

### UI gate

While a login attempt is unresolved, `tradeSearchLoginStatus` and
`broadcastAuthStatus` report logged out even if a site cookie/token already
appears. The account view cannot turn green until the verified login succeeds.
Closing the login window without verification leaves the account unverified and
logged out until a fresh login completes.

### Provider windows

- The login window allows HTTPS navigation and redirects; non-HTTPS schemes are
  blocked. This covers Steam, Epic and other GGG sign-in providers.
- `window.open` creates a tracked, sandboxed child window on the same session.
  Children can open further provider popups.
- Popups are closed when login succeeds, when the user closes the login window,
  or on logout.
- Verification does not depend on a popup's final URL or on the exact redirect
  chain; it checks the authenticated session/profile independently.

### Steam

Steam's own page handles Steam credentials. Nyxih does not collect or replay a
Steam username/password. If Steam itself reports a wrong password, that response
comes from Steam, not from GGG or Nyxih.

## Verification evidence

- `test/login-verification.test.mjs`: profile response classification,
  retryable failures, discriminator-safe account comparison and character
  ownership.
- `test/account-login-cache.test.mjs`: source contract for the profile endpoint,
  final identity check, UI gate, popup allowance/tracking and HTTPS guard.
- Fresh Electron profile probe: anonymous login page had `POESESSID` but no
  site token; `/api/profile` returned 401 JSON.
- Local authenticated-session probe (copied app state, no account/token values
  written or printed): `/api/profile` from the page and `session.fetch` both
  returned 200 JSON with an account; the PoE 1 profile and character endpoints
  returned login/account data.
- Child-window probe: HTTPS/`about:blank` popup creation works with the same
  sandbox/session options used by the login window.
- Real fresh-account email and Steam retests remain rollout feedback for
  1.0.11; report any failure with the login diagnostic events.

## Files

- `src/main/trade/login-verification.js` — pure profile classification and
  identity matching.
- `src/main/main.js` — login window, profile checks, popup tracking, UI gate.
- `docs/LIVE-SEARCH-POPUP.md` — Live Search popup controls fix.
- `docs/FEATURES.md` — player-facing summary.
