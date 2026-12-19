# GGG login verification

**Date:** 2026-12-19
**Scope:** Companion GGG login for Path of Exile 1 and Path of Exile 2 (1.0.11/1.0.12)
**Status:** login/character model released in 1.0.11 and confirmed by the user; 1.0.12 adds the sign-in-window banner; 1.0.25 makes provider windows normal closable taskbar windows and blocks custom-protocol handoffs. Fresh-account/Steam feedback is still welcome.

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
5. PoE 2 only: continue to pathofexile2.com to establish the new-site session;
   character rows come from the site's own DPoP-authenticated character API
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
  the pathofexile2.com site session. The legacy account is verified before the
  new-site step and reused for the final identity match, so a second legacy
  request cannot make a good login fragile. Character rows come from
  `/internal-api/my-account/characters?realm=poe2&meta=latestCharacterId` in
  the browser context with `Authorization: DPoP <__POESESSION>`.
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
- Provider popups are ordinary taskbar windows: not always-on-top, not
  skip-taskbar, and not parent-owned by the login window. They carry the same
  Nyxih sign-in banner and a Close button. Sign-in pages and frames may only
  navigate to HTTPS/HTTP, about:, data: and blob: URLs; custom schemes such as
  `steam://`, `epic://` and `file:` are blocked so the embedded sign-in cannot
  launch or trap another desktop application. Nyxih never drives, modifies or
  reads credentials from the Steam client.
- Popups are closed when login succeeds, when the user closes the login window,
  or on logout.
- Verification does not depend on a popup's final URL or on the exact redirect
  chain; it checks the authenticated session/profile independently.

### Steam

Steam's own page handles Steam credentials. Nyxih does not collect or replay a
Steam username/password. If Steam itself reports a wrong password, that response
comes from Steam, not from GGG or Nyxih.

## 1.0.11 correction: visible account overview, never the hidden reader

1.0.10's identity model was sound, but after the site changed the account
overview redirects into an internal OAuth flow that Cloudflare challenges in a
hidden reader. That left a genuinely signed-in login window while
`validatedLoginStatus('poe2')` stayed false because the hidden reader returned
no character cache.

1.0.11 now waits for the PoE 2 OAuth callback to land on the home page, then
loads `/my-account/characters` in the **visible login window** (with
`/my-account/overview` as a fallback). The site's own page handles its
session/permission flow and writes `common.characters-pcache`.
The login window stays open until the authenticated account/identity check has
character rows (or until a short grace period expires), then closes. The hidden
reader loads only the home page, never overview.

The new-site character endpoint
(`/internal-api/my-account/characters?realm=poe2&meta=latestCharacterId`) is
also called from the page context with `Authorization: DPoP <__POESESSION>` as
a refresh/fallback. A freshly created session can get **403** from that
endpoint until the site's own account page has completed its permission flow,
so Nyxih keeps the character cache populated by the visible page instead of
blanking the list. The token never leaves the page context.

1.0.12 adds an orange banner to every page in the visible sign-in window:
the user signs in normally and Nyxih closes the window automatically after the
profile/session/character checks. It is injected on `dom-ready`, so it is
replaced naturally across GGG/provider navigations.

## Verification evidence

- `test/login-verification.test.mjs`: profile response classification,
  retryable failures, discriminator-safe account comparison and character
  ownership.
- `test/account-login-cache.test.mjs`: source contract for the profile endpoint,
  final identity check, UI gate, popup allowance/tracking, HTTPS guard and the
  PoE 2 home-session/DPoP character API reader.
- Fresh Electron profile probe: anonymous login page had `POESESSID` but no
  site token; `/api/profile` returned 401 JSON.
- Local authenticated-session probe (copied app state, no account/token values
  written or printed): `/api/profile` from the page and `session.fetch` both
  returned 200 JSON with an account; the PoE 1 profile and character endpoints
  returned login/account data.
- PoE 2 site probes: the signed-in home page exposes `__POESESSION` and
  `__POEPROFILE`; `/my-account/overview` redirects into `/oauth/authorize` and a
  Cloudflare challenge in a hidden reader, while the **visible** overview loads
  normally and writes `common.characters-pcache`. The site's frontend code
  calls `/internal-api/my-account/characters` with
  `Authorization: DPoP <token>`; a fresh token answered 403 (`error.code: 6`)
  on that direct endpoint, which is why the visible overview/cache is used for
  login and the DPoP call is only a refresh/fallback. The user confirmed a fresh
  login on the 1.0.11 characters-page build completed with characters loaded.
- Child-window probe: HTTPS/`about:blank` popup creation works with the same
  sandbox/session options used by the login window.
- Real fresh-account email and Steam retests remain rollout feedback for
  1.0.11; report any failure with the login diagnostic events.

## Files

- `src/main/trade/login-verification.js` — pure profile classification and
  identity matching.
- `src/main/main.js` — login window, profile checks, popup tracking, UI gate.
- `src/main/trade/ggg-session.js` — home-session reader and DPoP character API.
- `docs/LIVE-SEARCH-POPUP.md` — Live Search popup controls fix.
- `docs/FEATURES.md` — player-facing summary.
