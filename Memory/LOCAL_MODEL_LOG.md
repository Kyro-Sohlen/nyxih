# Local model / maintenance log

**Purpose:** every AI job (Bionic/Qwen or anyone else) appends a short entry here so the next session knows what happened. Newest at the top (below the rules). For release details the authoritative record is `Development/CHANGELOG.md`; this log is the quick operational trail.

**Rules**
- Never write secrets, cookies, tokens, real account discriminators/emails, or private personal data.
- Include: date, task, changed files/behaviour, exact verification (or "not verified — why"), commit/push, open items.
- Record docs-only and small jobs too. Keep entries short.
- If changes affect current state/open items, also update `Memory/HANDOFF.md`; if a release, update `Development/CHANGELOG.md` and the coupled version files.
- Before smoke/install: back up user state; after: restore and verify `Documents\Nyxih\Regex`. See `docs/QWEN-OPERATIONS-HANDBOOK.md` §5.

**Template**
```markdown
## YYYY-MM-DD — short task title
- **Task / why:** …
- **Changed:** files / behaviour.
- **Verified:** commands + results, or "not verified — why".
- **Commit / push:** hash + pushed, or pending/uncommitted.
- **Open / next:** … or "none".
- **Notes:** local harness/state/login details worth remembering.
```

---

## 2026-12-19 — 1.0.10 released: text prices, N-lens/hotkey fixes, live popup controls, identity-verified GGG login
- **Task / why:** after 1.0.9 shipped, the user preferred GGG-preview text for compact Price Check rows, wanted the N icon hideable with a Companion hotkey, needed F1–F24-alone and Shift+D hotkeys, could not drag/close the Live Search popup, and a streamer could not complete a fresh GGG login (email or Steam) even though the window logged in.
- **Changed:** `price.js` (`priceHtml` uses `gggCurrencyShort`, no compact coin), `views.css`; main `settings.js` + renderer `views/settings.js` (showLens, Open/hide Companion label), `main.js` (lens gating, hotkey capture/migration removal, live popup focusable/drag, identity-verified login with profile endpoint/UI gate/popup tracking), `login-verification.js` (profile classification + account identity matching), `window.js` (live window focusable), `live-popup.js`/`.css` (whole-header drag); tests; docs/version/notes for 1.0.10; `overlay-bundles.js` rebuilt.
- **Verified:** 563/563 tests; audit 126; validate:data 2/31; release-notes checker ok. Source smoke `SMOKE_OK` 84 captures/0 renderer errors/99 true flags/Price 220/58 ms; `livePopupControlsOk: true`; inspected `nyxih-price.png` (`3 Divine`/`1 Divine`, no coin icons). Local `dist-125/Nyxih-1.0.10-setup.exe` (145,525,530 bytes; SHA-256 `E5E9215D...12BF3ECF`) installed as 1.0.10.0; installed smoke `SMOKE_OK` Price 289/67 ms / 0 renderer errors. State backed up in `.smoke/backup-110d-20261219-0210` and restored; Regex 2 files identical; custom Highlight role preserved; 1.0.10.0 relaunched.
- **Login diagnosis:** fresh-profile Electron probe confirmed the GGG login page immediately sets an anonymous `POESESSID` cookie with no `__POESESSION` token. The old PoE 2 flow treated that cookie as a completed legacy login and skipped to pathofexile2.com, so email/Steam login only created the new-site session. The final design verifies `/api/profile` identity (browser context, session.fetch or profile fallback), compares account discriminators and every character row, gates the UI until final verification, allows/tracks HTTPS provider popups, and backs off on 429/5xx. Needs a real fresh-login/Steam retest by the user/streamer.
- **Commit / push:** release `4b63d9ad`; tag `v1.0.10`; CI run 50424670380 success (4m53s); release https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.10. CI assets: setup 145,538,180 bytes SHA-256 `82a21af3...f6f1dda19ca1`, portable 129,889,343 bytes SHA-256 `8095f78c...d7cd67`, blockmap 152,135, latest.yml 342 (version 1.0.10, installer 145,538,180; SHA-512 verified). Custom notes published; release page HTTP 200. User requested publish for real feedback.
- **Open / next:** none blocking; 1.0.10 is latest. Real fresh-account email/Steam login retest feedback may require a 1.0.11 hardening fix.
- **Notes:** smoke harness expects default theme roles and lens visible; user state is temporarily adjusted and restored. The login window now allows and tracks sandboxed HTTPS provider popups; Steam can use its same-window redirect or a provider popup.

## 2026-12-18 — 1.0.9 released: cleaner request dialog, green GGG button, Nyxih Blue + in-game currency/rarity colours
- **Task / why:** remove buyer-facing whisper/code/one-click/copy clutter from the Send request dialog; make the Companion logged-in GGG button matte green; make Nyxih Blue use matte blue buttons and matte-orange warnings / green positives / red negatives; match in-game currency and rarity colours, and make Price Check compact listing prices use the Services card size.
- **Changed:** `services-window.js` (compact request modal, removed whisper block/code/info/Copy whisper and copy action; green positive actions), `services.css` (`.svc-btn-positive`), `account.js` (red Log out), `base.css` (green `.topbar .ggg-account-btn.is-logged-in`), `shared/themes.js` (Nyxih Blue button `#476c90`, highlight/currency `#a99c80`, warn `#c9855a`; dark rarity magic `#7996fc`, rare `#fcdf54`, unique `#ee6815`, currency `#a99c80`; `--currency-text`), `tokens.css`, `views.css`/`search.css`/`search-ggg.css`/`live-popup.css`/`market.css`/`windows.css` (currency colour everywhere; compact Price Check listing prices use the Services 17px/16px style; rarity colours), `main.js` (smoke colour expectations), tests incl. `currency-style`, docs, `Documentation/media/services-request.png`, version/notes. **No theme rename** — Nyxih Blue stays.
- **Verified:** 556/556 tests; audit 126; validate:data 2/31; release-notes checker ok. Source smoke `SMOKE_OK` 84 captures/0 renderer errors/Price 199/57 ms; Services modal/send/fallback, Appearance/theme UI and Search card flags true (user's saved Highlight role temporarily cleared for the harness, then restored). Local `dist-121/Nyxih-1.0.9-setup.exe` (145,520,810 bytes; SHA-256 `E861E30C...C433305C`) installed as 1.0.9.0; installed smoke `SMOKE_OK` Price 266/61 ms, 0 renderer errors. State backed up in `.smoke/backup-109c-20261218-2345` and restored; Regex 2 files identical; 1.0.9.0 relaunched.
- **Commit / push:** release `10befd23`; tag `v1.0.9`; CI run 50405189940 success (4m12s); release https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.9. CI assets: setup 145,533,502 bytes SHA-256 `36ddc45f...cb4f6b`, portable 129,884,007 bytes SHA-256 `5894941c...643197`, blockmap 152,122, latest.yml 339 (version 1.0.9, installer 145,533,502; SHA-512 verified). Custom notes published; release page HTTP 200. User confirmed with "PERFECT".
- **Open / next:** none blocking; 1.0.9 is the latest release. 1.0.8 is superseded.
- **Notes:** other premade themes keep their normal button/highlight colours; Nyxih Blue is the only theme whose button/highlight defaults change. Dark-theme and fixed GGG-card rarity colours now use sampled in-game values; light themes keep their deeper game colours. Currency text uses the in-game currency tone.

## 2026-12-18 — Release 1.0.8 (Price Check quality, PoE 2 jewels, Pale/OCR, single-flight screen snips)
- **Task / why:** add a checkable quality filter; make PoE 2 unique jewels and Pale Sovereign's Demand reliable without burning live requests. Follow-up feedback: Pale affinity lines appeared as runes, corrupted OCR was priced against the wrong market, Pale should search both corrupted/clean copies, and one Selection appeared to launch several searches.
- **Changed:** `src/renderer/js/views/price.js`, `price-window.js` (Qlt. toggle, budget display), `src/main/trade/client.js` (quality specs, Pale affinity explicit override, Pale corrupted-open default, runtime-only layouts, apostrophe name repair), `query.js` (per-game quality group), `item-parser.js`, `matrix/engine.js`, `ocr.js`/`ocr/item-text.js` (apostrophes + Corrupted/etc. flags), `rate-budget.js`, `main.js` (single-flight Alt+S snips), tests/audit/docs/version files. 24 files, 702 insertions.
- **Verified:** 554/554 tests; 126 audit checks; validate:data 2 valid/31 warnings; source smoke `SMOKE_OK` 84 captures/0 renderer errors/Price 235/76 ms; installed smoke `SMOKE_OK` Price 229/64 ms/0 renderer errors (four benign registry-key stderr lines). User state backed up/restored before/after smoke (`.smoke/backup-108-20261218-213654`); Regex 2 files byte-identical; local dist-117 installed as 1.0.8.0 and relaunched.
- **Commit / push:** release `b9e13960`; tag `v1.0.8`; CI run 50384480317 success (5m5s); release https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.8. CI assets: setup 145,527,667 bytes SHA-256 `7b0980e7...bde6ddac`, portable 129,879,558 bytes SHA-256 `a2643e65...ef8d0`, blockmap 152,202, latest.yml 339 (version 1.0.8, installer 145,527,667; SHA-512 verified). Custom notes published; release page HTTP 200.
- **Open / next:** none blocking for 1.0.8. 1.0.7 is superseded.
- **Notes:** no backend deploy needed; no live GGG search/fetch requests used for verification. The local `dist-117` setup SHA-256 is `E2CDB7...15B6E06`; CI assets differ by packaging as expected.

## 2026-12-18 — 1.0.7 released: instant travel, reliable account data, Services identity, AFK/green polish
- **Task / why:** after 1.0.6 shipped, the user found instant travel missing, the account list empty, Services identity showing a login prompt/Display-name/Show-level fields, travel slow with no inline sold feedback, stale AFK in Services, and a brass Trade account label.
- **Changed:** `ggg-session.js` loads `/my-account/overview` for PoE2 characters + waits for cache; main dual login (legacy www login → new-site redirect), persistent cookies/localStorage flush, local `ggg-account-cache.json` fallback, logout clears both realms + cache/roster, faster travel check, inline travel/sold status in `search.js` + `search-ggg.css`, Services identity follows Companion selection with duplicate fields removed, Trade auth green, `[WINDOW] Gained focus` clears stale AFK (plus prime rule), tests/docs/audit updated; version 1.0.7.
- **Verification:** 546/546 tests; audit 126; validate:data 2 valid/31 warnings; release-notes checker ok; real-session probe returned 4 characters via the account page and `latestAfkMode` now false for the live log (last AFK ON 18:30, focus gained later). Local dist-113 built/installed 1.0.7.0 (SHA-256 `cc5351...f8f`); user confirmed the visible build and asked to publish. Smoke: earlier run `SMOKE_OK` with Services identity flags; two later runs failed only the pre-existing lens cursor/focus timing check while the user's game was foreground.
- **Commit/publish:** `cb4df9a6` Release Nyxih 1.0.7; tag `v1.0.7`; CI 50364623892 success; release https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.7. Assets: setup 145,525,013 (SHA-256 `5a90b39f...b116`), portable 129,878,189 (`132c9701...c63`), blockmap 152,175, latest.yml 339 (1.0.7). 1.0.6 release page marked superseded. Follow-up release-record commit after this entry.
- **Open:** none required. Optional future: make the smoke lens cursor/focus check resilient to real-game foreground; add direct UI test for inline sold state.

## 2026-12-18 — 1.0.6 live-feedback pass: real GGG site-session login, Services/Price/Client.txt fixes
- **Task / why:** user's live test still showed "Waiting for GGG login" after GGG's page was logged in; Services identity still had `services.nyxih.com` and Contact IGN; its login button only closed the modal; Trade auth label was cut and search bar too long; price check falsely complained about rate limits and listing detail opened to the top; Client.txt finding/scanning needed to be unconditional.
- **Root cause found:** the signed-in site stores an internal-scope JWT (`__POESESSION`, scope `internal:poe2`) and the real 4-character cache (`common.characters-pcache`) in localStorage; direct `api.pathofexile.com` returns 401 (internal token, no public OAuth app) and direct internal API calls are Cloudflare-challenged (429 HTML). Existing cookie/API polling could never see a successful login.
- **Changed:** new `src/main/trade/ggg-session.js` reads localStorage through the live login window or a hidden same-origin reader; `validatedLoginStatus`/`loadServicesCharacters` use `fetchGggAccountCharacters`; `mapSiteCacheCharacters` filters alive/current-realm and marks latest; logout closes reader + login before clearing; Services labels/host/contact/focus fixes; Trade header CSS; Price listing scroll preservation + Cloudflare-challenge exclusion from 180s refusal; chunked older-log identity scan + new background disk discovery (`game/log-discovery.js`); tests/audit/docs/smoke updated.
- **Verified:** tests 542/542; audit 126; source smoke SMOKE_OK (servicesIsolation/accountView/Services-open-GGG/price scroll/search all true, 0 renderer errors); probes on the real session: site token true, 4 current-league characters, `validatedLoginStatus` loggedIn true; final build `dist-110/Nyxih-1.0.6-setup.exe` 145,509,464 bytes SHA-256 `7b10...06de8`, installed/launched 1.0.6.0. User settings + rate-limit restored from post-login backup.
- **Commit / push:** `01b08609` on `main`, pushed (prior 1.0.6 commits `98283411` + `dc809fef`). **Open / next:** user visible login/logout test + price-check confirmation, then tag/release. Qwen retired; no more Qwen work.
- **Notes:** don't print/copy the JWT or character cache into docs; site currently can return 502/403 during its own outage, which made smoke's live API checks flaky. Start smoke's search section with explicit PoE1 profile and robust waits.

## 2026-12-18 — 1.0.6 implemented: one GGG login, account view, GGG-only current-league lists
- **Task / why:** finish the central GGG login properly after Qwen's rail/cookie-only attempt failed: one login, real GGG account view, character name in Trade/Services, no Client.txt masquerading as characters, clean login every time, better Client.txt discovery.
- **Changed:** Companion top-bar `#ggg-account-btn` + new `views/account.js` (Refresh, Log out, Auto/manual dropdown, Locate Client.txt); PoE 2 login URL `/login?redir=/`; validated auth with clean-session reset before every login; `withActiveCharacter`; Trade/Services headers show character/Login and open the account view; Services identity/Post are GGG-only with login prompts; `selectCurrentLeagueCharacters` + deleted filtering + roster `latest`; all-drive/Epic/App Paths probes; tests/audit/smoke/docs/screenshots updated.
- **Verified:** tests 538/538 (including current-league selection); overlay audit 126; release-notes checker ok; `validate:data` 2 valid/31 warnings; source smoke `SMOKE_OK` (account view screenshot inspected; Services GGG identity flow, search and community checks passed; 0 renderer errors); final local NSIS build `dist-109/Nyxih-1.0.6-setup.exe` (145,500,780 bytes, SHA-256 `b104...f43ba`), installed and launched as 1.0.6.0; user state restored (`settings.json` identical to backup).
- **Commit / push:** `98283411` on `main`, pushed. **Open / next:** user must test live GGG login/current 4-character list; then tag/release (assets/notes/record). See `Memory/HANDOFF.md`.
- **Notes:** smoke's Trade Search now starts from an explicit PoE1 profile and polls suggestions (independent of saved profile/network timing); `ELECTRON_RUN_AS_NODE=1` is set in this harness—clear it before launching the installed app. Official latest remains 1.0.5.

## 2026-12-18 — Post-1.0.5 evidence: topbar false "logged in", 7 Client.txt fallback vs 4 GGG characters
- **Reported:** on 1.0.5, Companion topbar says `GGG · Logged in`, Services modal says log in (and points to central button); dropdown lists 7 entries all `· Client.txt` (old/deleted history) while the PoE 2 account has 4 characters. `Link identity` still shown because Services is unlinked (separate state). User budget 0.17 cent; no code started.
- **Docs updated:** `docs/QWEN-TASK-CENTRAL-GGG-LOGIN.md` (next fix now 1.0.6; latest evidence; Client.txt vs GGG separation; preserve 1.0.5 cleanup; tests/audit current state), `AGENTS.md`, this log. No code/tests/release.
- **Next (Qwen, per brief):** validated auth in main for topbar+Services+Trade; fix PoE 2 login so the 4 GGG characters load; don't show Client.txt fallback as the GGG account list; remove Trade login/logout buttons; move login to rail icon above Settings + central popup (GGG site login + Auto/manual list); current-league/deleted filter; Client.txt detection. Release 1.0.6 only after tests/audit/smoke + real account check.

## 2026-12-18 — Release 1.0.5 (Link identity cleanup; full GGG session reset on switch)
- **Reported:** Link identity view crammed GGG row with Log in/Switch buttons (both showed Waiting for login…; inactive); Switch auto-logged old account; not linked yet character list shown (fallback; suspected cookies).
- **Changed:** removed Services GGG login/switch buttons (central GGG Login stays in Companion topbar for now); GGG row shows status + Refresh, flex-wrap CSS; Client.txt labels; Log in/Switch calls full `tradeSearchLogout({})`; main clears all GGG cookies, apex+www origins, IndexedDB/service workers, saved roster; Client.txt repopulates current character. Docs/version/notes 1.0.5.
- **Verified:** 537 tests, audit 126, notes ok; source smoke captured/inspected clean identity modal (no buttons, no wrap) then failed at unrelated GGG-rate-limited PoE1 "Rain of Blades" check (meta rate limited; prior smoke runs); state restored/Regex identical; CI 50197953278 passed; assets verified; setup installed locally, 1.0.5 running. No installed smoke.
- **Commit / push:** `d76d7e18`; tag `v1.0.5`; release https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.5; record commit follows.
- **Open:** verify live account switch asks credentials (SSO may still auto-fill from GGG/password manager); full central rail icon/popup + character filter + Client.txt path is Qwen brief; smoke needs rerun when GGG rate limit clears.

## 2026-12-18 — Release 1.0.4 (central GGG login, refresh fixes, fresh roster/deleted filter)
- **Reported:** user's PC modal showed fallback `Kyro_SP` (no GGG tag) with "Log in to load…" and Log in did not update; no Switch button when logged out; loaded list still had old deleted characters; friend sees user's character list; user asked for a central GGG login in the Companion top bar.
- **Changed:** Companion topbar `#ggg-login` + app.js central login (status/account, login, switch, poll, refresh on login event); Services modal refreshes GGG on every open, login poll continues after modal close, Switch always shown when status exists; main drops old GGG/manual/Client fallback for any logged-in realm (plus legacy no-game entries when any GGG loads); GGG deleted/removed rows filtered; tests (537 total), audit/topbar tests, version/docs/notes 1.0.4.
- **Verified:** 537/537 tests; audit 126; validate:data 2/31; notes checker; source smoke `SMOKE_OK` 85 captures 0 errors Price 218/38; topbar screenshots 420/360 checked; state restored/Regex identical; CI `50193093736` passed after fixing audit expectation; assets verified; published setup installed locally (exit 0, 1.0.4 running). Installed smoke skipped (budget).
- **Commit / push:** tag `v1.0.4` at `ff9d39ec` (code `7bdd1cef` + audit fix); release https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.4; record commit follows.
- **Open:** friend still seeing user's list — local-only data; check shared GGG session/app profile/Windows user, and account shown by the new topbar button. Verify old deleted disappear after real GGG login; User-Agent suffix remains.

## 2026-12-18 — Release 1.0.3 (character list follows running game; fresh GGG login + switch)
- **Task / why:** friend logged in via GGG website but Services showed a list that was not his, and running PoE 2 must show only PoE 2 characters. Need a minimal fix so the list belongs to the account/game in use.
- **Changed:** `src/main/main.js` — GGG roster replaces old GGG/client entries (manual kept), defaults/latest/active scoped to running game, GGG list authoritative per realm (no fallback mixing), `logoutTradeAccount(game)` clears only that realm's cookies/storage and drops its saved GGG entries, ctx passes logout game. `src/renderer/js/services-window.js` — `rosterForGame` filters identity/Post, target-only login row, **Switch GGG account**, login clears target session before opening GGG login, Auto labelled newest character, Post follows its Game select. Tests (41 Services UI; 535 total), SERVICES UI/ONLINE/SERVICES docs, README/FEATURES/NOTICE/version/licensing/CHANGELOG, handbook/AGENTS/HANDOFF.
- **Verified:** tests 535/535; audit 126; validate:data 2 valid/31 warnings; notes checker ok; source smoke `SMOKE_OK` 85 captures/0 errors/Price 216/56 ms/servicesLink+isolation true; local build + silent install 1.0.3 (packaged main/UI hashes match); installed smoke exit 0, `SMOKE_OK`, stderr empty, Price 279/65 ms; state restored + Regex identical; installed 1.0.3 relaunched; CI `50184437669` passed; release assets verified (setup sha512 matches latest.yml, portable MZ); URLs 200; notes published.
- **Commit / push:** release `f73abd43`; tag `v1.0.3`; release https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.3; record commit follows (`Record the 1.0.3 release`).
- **Open / next:** `http.js` User-Agent still `Nyxih/1.0.0`; old docs banners; no backend change (v0.1.2). If list still wrong, confirm game realm + use Switch GGG account; inspect GGG payload before changing code.
- **Notes:** Login/Switch now always clears the target realm's old GGG session first; other realm/manual entries preserved. Full Trade Search logout still clears both realms. Version 1.0.4 is next.

## 2026-12-18 — PoE2 GGG character fetch confirmed live by user; docs updated
- **Task / why:** user reported that the PoE2 character fetch works live for them (after release-time local PoE2 session had been expired). Record the confirmation and close the open verification item in the handoff/handbook.
- **Changed:** `Memory/HANDOFF.md` (evidence + removed open verification item; remaining items renumbered), `docs/QWEN-OPERATIONS-HANDBOOK.md` §9 (both realms confirmed; remaining items), `AGENTS.md` follow-ups, `Development/CHANGELOG.md` 1.0.2 verification note, this log. No code/behaviour change.
- **Verified:** full tests 534/534; overlay audit 126/126; `git diff --check` clean. Docs-only change; user confirmation itself is the evidence for the PoE2 live fetch (the release-time evidence and remaining strict PoE1 live check are recorded in CHANGELOG/HANDOFF).
- **Commit / push:** docs commit on `main` (hash in `git log -1`); pushed to origin/main.
- **Open / next:** `http.js` User-Agent still `Nyxih/1.0.0`; old docs banners; no live-fetch verification gap. Next session: read remaining items in `Memory/HANDOFF.md`.
- **Notes:** user's confirmation resolves the last open verification item from 1.0.2.

## 2026-12-18 — docs: Bionic/Qwen operations handbook + current handoff
- **Task / why:** user's credit ran out for the month; local Qwen (Bionic) will handle small fixes/additions until next month. Needed complete, accurate operational docs so it can test, edit, release and document without mistakes, and so I can resume next month.
- **Changed:** added `docs/QWEN-OPERATIONS-HANDBOOK.md`; rewrote root `AGENTS.md` (current rules, accurate Client.txt/game-input invariants, Bionic notes, map, verification, release/Cloudflare pointers); rewrote `Memory/HANDOFF.md` current; added this log; added historical banners to stale `Memory/*`, `Development/TASKS.md`, `Documentation/ARCHITECTURE.md`, `Documentation/UPDATES.md`, `Documentation/DATA-SCHEMA.md`; added handbook links to README; fixed `version.json` notes wording and `docs/SERVICES-ARCHITECTURE.md` identity/privacy wording; updated `PRIVACY.md` for GGG account character loading; updated older Services UI text/test counts. (No code/behaviour changes, no new release.)
- **Verified:** docs-only pass: full tests 534/534, overlay audit 126/126, `git diff --check`; handbooks/links/paths checked against current 1.0.2 code and release records. No smoke/install run for a docs-only change.
- **Commit / push:** docs commit on `main` (hash in `git log -1`); pushed to origin/main.
- **Open / next:** PoE2 GGG character fetch live verification still open; stale `version.json` notes fixed here, `http.js` User-Agent remains `Nyxih/1.0.0` for a code release; confirm old Memory banners are present. Next session: read `Memory/HANDOFF.md` then handbook §9.
- **Notes:** user's local model runs through Bionic; Bionic may open another workspace folder — handbook/AGENTS emphasize `Get-Location` + absolute paths. Repo clean at start/end; user state untouched (no smoke run); installed 1.0.2 remains running.

## 2026-12-17 — Release 1.0.2 (Services from GGG account characters + dropdown; Client.txt/manual fallbacks; non-Steam)
- **Task / why:** friend logged into trade site but Identity fields stayed empty and Refresh did nothing; user asked for manual first link + saving recognised characters + post dropdown, then directed: require GGG login, use GGG account API for proper characters, choose from dropdown. Also non-Steam Client.txt discovery was requested for fallback.
- **Changed:** new `src/main/trade/account-characters.js` (PoE1 profile+character-window; PoE2 pathofexile2.com account characters); new `src/main/game/log-identity.js` (128 MB latest level-up scan + incremental + all-character roster); new `src/main/game/character-roster.js`; `main.js` resolver/loadServicesCharacters/selectServicesCharacter/manual wrappers/chooseClientLogPath/non-Steam running-log fallback; `settings.js` roster/activeCharacter + standalone probes; `live-bridge.js` status.characters; IPC/preload; `services-window.js` GGG dropdown/login buttons, Post character picker, manual/Client fallback, Locate Client.txt; `search-ggg.css` etc. were from 1.0.1; docs/tests/audit/smoke updated.
- **Verified:** full suite 534/534; audit 126; validate:data 2 valid/31 warnings; source smoke `SMOKE_OK` 85 captures/0 renderer errors/Price 218/56 ms/servicesLink true; local install + installed smoke `SMOKE_OK` stderr empty/Price 261/65 ms; live GGG PoE1 fetch verified (2 chars), PoE2 expired → loginRequired; CI `50174215868` passed; release assets verified (SHA-512 matches latest.yml, portable MZ); state restored/Regex identical; 1.0.2 installed and running.
- **Commit / push:** release `1c25ef2d`; record `58918b68`; pushed `main` + tag `v1.0.2`; release https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.2.
- **Open / next:** live PoE2 GGG character-list fetch not end-to-end verified (session expired); `version.json` notes/http User-Agent cleanup; see HANDOFF.
- **Notes:** no backend change (backend 0.1.2); GGG cookies remain local Electron session; SMOKE `servicesCharacters` returns `{skipped:true}` for settings isolation.

## 2026-12-17 — Release 1.0.1 (Price Check 20/no Load more; fixed Trade Search cards; green Invite)
- **Task / why:** user asked for exact APT parity (20 first, no Load more), Trade Search cards fixed-coloured regardless of theme with 70% black translucent fill, then per-zone transparency (middle 30% see-through, outside 50%) and fixed brown right-side text; also New request Invite green.
- **Changed:** Price Check `LISTING_DEFAULT/LISTING_MAX=20` parallel 10-batches, removed Load more UI/logic/helpers, fixed 10-row viewport; `search-ggg.css` fixed palette + per-zone rgba backgrounds + brown side text; `incoming-request.css` green invite; tests/audit/smoke/docs/version 1.0.1.
- **Verified:** tests/audit/smoke/installed smoke/CI/assets all passed; details in `Development/CHANGELOG.md` 1.0.1.
- **Commit / push:** release `bbb8b675`; record `685babc1`; tag `v1.0.1`; https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.1.
- **Open / next:** none (superseded by 1.0.2).
- **Notes:** backend unchanged.

## 2026-12-17 — Release 1.0.0 (first stable release)
- **Task / why:** first stable 1.0 (campaign companion/overlay, Price Check, Trade Search, Services 1.0 features, legal/docs pass).
- **Changed:** Services Post new simplification, seamless Price Check Load more (later removed in 1.0.1), black Trade Search cards (later made fixed-colour + translucent in 1.0.1), docs/licence safety pass, About/legal pages, version 1.0.0.
- **Verified:** tests/audit/smoke/installed smoke/CI/assets passed; details in `Development/CHANGELOG.md` 1.0.0.
- **Commit / push:** release `6ee08f92`; record `65df9751`; tag `v1.0.0`; https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.0.
- **Open / next:** superseded by 1.0.1/1.0.2.
- **Notes:** backend 0.1.2 deployed before 1.0.0 era.

---

## 2026-12-18 — 1.0.6 code complete, build blocked by Windows Defender EBUSY
- **Task:** Implement central GGG login + validated auth + character list fix for 1.0.6.
- **Changed:** 19 files (9 from previous agent + 10 from this session). See CHANGELOG for details.
- **Verified:** tests 47/47 (community-links + services-ui), 1/1 (licensing); overlay audit 126/126; validate:data 2/31; git diff --check clean.
- **Build:** blocked by persistent EBUSY lock on `dist\win-unpacked.tmp\resources\default_app.asar` — Windows Defender scanning the electron binary during extraction. Cannot resolve from this session.
- **Next:** User to build locally after closing Nyxih/Electron and adding project to Defender exclusions. Then test: rail icon status, central login popup, 4-vs-7 character fix, Trade/Services auth sync. After user approval: commit, tag, CI, release.
- **Open:** local build + install + live character check.

## Historical entries before 1.0.0
See `Development/CHANGELOG.md` (long history) and old `Memory/SESSION_LOG.md` / `Memory/DECISIONS.md` (historical, pre-2026-12-15). Do not treat old session logs as current.
