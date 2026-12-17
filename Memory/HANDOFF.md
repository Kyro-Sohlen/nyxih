# Nyxih — current handoff (for the next session)

**Last updated:** 2026-12-18 (Europe/Budapest)
**Current release:** **Nyxih 1.0.2** — released 2026-12-17 22:40 UTC
**Repo:** `C:\AI\Projects\Nyxih` — `main` at record commit `58918b68`; release commit `1c25ef2d`; tag `v1.0.2`
**Release:** https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.2
**Installed app:** 1.0.2 at `%LOCALAPPDATA%\Programs\nyxih\Nyxih.exe` (running at handoff; 8 processes)
**Read first next time:** `AGENTS.md` → `docs/QWEN-OPERATIONS-HANDBOOK.md` → `Memory/LOCAL_MODEL_LOG.md` (newest entries) → this file.

> Old files in `Memory/` (`PROJECT_MEMORY.md`, `KNOWN_ISSUES.md`, `SESSION_LOG.md`, `DECISIONS.md`) and `Development/TASKS.md` / `Documentation/ARCHITECTURE.md` are historical (Nov–Dec 14). They may describe a 3-window app, M1 milestones, or behaviours that no longer exist. They carry a historical banner; use this handoff and the handbook instead.

## What 1.0.2 contains

This release line includes everything from 1.0.1 plus the new Services identity work:

- **Services identity from GGG account characters + dropdown.** The identity modal loads the logged-in account's characters from GGG through the existing trade-login session:
  - PoE1: `/api/profile` + `/character-window/get-characters`.
  - PoE2: `pathofexile2.com/internal-api/my-account/characters?realm=poe2&meta=latestCharacterId`.
  - Missing/expired sessions show **Log in to Path of Exile / Path of Exile 2** buttons; characters load after login.
  - Character dropdown in the identity modal; **Post new → Character shown to buyers** dropdown switches the active character (or Auto = newest GGG character). Roster saved in `settings.services.characters`; active override in `settings.services.activeCharacter`.
  - **Fallbacks:** first-time manual Character + Level entry saved to roster; latest level-up anywhere in the Client.txt scan (128 MB, beyond the 256 KB campaign tail) + local increments; `Refresh from Client.txt`; `Locate Client.txt…`; non-Steam standalone path probes (C–H standalone folders, uninstall registry, running game folder).
  - Link/Save never sends missing/invalid/stale values; manual selections are validated and saved by main before the bridge links/updates.
- **1.0.1 changes included:**
  - Price Check fetches **20 listings** first (two parallel 10-batches) and has **no Load more**; fixed 10-row viewport scrolls; preview/final window heights match.
  - Trade Search cards have **fixed GGG colours** in all themes, per-zone translucent backgrounds (middle 70% opaque / 30% see-through; art + trade columns 50% / 50%), and fixed right-side brown text.
  - Services **New request** popup **Invite** is green.
- **Backend:** no change in 1.0.2. Nyxih Services backend is **0.1.2**; GGG character fetching is local (cookies stay in Electron's session, never sent to Services).
- **Docs:** README status 1.0.2, FEATURES 1.0.2, CHANGELOG 1.0.2, NOTICE updated; Services docs updated; AGENTS.md rewritten current; handbook added; older Memory/TASKS/ARCHITECTURE marked historical.

## Verification evidence (at handoff)

- **Full tests:** `node --test test/*.test.mjs` → **534 pass / 0 fail**, 73 test files.
- **Overlay audit:** `node scripts/overlay-input-audit.cjs` → **126 checks pass**.
- **Data validation:** `npm run validate:data` → `2 file(s) valid, 31 warning(s)` (duplicate-zone warnings are expected; exit 0).
- **Source smoke:** `SMOKE_OK`, **85 captures**, 0 renderer errors, `SMOKE_PRICE_OPEN` 218 ms / 56 ms, `servicesLinkOk: true`, `searchCardOk` + `searchCardLightOk` true, 0 hotkey failures at 1.0.2 verification.
- **Installed 1.0.2 smoke:** `SMOKE_OK`, **stderr 0 bytes**, Price first 261 ms / reopen 65 ms.
- **Live GGG check:** PoE1 login returned account characters from GGG (2 characters, classes/levels, newest marked latest); PoE2 session was expired → `loginRequired` (correct UI path). **PoE2 character fetch is not yet live-verified end-to-end.**
- **CI:** run `50174215868` passed for tag `v1.0.2`; release assets verified: setup 145,503,630 bytes / SHA-512 matches `latest.yml`; portable 129,863,231 bytes MZ; blockmap 152,164 bytes; latest.yml 339 bytes; URLs 200.
- **User state:** restored after tests; `Documents\Nyxih\Regex` byte-identical (2 files); installed 1.0.2 relaunched.
- Details/records: `Development/CHANGELOG.md` 1.0.2, `docs/QWEN-OPERATIONS-HANDBOOK.md` §9, `Memory/LOCAL_MODEL_LOG.md`.

## Open items / things to verify next session

1. **Verify PoE2 GGG character fetch live** after logging in to `pathofexile2.com` in the trade login: open Link identity; confirm `GET https://pathofexile2.com/internal-api/my-account/characters?realm=poe2&meta=latestCharacterId` returns `{data:[{id,name,level,class|className,league}], meta:{latestCharacterId}}` and the Character dropdown works; if the response shape changed, adapt `src/main/trade/account-characters.js` + tests (keep 401/403 → loginRequired fallback). PoE1 is already live-verified.
2. **Small stale metadata (safe follow-up):** `src/main/trade/http.js` User-Agent still says `Nyxih/1.0.0` while the app is 1.0.2; consider bumping it to the app version on the next release (don't break tests/licensing). `version.json` `notes` was refreshed for 1.0.2 during the 2026-12-18 docs pass (version/downloads unchanged).
3. **Older docs remain partly historical** (`Memory/KNOWN_ISSUES.md`, `Memory/PROJECT_MEMORY.md`, `Memory/SESSION_LOG.md`, `Development/TASKS.md`, `Documentation/ARCHITECTURE.md`, `Documentation/UPDATES.md`). They have banners pointing here; do not "correct" the current app to match them.
4. `release-notes-0.80.74.md` at repo root is an old leftover — ignore it. 1.0.1/1.0.2 release notes live on GitHub + CHANGELOG; `docs/1.0.0.md` is historical and the only packaged release doc.
5. Old price-result fixtures may still contain `listingLimit:10`/`canLoadMore:true`; Price Check no longer uses Load more and tests don't depend on those fields. Don't edit fixtures blindly.
6. Cloudflare backend resource IDs/rollback targets live only in private `C:\AI\Projects\nyxih-services\docs\SERVICES-DEPLOYMENT.md`; do not copy them into the public repo. No backend deploy is pending.

## Next session — safe start

```powershell
Set-Location 'C:\AI\Projects\Nyxih'
$env:ELECTRON_RUN_AS_NODE = $null
git status --short
git log -5 --oneline
node --test test/*.test.mjs
node scripts/overlay-input-audit.cjs
```

Then read `docs/QWEN-OPERATIONS-HANDBOOK.md` for the task area and follow its checklists. If the user asks for a new fix/feature, bump to the next version only when doing a release; see handbook §6. If the user asks for backend/Cloudflare work, read the private repo runbook first (handbook §7).

## Decisions / constraints to preserve

- GPL-3.0-only; fonts/attributions settled — do not revisit licence/font changes unless user asks.
- No game memory/game files; Client.txt is read passively (documented); game input only on explicit user action. No payment/account automation.
- Trade Search GGG cards stay fixed-colour + per-zone transparency; do not turn them back into theme variables.
- Price Check first page is 20 listings, no Load more.
- Services identity: GGG account characters primary; manual + latest Client.txt level-up fallback; roster/dropdown selection; no GGG cookies to Services.
- User preferences: casual/direct; dislikes loading flashes/flicker and black-edge artifacts; wants real verification and screenshots; likes being asked when a choice changes outcome.
