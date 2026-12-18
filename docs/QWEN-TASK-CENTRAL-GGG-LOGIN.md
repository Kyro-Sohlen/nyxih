# Qwen task brief — central GGG login + character picker (next fix, 1.0.5)

**Read first:** `AGENTS.md`, `Memory/HANDOFF.md`, `Memory/LOCAL_MODEL_LOG.md`, `docs/QWEN-OPERATIONS-HANDBOOK.md`. This brief overrides the 1.0.3/1.0.4 login notes where they conflict. Current release is **1.0.4**; the login UX below is **not** what 1.0.4 should have shipped.

## Problem the user reported / screenshot evidence (2026-12-18)

- Companion topbar shows `GGG · Logged in`, Trade Search shows separate `Logged in` and `Log out` buttons, Services header shows `Link identity`.
- Clicking Trade Search **Log out** leaves the Companion menu saying **logged in** (no logout broadcast).
- On a friend's PC the Services character list shows **his own old/deleted and Standard-league characters instead of the character he currently plays**; Nyxih may not find his `Client.txt`.
- User's explicit requirement: **one central GGG login action in the left menu (small icon above Settings), nothing elsewhere.** Trade Search and Services must automatically use/refresh that state. The central popup must run GGG login (GGG's own ID/password page — do NOT build a password form), then show the character list with **Auto / manual** selection. No Trade/Services login or logout buttons.

## Root causes to fix (not just UI wording)

1. `tradeSearchLoginStatus` (`src/main/main.js` → `liveSearch.liveLoginStatus`) reports PoE 2 as logged in from **cookie presence only**; a stale cookie makes the menu say logged in while a real GGG fetch returns `loginRequired`. Need one **validated** auth status (actual profile/account fetch) cached briefly, not cookie-only.
2. Trade Search has its own legacy login/logout controls (`#trade-login`, `#trade-logout` in `src/renderer/search.html`; handlers in `search.js`). Services has its own GGG login/switch row in the identity modal (`renderIdentityModal`, `loginGgg`, `data-action="login-ggg"` / `"switch-ggg"`).
3. Logout only updates Trade Search/one window. No `auth-changed` event is sent to Companion/Services; `login-ok` is login-only.
4. 1.0.4 added `#ggg-login` to the **topbar** (`index.html`, `app.js`: `centralGggLogin`, `bindGggLogin`, `refreshGggLogin`), which is not the requested rail icon, and left the duplicate controls.
5. Character list: `loadServicesCharacters` / `characterRosterStatus` / `mapPoe1Characters` / `mapPoe2Characters` list every GGG row; only a few guessed deleted flags are filtered. No current-league/actual-character filtering. `fetchPoe2Characters` maps `data[]` with assumed `{id,name,level,class,className,league}`; verify real payload fields before changing.
6. `Client.txt` discovery may miss the friend's install; current status is only shown inside Services modal. The central popup should show Client.txt status + **Locate Client.txt…** as fallback.

## Required design

- **Single auth state in main:** `gggAuthStatus(game)` returns `{game, loggedIn, account, loginRequired}` from a real GGG validation (PoE1 profile/account; PoE2 account/characters endpoint), cached ~10–15 s and invalidated on login/logout/switch. `tradeSearchLoginStatus` should return this validated state (keep Trade Search working, but its UI must change).
- **Single UI:** add a small **GGG icon/button in the rail above Settings** (`index.html` rail-foot before Settings; state dot/label; `id` e.g. `rail-ggg-login`). Remove topbar `#ggg-login`. Clicking opens a **central GGG account popup/modal** (in Companion or a dedicated small window) that:
  1. Shows current game + validated auth state/account and Login/Switch/Log out.
  2. Opens GGG's own login window for the running game (`tradeSearchLogin`); on success fetches characters and lists them **for the current game**.
  3. Offers **Auto** (newest/actual character for the current league) and **manual** selection; selecting saves the active character (reuse `servicesSelectCharacter` or an equivalent generic IPC). Show Client.txt status + Locate fallback.
- **Events:** main broadcasts auth changes (login, logout, switch) to companion/search/services windows (new preload channel or extend existing login-ok; update all listeners). All windows refresh automatically. Logout must clear the menu state and any per-game GGG cached status/characters.
- **Remove duplicate controls:** remove Trade Search `#trade-login`/`#trade-logout` from markup and guard/remove handlers; it must not crash if the controls are gone. Remove Services GGG login/switch buttons from the identity modal; Services keeps only `Link identity`/character picker and listens for auth changes. Trade/Services should display auth state passively if needed, never act as a second login entry.
- **Character filtering:** only current-game characters; identify the current character with GGG's latest indicator (`meta.latestCharacterId` for PoE2; newest `lastLoginTime` for PoE1) and prefer the current league (`settings.trade.leagues[game]` / Services league). Exclude rows with any deleted/removed marker (truthy boolean/number/string, `deletedAt`, `removedAt`, status text). Do not hardcode character names. Auto should not fall back to Standard/old when a current-league character exists. If the real payload shape differs, add a **non-secret** debug log (field names/types only, never names of other accounts/tokens/cookies) and ask the user.
- **Client.txt:** inspect `src/main/settings.js` log probes (`probeLogPaths`, `standaloneRoots`, running-process path) for missing common PoE 2 locations; show status and **Locate Client.txt…** in the central popup. If the friend's path is unknown, ask the user rather than guessing.

## Files / tests to inspect and update

- `src/renderer/index.html` (rail-foot, topbar), `src/renderer/js/app.js` (central login), `src/renderer/js/views/settings.js` (Client.txt path display).
- `src/renderer/search.html`, `src/renderer/js/search.js` (remove login/logout controls/listeners).
- `src/renderer/js/services-window.js` (`renderIdentityModal`, `loadGggCharacters`, `loginGgg`, `switch-ggg`, polling).
- `src/main/main.js` (`tradeSearchLoginStatus`, `openTradeLogin`, `noteTradeLogin`, `logoutTradeAccount`, `loadServicesCharacters`, `characterRosterStatus`, `tradeSearchLogin*` ctx, smoke topbar/community checks around `topbarButtons`, `communityLinksOk`), `src/main/trade/account-characters.js`, `src/main/trade/live-search.js`, `src/main/ipc.js`, `src/preload/preload.js`.
- Tests currently coupled to the old UI: `test/services-ui.test.mjs` (topbar has GGG+close, login-ggg/switch-ggg, modal refresh), `test/community-links.test.mjs` (topbar count), `scripts/overlay-input-audit.cjs` (topbar count/id, `topbarButtons === 2`, community/community-links checks, GGG character checks), `src/main/main.js` smoke (`topbarButtons === 2`, community topbar checks). Update these intentionally to rail icon + close-only topbar + central auth; add tests for validated status, logout broadcast, current-league/deleted filtering, central popup character list.
- Docs to update on completion: README/FEATURES/CHANGELOG/version/licensing/NOTICE/release notes, `Memory/HANDOFF.md`, `Memory/LOCAL_MODEL_LOG.md`, `docs/SERVICES-UI.md`, `docs/QWEN-OPERATIONS-HANDBOOK.md` current state.

## Verification / stop conditions

- Run: `node --test test/*.test.mjs` (currently 537; expect changes), `node scripts/overlay-input-audit.cjs` (currently 126), `npm run validate:data`, notes checker for release notes, `git diff --check`.
- UI change requires source smoke (`npm run smoke`): back up user state first, expect `SMOKE_OK`, 85 captures, 0 renderer errors; inspect `nyxih-companion-topbar*.png` and the Services identity/central popup screenshots. Restore state and verify `Documents\Nyxih\Regex`.
- **Do not release until** tests + audit + smoke pass and the login/logout/character-selection flow works live against GGG for the running game. Then follow the release checklist in `docs/QWEN-OPERATIONS-HANDBOOK.md` for **1.0.5**; do not move/delete existing tags. If the GGG payload/login flow is unclear or the friend's data cannot be verified, stop and ask the user with exact evidence; do not guess.
- Non-goals: Cloudflare/backend changes, sending GGG cookies/2FA/passwords anywhere except GGG, building a custom credential form, changing unrelated Trade/Price behavior.
