# Nyxih — project instructions (read this first)

**Canonical global rules:** `C:\AI\AI_Memory\AGENTS.md` (entry `C:\AI\AGENTS.md`, router `C:\AI\AI_Memory\ROOT_ROUTER.md`).
**Project root:** `C:\AI\Projects\Nyxih`
**Current published release:** **1.0.7** (2026-12-18) — release commit `cb4df9a6`, tag `v1.0.7`; 1.0.6 is superseded. **1.0.7** adds the restored instant-travel/trade session, reliable character-list loading from the GGG account page, local account/session persistence/cleanup, central Services identity selected in Companion, no Display-name/Show-level fields, inline travel/sold feedback, green Trade auth label and focus-aware stale-AFK clearing. Always verify from `package.json`, `version.json`, `git log`, and `Memory/HANDOFF.md` — never from conversation memory. The older login brief `docs/QWEN-TASK-CENTRAL-GGG-LOGIN.md` is marked superseded; the top-bar account-view design is the implemented one.

> **Qwen is retired (2026-12-18).** Do not assign new work to Qwen or route changes through it; continue directly. The `docs/QWEN-*.md` briefs and handbook are historical references only. Always run `Get-Location` and use absolute paths for this repo; read `Memory/HANDOFF.md` and the newest entries in `Memory/LOCAL_MODEL_LOG.md` before editing.
>
> Older `Memory/*.md`, `Development/TASKS.md`, and `Documentation/ARCHITECTURE.md` are partly historical. Where anything conflicts, this file + the handbook + current code/tests win.

## Bionic / local-model rules

- Read the relevant file(s) before changing them. Keep patches small and focused; no broad refactors or unrequested rewrites.
- Ask the user before: ambiguous scope, deleting/overwriting user data or docs, installing/changing dependencies, touching secrets/cookies/tokens, deploying the backend, cutting a release/tag, force-pushing, or anything with irreversible effects.
- **Never claim a test, audit, build or smoke passed unless you ran it and read the output.** If you cannot verify something, say exactly that.
- If a job is beyond what you can verify (live game, Cloudflare dashboard, login, unknown data format), stop, record the blocker in `Memory/LOCAL_MODEL_LOG.md`, and tell the user.
- Work only in the repositories the user asked about. The public app repo is `C:\AI\Projects\Nyxih`; the private backend is `C:\AI\Projects\nyxih-services` and is touched only for explicit backend/Cloudflare tasks.
- After every job, append a short entry to `Memory/LOCAL_MODEL_LOG.md` (what changed, files, how verified, commit, next steps). On releases also update `Development/CHANGELOG.md`, `Memory/HANDOFF.md`, `README.md`, `docs/FEATURES.md`, `NOTICE.md`, `test/licensing.test.mjs` and `version.json`.

## Invariants — do not break

1. **No game memory, game files, process injection, packets or automated gameplay.** The only game inputs are the game's own `Client.txt` (read-only passive watcher plus explicit refresh), user-initiated clipboard/screen reads, and explicit game actions (one copy/chat/travel/Services/Regex action per user press/click). No loops, macros, auto-retries, movement or clicks.
2. **`Client.txt` is passive and local.** The campaign tracker and Services log bridge tail it while Nyxih runs (documented in `PRIVACY.md` and `Documentation/TOS-NOTES.md`). Do not add continuous clipboard/screen polling or any new file readers for game information.
3. **Services identity is intentionally not GGG-OAuth verified.** Characters come from the GGG website's signed-in account list (using the local GGG session); Services identity follows the character selected in the Companion GGG account view, and Post new uses the live GGG roster. The old manual/Client.txt character fallback is gone. Only the selected character/level and explicit profile fields go to Nyxih Services. GGG session cookies never go to `services.nyxih.com`. No secrets in either repo. **Realm scope (1.0.3):** the dropdown/login row follow the running game (Post new follows its Game select); GGG is authoritative for a realm when available; Log in/Switch clears that realm's old session first and never silently reuses another account.
4. **`%APPDATA%\Nyxih` and `%LOCALAPPDATA%\Programs\nyxih` are user/install state.** Settings, caches, tokens and progress live in `%APPDATA%\Nyxih`; never write beside the executable or into `resources\app`. Never edit installed files in place — build and install a setup.
5. **Legal/notice:** GPL-3.0-only; keep `LICENSE`, `NOTICE.md`, `PRIVACY.md`, `SECURITY.md`; keep the non-affiliation disclaimer visible. Fonts/attribution are settled — do not revisit licence/font decisions unless the user asks.
6. **Update chain:** do not rename the repo, `main` branch, artifact patterns (`Nyxih-<ver>-setup.exe`, `portable.exe`, blockmap, `latest.yml`), `appId`, or update URLs. `latest.yml` is mandatory for updates. `version.json` and `test/licensing.test.mjs` are version-coupled; keep them in sync on every release.
7. **Tests are the safety net.** Do not delete/skip tests to make a change pass. Update a test only when the intended behaviour genuinely changed, and explain why. `npm run smoke` is required for UI changes; it mutates real user state, so back up/restore first (see handbook).

## Verify — the minimum bar

```powershell
Set-Location 'C:\AI\Projects\Nyxih'
$env:ELECTRON_RUN_AS_NODE = $null    # always before Electron/smoke/build
node --test test/*.test.mjs           # full suite: 546 tests in the 1.0.7 tree (537 at 1.0.5); there is NO `npm test`
node scripts/overlay-input-audit.cjs  # 126 checks at 1.0.2
npm run validate:data                 # 2 files valid, 31 expected duplicate-zone warnings at 1.0.2
git diff --check
```

- For UI or window changes: **also run `npm run smoke`** (backup user state first, read the handbook smoke section, expect `SMOKE_OK` and 0 renderer errors; inspect changed `.smoke/nyxih-*.png` captures).
- For a release: full tests + audit + release-notes checker + source smoke + local build/install smoke + CI + asset checksum checks. Follow the exact checklist in `docs/QWEN-OPERATIONS-HANDBOOK.md`.
- Read failures; don't paper over them. If a test seems wrong, quote it and ask the user before changing its expectation.

## Git / GitHub / release / Cloudflare — short version

- Repo: `https://github.com/Kyro-Sohlen/nyxih` (public, default `main`); backend: `Kyro-Sohlen/nyxih-services` (private, local `C:\AI\Projects\nyxih-services`). `gh` is logged in as `Kyro-Sohlen` via keyring; never print tokens/cookies.
- Daily work: small commit on `main` → `git push origin main`. Do not force-push, rewrite history, delete tags/releases, or move published tags.
- Release: bump `package.json`/lock, `version.json`, `NOTICE.md`, `README.md`, `docs/FEATURES.md`, `test/licensing.test.mjs`, `Development/CHANGELOG.md`; write `.smoke/release-notes-<ver>.md` and run `node scripts/check-release-notes.mjs`; verify; commit `Release Nyxih <ver>`; push; tag `v<ver>`; push tag; watch CI; download/verify assets; publish custom notes with `gh release edit`; record sizes/checksums/CI/URLs in CHANGELOG; commit `Record the <ver> release`.
- **CI does not run the full test suite** — it runs `validate:data`, `audit:overlay`, builds and attaches assets. Run all tests locally before tagging.
- Cloudflare: **not in the public repo.** Worker + D1 source and deploy/rollback runbook live in `C:\AI\Projects\nyxih-services` (`docs/SERVICES-DEPLOYMENT.md`). Read its README/runbook before any deploy; use `npx wrangler whoami` → `npx wrangler deploy`; migrations only via new `migrations/000N_*.sql` + `wrangler d1 migrations apply nyxih-services --remote`; never edit an applied migration; never commit tokens, D1/account IDs or Worker version IDs to the public repo. No backend deploy is needed for client-only changes (1.0.2 and 1.0.3 changed no backend).

## Map (current)

| Path | What |
| --- | --- |
| `src/main/main.js` | lifecycle, hotkeys, all window orchestration, Services runtime, huge `--smoke` harness |
| `src/main/window.js` | BrowserWindow construction/bounds for companion, lens, price, search, Services, popups, etc. |
| `src/main/settings.js` | defaults/sanitise/atomic save; Client.txt path probes (Steam, standalone drives, registry, running exe) |
| `src/main/ipc.js`, `src/preload/preload.js` | complete renderer↔main allowlist |
| `src/main/game/` | `log-watcher`, `campaign-tracker`, `service`, `identity`, `log-identity`, `character-roster`, `area-index` |
| `src/main/trade/` | `client`, `search-service`, `live-search`, `http`, `item-parser`, `query`, `account-characters`, `unique-layouts`, … |
| `src/main/services/` | `live-bridge`, `log-bridge`, `incoming`, `api`, `token-store`, `smoke-transport` |
| `src/main/data/` | campaign loader, matrix engine (`matrix/engine.js`, `schema.sql`) |
| `src/renderer/js/` + `views/` + `styles/` | vanilla ES-module UI; `services-window.js`, `search.js`, `price-window.js` are the big ones; no bundler/build step |
| `data/` | PoE1/PoE2 campaign/guide JSON + local SQLite matrices; `game/` and `poe2/pob/` are ignored local snapshots |
| `test/` | 74 `*.test.mjs` files + fixtures; full run is `node --test test/*.test.mjs` |
| `scripts/` | data builders/audits, release-notes checker, installer, probes |
| `docs/` | authoritative current specs; see **`docs/QWEN-OPERATIONS-HANDBOOK.md`** |
| `Memory/` | handoff + changelog journal; older files are historical |
| `.github/workflows/release.yml` | tag-triggered Windows build + GitHub release |
| `.smoke/` (ignored) | smoke captures/reports, release-asset checks, local harnesses — never commit |
| `dist/` (ignored) | build artifacts |

## Current state / where to start next session

Read **`Memory/HANDOFF.md`** (current snapshot, release links, verification evidence, open items) and **`Memory/LOCAL_MODEL_LOG.md`** (what happened since). Then `docs/QWEN-OPERATIONS-HANDBOOK.md`, `Development/CHANGELOG.md` (top entries), and the docs for the area you are changing.

Known current follow-ups (details in handbook): 1.0.5 cleaned Link identity (no duplicate GGG buttons, `· Client.txt` labels) and full GGG session/roster reset on Log in/Switch. Still broken: topbar `GGG · Logged in` is cookie-only while Services sees PoE 2 login required; dropdown shows 7 Client.txt fallback chars instead of the 4 real GGG characters; Trade Search still has its own login/logout buttons; central rail icon/popup not built. See `docs/QWEN-TASK-CENTRAL-GGG-LOGIN.md` — this is the next fix, release 1.0.6. `src/main/trade/http.js` User-Agent still says `Nyxih/1.0.0`; older docs are historical. Do not guess at gameplay/data facts — check authoritative docs/tests.
