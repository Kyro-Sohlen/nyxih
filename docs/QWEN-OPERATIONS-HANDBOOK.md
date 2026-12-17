# Nyxih — Local Model / Bionic Operations Handbook

**Audience:** local Qwen 3.6 35B running through **Bionic** on this PC, and any future AI or human taking over maintenance.
**Current snapshot:** 2026-12-18, Nyxih **1.0.3**, release commit `f73abd43` (`Release Nyxih 1.0.3`), release tag `v1.0.3`.
**Canonical entry instructions:** `AGENTS.md` in the repo root. Global machine rules: `C:\AI\AI_Memory\AGENTS.md` (entry `C:\AI\AGENTS.md`, router `C:\AI\AI_Memory\ROOT_ROUTER.md`).
**Repo root:** `C:\AI\Projects\Nyxih`
**Private backend repo:** `C:\AI\Projects\nyxih-services` (Cloudflare Worker + D1; only when the task is explicitly backend/Cloudflare work).

This handbook is the full runbook: how Nyxih is built, how to fix bugs and add features/items safely, how to test, how Git and GitHub releases work, how Cloudflare is deployed, what is currently true versus what is stale in older docs, and how to leave a clean handoff for the next session.

> **Read order for a new session / after a restart:**
> 1. `AGENTS.md` (root)
> 2. `Memory/HANDOFF.md` (current state + open items)
> 3. `Memory/LOCAL_MODEL_LOG.md` (what changed since the last handoff — newest first)
> 4. This handbook (at least sections 1–6 before editing; the relevant task section after that)
> 5. The specific docs/tests for the area you are changing.
>
> **Source-of-truth priority when documents disagree:** current code + current tests + current release assets → this handbook / `AGENTS.md` / `Memory/HANDOFF.md` → top of `Development/CHANGELOG.md` / `README.md` / `docs/FEATURES.md` → older `docs/` → old `Memory/*.md` / `Documentation/ARCHITECTURE.md` / `Development/TASKS.md` (historical). The chat transcript is not a source of truth.

---

## 1. Bionic / local-model ground rules

1. **Check where you are.** Bionic can start in another workspace. Run `Get-Location`; if it is not `C:\AI\Projects\Nyxih`, run `Set-Location 'C:\AI\Projects\Nyxih'`. Use absolute paths in commands. Bionic auto-loads the workspace `AGENTS.md`; this repo's `AGENTS.md` is authoritative for Nyxih.
2. **Read before editing.** Use file-read tools (not `Get-Content` piped into assumptions) and check current `git status`.
3. **Small steps.** Fix one problem or add one small feature per job. Do not reformat, rename, or refactor unrelated code. Do not update dependencies unless the task requires it and the user approves.
4. **Ask when a choice changes the outcome.** Ask the user before: deleting/overwriting user data or docs; changing dependencies; touching secrets/cookies/tokens; deploying the backend; cutting a release; force-pushing; changing data sources/game IDs; anything hard to reverse.
5. **Never invent facts about the game, data, or release state.** Read the files, run the command, or say you could not verify it. Do not tell the user "done" without verification.
6. **Verification must be real.** Run the commands in section 5 and read the output. For UI work run smoke and inspect the PNGs if your tools can read images; if Bionic cannot open images, rely on `report.json` flags plus source/tests, and say that images were not visually inspected.
7. **Never touch secrets or print them.** No cookies, tokens, passwords, DPAPI blobs, admin tokens, or private account details in chat, logs, docs, commits or screenshots.
8. **Leave the repo tidy.** Do not leave uncommitted half-edits or dead temporary files in the repo. Local harnesses/logs belong in ignored `.smoke/`. Commit only intended files.
9. **Record the work.** Append to `Memory/LOCAL_MODEL_LOG.md`; update `Memory/HANDOFF.md` when state changes; update `Development/CHANGELOG.md` and version files for a release.
10. **If blocked, stop.** Write what is blocked and what you tried in `Memory/LOCAL_MODEL_LOG.md` and tell the user. Do not guess at a fix for live game data, Cloudflare, or login flows.

### Safe without asking vs ask first

| Safe (when in scope) | Ask the user first |
| --- | --- |
| Read files, docs, tests, git log/status/diff | Delete/overwrite user files or existing docs |
| Add/edit a focused test + implementation | Change dependencies, lockfile, Electron version, installer config |
| Run local tests, audit, validate:data | Run `npm run smoke` or install a build (touches real `%APPDATA%` state) |
| Commit/push a small fix to a normal feature branch/`main` after tests | Force-push, rewrite history, delete/move tags or releases |
| Update CHANGELOG/HANDOFF/log for work done | Cut a new release/tag or deploy Cloudflare/backend |
| Ask a clarifying question | Touch tokens/cookies/secrets or the private backend |

---

## 2. Machine and repository facts

### This PC (verified at 1.0.3)

- Windows 10/11, PowerShell (`pwsh`). Timezone **Europe/Budapest**. Dates in docs usually local; release assets/CI are UTC. Current date at this handoff: **2026-12-18**.
- Node **v26.13.0**, npm **11.20.0**, Git **2.55.0.windows.3**, GitHub CLI (`gh`) **2.96.0**, Electron **45.6.1** (installed in repo).
- **The shell environment has `ELECTRON_RUN_AS_NODE` set.** It makes `electron.exe` run as Node and the app silently never opens. Always run before Electron/smoke/build:
  ```powershell
  $env:ELECTRON_RUN_AS_NODE = $null
  ```
- Repo: `C:\AI\Projects\Nyxih`, remote `https://github.com/Kyro-Sohlen/nyxih.git`, branch `main`, public, GPL-3.0-only.
- Installed app: `%LOCALAPPDATA%\Programs\nyxih\Nyxih.exe`; packaged app files at `%LOCALAPPDATA%\Programs\nyxih\resources\app` (`asar: false`). Installed version at handoff: **1.0.3** (running).
- User state: `%APPDATA%\Nyxih` (`C:\Users\<user>\AppData\Roaming\Nyxih`) and `%USERPROFILE%\Documents\Nyxih` (notes/regex default library; Configurable in Settings). Never edit these directly except in the controlled backup/restore workflow.
- Game logs: configured path is `settings.clientLogPath`; read it from `%APPDATA%\Nyxih\settings.json` or the Services/Companion status. On this machine at handoff the active log is the Steam PoE2 log (several MB, game running, file locked for some tools; Node `fs` can read it). Never assume a fixed path in code; auto-detection/probe + Locate Client.txt exist.
- Git author identity: `Sarn contributors <sarn@users.noreply.github.com>`; `core.autocrlf=true` (LF→CRLF warnings are normal; do not mass-convert line endings).
- GitHub CLI is authenticated as account `Kyro-Sohlen` via keyring, scopes include `repo`; HTTPS remote. Do not print tokens or cookies.
- Private backend repo: `C:\AI\Projects\nyxih-services` (remote `https://github.com/Kyro-Sohlen/nyxih-services.git`, private, single current commit `a5609fc` at handoff). Its `docs/SERVICES-DEPLOYMENT.md` holds Cloudflare resource IDs and the authoritative deploy/rollback runbook. **Never copy Cloudflare/D1/account IDs, Worker version IDs, or secrets into the public repo.**

### Top-level layout

```text
C:\AI\Projects\Nyxih
├─ AGENTS.md                  current project instructions for AI agents (read first)
├─ README.md                  public overview + status history
├─ NOTICE.md PRIVACY.md SECURITY.md LICENSE
├─ package.json / package-lock.json / version.json
├─ src/main/                  Electron main process (CJS) + smoke harness
├─ src/preload/preload.js     contextBridge allowlist
├─ src/renderer/              vanilla ES modules + HTML + CSS; no bundler/build step
├─ src/shared/themes.js       shared theme definitions used by main + renderer
├─ data/                      campaign/guide JSON + local SQLite matrices + ignored snapshots
├─ test/                      74 `*.test.mjs` files + `fixtures/`
├─ scripts/                   data builders/audits, release-notes checker, probes, installer
├─ docs/                      current documentation (this handbook lives here)
├─ Documentation/             older docs + TOS notes + update notes + media (some historical)
├─ Development/               CHANGELOG.md, TASKS.md (historical), release records
├─ Memory/                    HANDOFF.md, LOCAL_MODEL_LOG.md, older memory files (historical)
├─ .github/workflows/release.yml
├─ .smoke/                    ignored: smoke captures/reports, release checks, local harnesses
├─ dist/                      ignored: build artifacts
├─ release-notes-0.80.74.md  historical leftover; do not use for new releases
└─ .tools/                    ignored: local exports/tools (ggpk explorer, trade caches)
```

### Version coupling (important)

A release version appears in several places and `test/licensing.test.mjs` checks some of them:

- `package.json` and `package-lock.json` (use `npm version X.Y.Z --no-git-tag-version`)
- `version.json` (`latestAppVersion`, download URLs, `released`, `notes`, `dataVersion` if guide data changed)
- `NOTICE.md` ("Applies to … current release X" and example release tags)
- `README.md` status heading (`## Status: X.Y.Z`) and release notes link/section
- `docs/FEATURES.md` status line and highlights heading (`## X.Y.Z highlights`)
- `Development/CHANGELOG.md` top heading (`## X.Y.Z - YYYY-MM-DD — …`)
- `test/licensing.test.mjs` expected versions, README/FEATURES/CHANGELOG patterns
- Release notes file `.smoke/release-notes-X.Y.Z.md` (ignored; uploaded to GitHub)
- GitHub tag `vX.Y.Z` → CI release

Current values: version **1.0.3**, `dataVersion` **1.0-guide-nyxih-7**, release date **2026-12-18**.

---

## 3. What Nyxih is and how it is built

Nyxih is an Electron companion for Path of Exile 1 & 2: campaign guide/overlay, price checker, Trade Search window, live search, Regex Builder, item/market tools, and the optional **Nyxih Services** listing board with a Cloudflare backend. It is ad-free, GPL-3.0-only, unsigned, and unofficial.

### Architecture in one paragraph

Main process (`src/main/main.js`, huge) owns lifecycle, windows, hotkeys, settings, HTTP/trade/Services, log watching, OCR and the `--smoke` harness. Renderers are plain HTML + ES modules + CSS (no bundler, no framework); they only call `window.nyxih.*`, which is strictly allowlisted in `preload.js` and implemented in `ipc.js`/`main.js`. Main never exposes Node to renderers (`contextIsolation`, `sandbox` where applicable, no `nodeIntegration`). `src/main/game/` owns Client.txt watching, campaign tracking, game identity, character roster and Services identity fallback. `src/main/trade/` owns GGG trade HTTP, item parsing, query/matrix resolution, price checks, live search and GGG character fetching. `src/main/services/` owns the Services bridge, Client.txt Services log events, incoming-request matching and token storage. The local SQLite matrices under `data/<game>/db/` are game-scoped; never mix PoE1 and PoE2 rows.

### Windows (created in `src/main/window.js` / opened from `main.js`)

| Window / HTML | Purpose |
| --- | --- |
| `index.html` + `js/app.js`, `views/*` | Companion/window: campaign feed, price view, regex library, stopwatch, tasks, mini, settings, notes, About |
| `icon.html` + `js/icon.js` | Always-visible lens (click-through/never-steals-focus behavior) |
| `price.html` + `js/price-window.js`, `views/price.js`, `views/manual.js` | Price Check popup/overlay (hotkey) |
| `search.html` + `js/search.js`, `search-card.js`, `search-sort.js`, `styles/search-ggg.css` | Native Trade Search window |
| `live-popup.html` + `js/live-popup.js` | Live Search popup |
| `services.html` + `js/services-window.js`, `styles/services.css` | Nyxih Services window (board, post form, requests, my listings, identity modal) |
| `incoming-request.html` + `js/incoming-request.js` | Standalone minimal “New request” popup (Invite/Decline) |
| `tasks.html` + `js/tasks.js`, `timer.html` + `js/timer.js` | Pinned tasks / mini timer and standalone timer window |
| `market.html`, `market-favorites.html` + `js/market*.js` | Market/ratio tools |
| `compare.html` + `js/compare.js` | Item compare window |
| `regex-builder.html`, `regex-palette.html` + regex JS | Regex Builder and quick palette |
| `note.html` + `js/note-window.js` | Note editor |
| `overlay-host.html` + `js/overlay-host.js` | Overlay host/bundles |
| `update.html` | Update splash |
| `note`: `tradeLoginWindow` is a special remote GGG login BrowserWindow (no preload, host allowlist GGG/Cloudflare) |

### Key current features (1.0.2–1.0.3)

- **Campaign companion:** Client.txt watcher (`src/main/game/log-watcher.js` + `campaign-tracker.js` + `service.js`); campaign data in `data/poe1-campaign.json`, `data/poe2-campaign.json`; guide tips in `guide-tips.js` and campaign data. PoE1 uses “You have entered …”; PoE2 uses `[SCENE] Set Source […]`; PoE2 hides hideout/noise. Character identity from level-up lines; manual add/switch in Companion exists.
- **Price Check:** hotkey `Alt+Q` (or Settings), clipboard read once, parser, matrix recognition, query builder, GGG trade pricing, price cards, bulk/currency via poe.ninja/official exchange, local SQLite matrices. **1.0.1:** first load fetches **20 listings** in two parallel 10-batches and has **no Load more**; fixed 10-row listing viewport scrolls inside; two parallel fetch batches.
- **Trade Search:** native window, GGG login (PoE1/PoE2), saved searches, filters, sorting, GGG-style listing cards. **1.0.1:** card colours are **fixed** GGG palette independent of app theme; per-zone translucent black backgrounds: middle tooltip `.ggg-info` = `rgba(0,0,0,0.70)` (30% see-through), `.ggg-item` and `.ggg-side` = `rgba(0,0,0,0.50)`; right-side price/seller/listed text uses `#c4ac83` with label `#b79a68`; do not tokenize these to theme vars.
- **Services:** Cloudflare-backed listing board (optional); trade-login session for GGG character list (1.0.2); character roster + dropdown; first-time manual fallback; Client.txt fallback; Services log bridge (AFK, join/leave, whispers); incoming request popup; one-action game sends; token encrypted via DPAPI; backend contract public docs, backend private. **1.0.1:** popup **Invite** button green. **1.0.2:** GGG account characters loaded via trade login → Character dropdown (identity modal + Post new); login buttons when missing; roster saved; manual first-link; latest-level-up Client.txt fallback beyond 256 KB; non-Steam Probe + Locate Client.txt. **1.0.3:** character list scoped to the running game (Post new follows its Game select); GGG list authoritative per realm; default/active realm-scoped; Log in clears the target realm's old session first; Switch GGG account replaces a stale account and drops its characters immediately.
- **Regex Builder:** category/affix token data + generated core; offline parity/roundtrip tests; copy sends Ctrl+F/Ctrl+V once on click.
- **Overlay/lens/input:** `uiohook-napi` global hotkeys, one action per press, custom chat commands, overlay click-through, focus handling.
- **Updates:** `electron-updater` + GitHub release `latest.yml`; startup auto-update for installed builds; unsigned (SHA-512 is the check); `version.json` manifest; campaign guides bundled (no automatic background JSON download).

### Services identity flow (1.0.2, extended in 1.0.3; read before changing)

1. Services window boot calls `loadGggCharacters({refresh:true})` → IPC `nyxih:services:characters` → main `loadServicesCharacters()`.
2. Main calls `fetchAccountCharacters({games:['poe1','poe2']})` (`src/main/trade/account-characters.js`):
   - PoE1: `GET https://www.pathofexile.com/api/profile` (account name with `#discriminator`) then `GET https://www.pathofexile.com/character-window/get-characters?accountName=<encoded>&realm=pc` using the Electron trade-login session cookies.
   - PoE2: `GET https://pathofexile2.com/internal-api/my-account/characters?realm=poe2&meta=latestCharacterId` using the pathofexile2.com session.
   - 401/403 means that realm needs login (`loginRequired:true`); one realm failing does not hide the other.
3. Characters are merged into `settings.services.characters` with source `ggg`; if unlinked/no stored character yet, the newest GGG character becomes `activeCharacter`. Roster resolver: active roster selection → latest Client.txt level-up → campaign tracker → stored profile (`pickIdentity`). Client.txt reader (`game/log-identity.js`) scans up to 128 MB and incrementally follows appends; it also saves every character's latest level-up for the roster.
4. Renderer: Identity modal Character is a `<select data-identity-character-select="1">` from the roster; Level follows; missing realms show `Log in to Path of Exile` / `Log in to Path of Exile 2` (`data-action="login-ggg"`, opens `window.nyxih.tradeSearchLogin({game})`; main also sends `nyxih:trade-search:login-ok` to the Services window). Post new has `Character shown to buyers` (`data-post-character="1"`), calling `servicesSelectCharacter({name})`.
5. `servicesSelectCharacter` / manual link wrapper: main saves active selection/roster, refreshes bridge profile; linked account gets `PATCH /me` / presence sync through existing bridge. **Bridge still ignores raw renderer character/level**; main resolves from the active roster/profile. `rememberManualCharacter` preserves existing GGG/client metadata.
6. Fallbacks: first-time manual Character + Level when no auto/GGG character is available (editable fields, validated, saved to roster); `Refresh from Client.txt`; `Locate Client.txt…` dialog (`chooseClientLogPath`). Non-Steam path probes: standalone GGG folders across C–H drives, uninstall registry `InstallLocation`, running executable's `logs/Client.txt`, plus Steam libraries.
7. **No backend change** was made for 1.0.2; GGG character fetching is local. GGG cookies stay in Electron's session and go only to matching GGG hosts. Services receives only the selected character/level via existing link/update/presence.
8. **1.0.3 realm/login additions:** `loadServicesCharacters` replaces old GGG/client entries with fresh GGG (manual kept), defaults to the running game's newest GGG character, and scopes active matching; `characterRosterStatus` treats the running game's GGG list as authoritative and skips Client.txt/profile fallback for that realm. Renderer `rosterForGame(game)` filters identity (running game) and Post new (post Game); identity shows only the running game's login row and a **Switch GGG account** action when logged in. Services `loginGgg` calls `tradeSearchLogout({game})` first; main `logoutTradeAccount(game)` clears only that realm's cookies/storage, drops its saved GGG entries, closes any old login window, and (for full Trade Search logout) still clears both. Log in/Switch cannot silently reuse another account.

### GGG login and sessions

- `window.nyxih.tradeSearchLogin({game})` opens a separate login window (`https://www.pathofexile.com/login` for PoE1 or `https://pathofexile2.com/login` for PoE2). `tradeSearchLoginStatus`, `tradeSearchLogout`, `onTradeSearchLogin` exist.
- PoE1 login status = `/api/profile` works. PoE2 login status historically checks POESESSID presence only; the new character fetch validates the session by actual API response (401 → loginRequired). If the cookie exists but the session is stale, the UI shows the login button.
- Do not print or commit cookies or session data. Do not send GGG cookies to Nyxih Services.

---

## 4. How to work: bug fix and small job protocol

### Before editing

1. `Set-Location 'C:\AI\Projects\Nyxih'`; `git status --short`; `git log -8 --oneline`.
2. Read `Memory/HANDOFF.md`, the newest `Memory/LOCAL_MODEL_LOG.md`, and the handbook section for your task.
3. Reproduce or locate the issue. Read the actual code and tests; search with `git grep`/ripgrep. Do not rely on stale docs or chat.
4. Identify the **smallest set of files**. Most changes touch: one main module, one renderer file, tests, maybe docs/audit/smoke. Avoid editing `src/main/main.js` (457 KB, contains the smoke harness) unless needed; if you do, edit only the relevant function and search for duplicate smoke/audit expectations.
5. Decide scope and tests. If a choice changes UX, game data, API/contract, release version, or potentially loses data, ask the user.

### Implement

- Match existing style: CJS in main/preload, ES modules in renderer, template strings + `esc()` for HTML, no bundler/framework, CSS tokens. Do not introduce new dependencies unless essential.
- Preserve existing game IDs, quest IDs (`quests[].id` is a save key), API URLs, settings keys, event names, IPC method names, and file formats unless deliberately migrating and documenting it.
- Never hardcode user-specific paths/accounts; use settings/auto-detection.
- For game-facing changes, respect TOS: no memory/game-file reads, no automated input, only explicit actions.
- For renderer changes, keep all HTML escaped (`esc`) and update both source and tests that assert exact copy/markup. Some tests and `scripts/overlay-input-audit.cjs` are **source-contract** checks tied to copy/markup; update them only when the intended copy/behaviour changed.
- For price/trade features, avoid live API bursts (shared IP rate limits with user's browser; 30-min lockouts have happened). Use `test/fixtures` first; never probe in loops.
- For UI styling, verify in both dark and light themes; Trade Search GGG cards are intentionally theme-independent.

### Test

Run targeted tests while iterating, then full suite and audit before finishing:

```powershell
node --test test/price-latency.test.mjs        # example targeted test
node --test test/*.test.mjs                    # full suite (535 pass at 1.0.3)
node scripts/overlay-input-audit.cjs           # 126 checks at 1.0.3
npm run validate:data                          # if data changed
```

For UI/window/smoke changes follow section 5 (backup first). If a test fails, read the assertion; fix the code unless the intended behaviour changed (then update test + explain). Never skip/delete tests to hide a failure.

### Finish

- Review `git diff` / `git diff --stat`; check for accidental debug code, real tokens, user paths, generated files, `.smoke`/`dist` additions.
- Commit with a clear message (small fix: `Fix …` / `Add …`; release has a fixed convention in section 6). Push `main` after tests unless the user asked to keep local.
- Append a `Memory/LOCAL_MODEL_LOG.md` entry with: date, task, files changed, verification output/summary, commit hash, remaining risk/next step. Update `Memory/HANDOFF.md` if the current state or open items changed. Update CHANGELOG on a release. Update relevant `docs/` for behaviour/contract changes.
- Report to user: what changed, how verified, what you could not verify, any risk/decision needed. Be honest and concise.

---

## 5. Verification, backup, smoke, build and install

### 5.1 State backup/restore (required before smoke/install/smoke tests)

`npm run smoke` and installed smoke run the real app and can modify `%APPDATA%\Nyxih` (settings, progress, mini state, updater id, rate-limit state, etc.). The user's Services token, settings and guide progress are real user data. **Back up before and restore after.**

Proven approach (run with app/game? close Nyxih first; game can stay running):

```powershell
$env:ELECTRON_RUN_AS_NODE = $null
$repo = 'C:\AI\Projects\Nyxih'
Set-Location $repo
$backup = Join-Path $repo '.smoke\local-preview\backup-before-smoke-<label>'
$appData = Join-Path $env:APPDATA 'Nyxih'
$docs = Join-Path $env:USERPROFILE 'Documents\Nyxih'
if (Test-Path $backup) { Remove-Item $backup -Recurse -Force }
New-Item -ItemType Directory -Force $backup | Out-Null

Get-Process Nyxih -ErrorAction SilentlyContinue | Stop-Process -Force
Get-Process electron -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -like '*Nyxih*node_modules*electron*' } |
  Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

# State files (copy without printing contents; token files are sensitive):
foreach ($f in '.updaterId','campaign-progress-poe1.json','campaign-progress-poe2.json',
  'campaign-progress.json','mini.json','rate-limit.json','services-admin-token.txt',
  'services-token.bin','settings.json','trade-searches-native.json') {
  $p = Join-Path $appData $f
  if (Test-Path $p) { Copy-Item $p (Join-Path $backup $f) -Force }
}
if (Test-Path $docs) { Copy-Item $docs (Join-Path $backup 'Documents-Nyxih') -Recurse -Force }
```

Restore:

```powershell
Get-Process Nyxih -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2
foreach ($f in Get-ChildItem $backup -File) {
  Copy-Item $f.FullName (Join-Path $appData $f.Name) -Force
}
Copy-Item (Join-Path $backup 'Documents-Nyxih') $docs -Recurse -Force
# verify Regex byte-identical (if present):
$cur = Join-Path $docs 'Regex'; $bak = Join-Path $backup 'Documents-Nyxih\Regex'
$curFiles = Get-ChildItem $cur -File -ErrorAction SilentlyContinue | Sort-Object Name
$bakFiles = Get-ChildItem $bak -File -ErrorAction SilentlyContinue | Sort-Object Name
$same = ($curFiles.Count -eq $bakFiles.Count)
for ($i = 0; $i -lt $curFiles.Count; $i++) {
  $a = (Get-FileHash $curFiles[$i].FullName -Algorithm SHA256).Hash
  $b = (Get-FileHash $bakFiles[$i].FullName -Algorithm SHA256).Hash
  if ($a -ne $b -or $curFiles[$i].Name -ne $bakFiles[$i].Name) { $same = $false }
}
"regex files=$($curFiles.Count) byte-identical=$same"
```

If you back up/restore a different set, include at least the nine state files above + `Documents\Nyxih` (notes/regex). Do not print token/settings contents. The user's current Regex folder has 2 files; keep it byte-identical. Installed smoke and source smoke both matter; restore after both. Relaunch the installed app at the end if the user expects it running.

### 5.2 Tests / audits / validators

| Command | Baseline at 1.0.3 | Notes |
| --- | --- | --- |
| `node --test test/*.test.mjs` | **535 pass / 0 fail**, ~5 s | Full suite. There is **no `npm test` script**; use this command. 74 test files. |
| `node scripts/overlay-input-audit.cjs` | **126 checks pass** | Source-contract audit over input/window/theme/docs/identity/listing behaviour. Fails fast if source markup/copy drifts. |
| `npm run validate:data` | `ok 2 file(s) valid, 31 warning(s)` exit 0 | Warnings include legitimate duplicate zone names (same zone appears in different acts). Do not blindly "fix" warnings; errors exit 1. |
| `node scripts/check-release-notes.mjs <file>` | `<file>: ok` | Run on release notes before publishing. |
| `npm run audit:poe2` / `npm run audit:uniques` / `npm run compare:poe2-game` | data-dependent | Run after data changes. |
| `git diff --check` | clean | Catches whitespace errors. |

Targeted test examples: `node --test test/services-ui.test.mjs`, `test/price-latency.test.mjs`, `test/search-card.test.mjs`, `test/log-identity.test.mjs`, `test/licensing.test.mjs`. The `npm run test:matrix` script is a legacy subset; always use the full test command for final verification.

### 5.3 Source smoke (UI acceptance)

- `npm run smoke` launches `electron . --smoke` using the current source. Requires `$env:ELECTRON_RUN_AS_NODE=$null` and `$env:NYXIH_OCR_DEBUG=$null` (avoid OCR debug logs). Back up user state first (5.1). Close running Nyxih instances first; stray Electron children can cause a cache lock.
- Source smoke writes `.smoke/report.json` and `.smoke/nyxih-*.png` (85 captures at 1.0.3). Success markers: exit 0, `SMOKE_OK`, `rendererErrors: []`, expected flags (e.g. `searchCardOk`, `searchCardLightOk`, `servicesLinkOk`, Services flags, price checks). It takes roughly 2–5 minutes.
- Read `.smoke/report.json` and the changed PNGs (use image-viewing tools if available). Current expected baseline at 1.0.3: `SMOKE_OK`, 85 captures, 0 renderer errors, `SMOKE_PRICE_OPEN` ~216 ms first / ~56 ms reopen; `searchCardOk` + `searchCardLightOk` true; Services flags true including `servicesLinkOk` and `servicesIsolationOk`.
- A startup line `Error occurred in handler for 'nyxih:get-state': [Error: No handler registered for 'nyxih:get-state']` has appeared harmlessly before `SMOKE_OK`; only worry if smoke exit ≠ 0, `SMOKE_FAIL`, a new error, or renderer errors.
- Smoke may update/read real game logs and user state; it does not use real Services network (deterministic smoke transport; `servicesCharacters` returns `{skipped:true}` in SMOKE to preserve settings isolation). Do not treat the smoke Services flow as a live backend test.
- After smoke: restore state (5.1), relaunch the installed app if needed, verify Regex.

### 5.4 Build, install, installed smoke

- Local build for install verification (NSIS only; no publish):
  ```powershell
  $env:ELECTRON_RUN_AS_NODE = $null
  Set-Location 'C:\AI\Projects\Nyxih'
  npx electron-builder --win nsis --publish never
  ```
  Alternative `npm run build:installer` / `scripts/build-installer.ps1` closes Nyxih, cleans partial `dist` artifacts for this version and retries (useful for Defender/file-lock flakes). `npm run dist` builds portable + NSIS. CI builds portable + NSIS.
- Install silently over the previous version:
  ```powershell
  Start-Process 'dist\Nyxih-<ver>-setup.exe' -ArgumentList '/S' -Wait
  ```
  Installed `%LOCALAPPDATA%\Programs\nyxih\Nyxih.exe`; version info should match; packaged files live at `resources\app` (no asar). Verify key changed files match source by SHA-256 if needed.
- Installed smoke:
  ```powershell
  $exe = Join-Path $env:LOCALAPPDATA 'Programs\nyxih\Nyxih.exe'
  $p = Start-Process $exe -ArgumentList '--smoke' -PassThru -Wait `
    -RedirectStandardOutput '.smoke\installed-smoke-<ver>.out' `
    -RedirectStandardError '.smoke\installed-smoke-<ver>.err'
  "exit=$($p.ExitCode)"
  Select-String '.smoke\installed-smoke-<ver>.out' -Pattern 'SMOKE_PRICE_OPEN|SMOKE_OK|SMOKE_FAIL'
  (Get-Item '.smoke\installed-smoke-<ver>.err').Length
  ```
  Expect exit 0, `SMOKE_OK`, 0-byte stderr. At 1.0.3: first 279 ms / reopen 65 ms, stderr 0.
- Restore state and relaunch installed app after tests. Never edit files under `%LOCALAPPDATA%\Programs\nyxih` directly.

### 5.5 Known build/verification gotchas

- Don't build while `npm install`/`npm ci` is writing; a corrupted package.json shipped once this way.
- Do not run smoke/build while the installed app or Electron harness is still running; kill `Nyxih` and Electron processes matching the repo's `node_modules\electron`.
- Unsigned builds: SmartScreen warning expected; CI sets `CSC_IDENTITY_AUTO_DISCOVERY=false`.
- Local `dist` asset sizes differ from CI assets by a few KB (timestamps/packaging); always verify the **downloaded CI release assets**, not local `dist`, for the published checksums.
- `asar:false`: packaged app is unpacked under `resources\app`; that is intentional.

---

## 6. Git, GitHub and release runbook

### 6.1 Git in plain terms

- **Repository:** the `.git` folder tracks history locally. **GitHub** is the remote copy at `origin` (`https://github.com/Kyro-Sohlen/nyxih.git`). `main` is the public default branch.
- **Working tree → staging → commit:** edit files → `git add <files>` → `git commit -m "message"`. A commit is a local snapshot; nothing is published until `git push`.
- **Push/pull:** `git push origin main` publishes commits; `git pull --ff-only origin main` brings remote changes in safely (fast-forward only). Do not use `git pull --rebase` or force operations on shared history unless the user asks and you understand the risk.
- **Branches:** small jobs can commit directly to `main` (the project's normal practice). For risky/large work create `git switch -c <name>` and merge/push when tested. Never force-push `main`; never rewrite published history.
- **Tags:** annotated tags like `v1.0.2` mark releases; pushing a `v*` tag triggers the GitHub Actions release workflow. Once published, a tag/release is immutable; do not delete or move it. For a bad release, fix forward with a new version (or `gh release edit` for notes/assets only if truly needed and user approves).
- **Inspect:** `git status`, `git diff`, `git diff --stat`, `git log --oneline -10`, `git show <hash> --stat`, `git tag --sort=-creatordate`; `gh release view vX --json …`.
- **Undo safely:** if you haven't committed, edit the file back or `git restore <file>` (only files you changed, not user changes). If you committed locally but not pushed: `git reset --soft HEAD~1` to uncommit while keeping changes (ask if unsure). Never `git reset --hard`/`git clean -fd` while user changes may exist; never force-push. If push is rejected, run `git pull --ff-only origin main`, resolve local edits carefully, re-run tests, and ask if history diverged.
- **Secrets:** if a token/cookie/private data was ever staged or committed, stop, do not push, tell the user and rotate the secret. Git history is public once pushed.
- `.gitignore` excludes `node_modules/`, `dist/`, `.smoke/`, `.tools/`, data game snapshots (`data/poe1/game/`, `data/poe2/game/`, `data/poe2/pob/`), logs, services/. Never force-add ignored build/user files.
- CRLF warnings from Git on Windows are normal; don't mass-normalize line endings.

### 6.2 GitHub / `gh` facts

- `gh auth status` shows logged-in account `Kyro-Sohlen` (keyring). If it fails, ask the user to re-authenticate; never paste a token.
- Public repo: `Kyro-Sohlen/nyxih` (visibility PUBLIC, default branch main, GPL-3.0).
- Private backend: `Kyro-Sohlen/nyxih-services` (private; local clone `C:\AI\Projects\nyxih-services`).
- Workflow `.github/workflows/release.yml`: on pushed tags `v*` or manual dispatch; runs on `windows-latest`, Node 22, `npm ci`, `npm run validate:data`, `npm run audit:overlay`, `npx electron-builder --win portable nsis --publish never` with `CSC_IDENTITY_AUTO_DISCOVERY=false`, checks `dist/latest.yml` + installer blockmap exist, attaches `Nyxih-*-portable.exe`, `Nyxih-*-setup.exe`, `Nyxih-*-setup.exe.blockmap`, `latest.yml` via `softprops/action-gh-release@v2`.
- **CI does not run `node --test test/*.test.mjs`.** Run the full suite locally before tagging.
- Release notes: CI generates notes by default; this project replaces the release body with custom player-facing notes via `gh release edit --notes-file`. Release notes must pass `scripts/check-release-notes.mjs`: forbidden terms include `pob`, `path of building`, `game data`, `game-data`, `export`, `matrix`, `database`, `sqlite`, `schema`, `cache`, `pipeline`, `tooling`, `atomic`, `hash`, `manifest`, `integrity`, `coverage gate`, `build gate`, `source commit`, `tests`, `test count`. Keep notes player-facing, 2–5 bullets, no internal paths/counts/implementation. Internal details go in `Development/CHANGELOG.md` and `docs/`.

### 6.3 Release checklist (exact, with placeholders)

Use `X.Y.Z` for the new version (current 1.0.3 → next bugfix 1.0.4). Do **not** reuse an existing tag. Work from clean `main`, pull first.

**A. Prepare release commit**

1. `git status` clean; `git pull --ff-only origin main`; read `Memory/HANDOFF.md` + log.
2. Implement/verify changes; full tests + audit + `validate:data` if data touched + `git diff --check`.
3. Bump version and update coupled files:
   - `npm version X.Y.Z --no-git-tag-version` (updates `package.json` + lock; no tag yet)
   - `version.json`: `latestAppVersion`, `downloads.portable`/`installer` URLs → `Nyxih-X.Y.Z-portable.exe` / `Nyxih-X.Y.Z-setup.exe`, `released` date (YYYY-MM-DD), accurate player-facing `notes`; bump `dataVersion` only if campaign/guide data changed.
   - `NOTICE.md`: "Applies to Nyxih 1.0.x (current release X.Y.Z)…", source tag examples, build version reference.
   - `README.md`: add/replace `## Status: X.Y.Z` section at top of status history with player-facing summary; update legal example tags.
   - `docs/FEATURES.md`: status line `current as of X.Y.Z`, add `## X.Y.Z highlights (date)`, keep old highlights.
   - `Development/CHANGELOG.md`: add `## X.Y.Z - YYYY-MM-DD — …` with what user asked, root causes, fix, files, verification, release record placeholder.
   - `test/licensing.test.mjs`: update hardcoded version/download URLs/README/FEATURES/CHANGELOG expectations.
   - Consider `Memory/HANDOFF.md` and `Memory/LOCAL_MODEL_LOG.md` updates.
4. Write release notes at `.smoke/release-notes-X.Y.Z.md` (ignored file; GitHub release body is canonical). Run `node scripts/check-release-notes.mjs .smoke/release-notes-X.Y.Z.md`; fix forbidden terms.
5. Run final checks: full tests, audit, validate:data, notes checker, `git diff --check`. **Do not tag before these pass.**
6. Commit `Release Nyxih X.Y.Z`; `git push origin main`.

**B. Tag, CI and assets**

7. `git tag -a vX.Y.Z -m "Nyxih X.Y.Z — …"`; `git push origin vX.Y.Z`; note the new CI run: `gh run list --limit 1`.
8. `gh run watch <run-id> --exit-status --interval 15`; expect success. If CI fails: inspect `gh run view <id> --log-failed`, fix forward with a new commit/new version or follow user's decision; do not move/delete published tags.
9. Download assets to `.smoke/release-assets-X.Y.Z/`:
   ```powershell
   New-Item -ItemType Directory -Force .smoke\release-assets-X.Y.Z | Out-Null
   gh release download vX.Y.Z --dir .smoke\release-assets-X.Y.Z --clobber
   Get-Content .smoke\release-assets-X.Y.Z\latest.yml
   ```
   Verify `latest.yml`: version = X.Y.Z, file URL names, `sha512` base64 matches the downloaded setup EXE (SHA-512, base64), size matches; portable EXE starts with `MZ` and size printed; blockmap present. Record sizes/hashes in CHANGELOG.
10. Publish custom notes: `gh release edit vX.Y.Z --title "Nyxih X.Y.Z" --notes-file .smoke\release-notes-X.Y.Z.md`.
11. Verify download URLs return HTTP 200 (`releases/latest/download/Nyxih-X.Y.Z-setup.exe`, portable, README raw). Use `Invoke-WebRequest -Method Head` (HEAD returns 200; GET may redirect). Also `gh release view vX.Y.Z --json name,isDraft,isPrerelease,assets`.
12. Local install verification can happen before or after tagging; do it at least once per release:
    - Backup state (5.1), source smoke, build/install (5.3–5.4), installed smoke, restore state, verify Regex, relaunch.
    - Or install the CI setup EXE. Record installed version, packaged-file match, smoke times/stderr.
13. Append the release record to the CHANGELOG entry: tag/commit, CI URL/run ID, release URL, publish date, asset sizes + setup SHA-512, notes published, URLs 200, installed verification evidence.
14. Commit `Record the X.Y.Z release`; `git push origin main`. Verify `git status` clean and release/app state.

### 6.4 Release references (what "good" looks like)

- **1.0.3 (current):** tag `v1.0.3`, release commit `f73abd43`, CI run
  `50184437669` success, published 2026-12-17 23:39 UTC (2026-12-18 00:39 CET).
  Release URL: `https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.3`.
  Assets: setup 145,505,565 bytes; SHA-512
  `vuqzVOK3JLj9018OTVD4R0q0fOZAZXMn6mD5yU2plP/5bBPDV8uAVz3g7kFGFGZuxkFyPjmafzqPkn0JTNvNxA==`;
  portable 129,862,300 bytes MZ; blockmap 152,138; latest.yml 339; URLs 200.
  Tests 535, audit 126, source smoke `SMOKE_OK` 85 captures 0 errors Price
  216/56 ms; installed smoke exit 0, stderr empty, Price 279/65 ms; state
  restored/Regex identical; installed 1.0.3 running.
- Tag `v1.0.2`, release commit `1c25ef2d`, record commit `58918b68`, CI run `50174215868` success, release published 2026-12-17 22:40 UTC.
- Release URL: `https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.2`.
- Assets: setup 145,503,630 bytes; SHA-512 `IqUeSU9KpERQymkKyVMF40GFFw/VNt+PE91Xh1uTqyDwOSTMnaCDjcFgy+9TGs5L0hq3lqKBxyj72owoBb2GpA==`; portable 129,863,231 bytes MZ; blockmap 152,164 bytes; latest.yml 339 bytes.
- Local installed verification: source smoke `SMOKE_OK` 85 captures 0 renderer errors; installed 1.0.2 smoke `SMOKE_OK` stderr empty; state restored/Regex 2 files identical; installed 1.0.2 running.
- 1.0.2 included all 1.0.1 changes (20-listing Price Check/no Load more; fixed Trade Search cards; green Invite) because 1.0.1 was the previous release and 1.0.2 built on it.

### 6.5 If something goes wrong

| Symptom | Safe action |
| --- | --- |
| CI fails before release publish | Read failed step; fix locally; commit; decide with user: delete failed tag/release only if user approves, or cut next version. Do not force-push tags. |
| Release published but assets missing/old | Check `latest.yml`/asset list; re-run failed workflow or rebuild and upload; never silently move tag. |
| `git push` rejected | `git pull --ff-only origin main`; do not rebase/force; ask if diverged. |
| Wrong files committed but not pushed | `git restore --staged` + fix; commit fix. If pushed and secret involved, rotate and ask user. |
| `gh` auth fails | Stop; ask user to log in to GitHub CLI; never paste tokens. |
| Installer fails / file lock | Close Nyxih/Electron; wait; use `npm run build:installer` retry; don't run while npm install is active. |
| Smoke fails on one flag | Read `.smoke/report.json`/log; locate failing step; reproduce targeted test; fix code/tests; rerun; don't skip flag. |

---

## 7. Cloudflare / Nyxih Services backend

### Split and ownership

- **Public repo** (`Kyro-Sohlen/nyxih`): desktop app, Services window/bridge, client tests, public API contract docs (`docs/SERVICES-ONLINE.md`, `docs/SERVICES.md`, `docs/SERVICES-UI.md`, `docs/SERVICES-ARCHITECTURE.md`). The old public `services/` directory was removed at the split; older public commits still contain pre-split backend source. There are **no secrets** in the public repo.
- **Private repo** (`Kyro-Sohlen/nyxih-services`, local `C:\AI\Projects\nyxih-services`): Worker source (`src/app.js`, `src/domain.js`, `src/index.js`, `src/node-d1.js`, `dev-server.mjs`), D1 migrations (`migrations/0001_init.sql`), tests (`test/services.test.mjs`), online check (`scripts/services-online-check.mjs`), deployment runbook (`docs/SERVICES-DEPLOYMENT.md`), private architecture. Current deployed backend: **0.1.2** (no schema change since 0001; backend unchanged by app 1.0.2).
- Live: `https://services.nyxih.com` (custom domain on `nyxih.com` zone, Cloudflare Workers Free + D1); fallback `https://nyxih-services.kyro-sohlen.workers.dev`. Worker name `nyxih-services`; D1 database `nyxih-services`; `wrangler.toml` holds binding/route (non-secret). Cloudflare account ID, D1 ID, Worker version IDs and rollback targets are in the **private** `docs/SERVICES-DEPLOYMENT.md` — do not copy them into public docs.
- Auth for deploy: existing Wrangler OAuth (`npx wrangler whoami`); no Cloudflare API token stored in repo. Worker secret `ADMIN_TOKEN` lives in Cloudflare and at `%APPDATA%\Nyxih\services-admin-token.txt` (private; never print/commit). Service bearer tokens are generated by the backend and stored locally encrypted via Electron DPAPI in `%APPDATA%\Nyxih\services-token.bin`.

### When to touch Cloudflare/backend

- Client-only fix/feature (UI, price check, Trade Search, GGG login/character dropdown, Client.txt, roster): **do not deploy backend**. 1.0.2 and 1.0.3 are examples: the GGG character list is fetched directly from GGG by the desktop; backend contract untouched.
- Backend/API change: only when user explicitly asks for backend/Cloudflare work. Read private repo `README.md`, `docs/SERVICES-DEPLOYMENT.md`, and its architecture doc first. Changes live in the private repo; when the API contract changes, update the public contract docs + client tests in the same effort. Keep backward compatibility or coordinate client + backend releases so existing installed clients don't break (auto-update may lag).
- Never run Cloudflare dashboard/token operations from the public repo; never commit D1 exports/user data/API tokens/ADMIN_TOKEN; never print the admin token.
- Verify current contract/version: `GET https://services.nyxih.com/health` and `/meta` should agree (at handoff: backend 0.1.2). Online smoke is available in the private repo; it creates/deletes two temporary identities and should leave the board clean.

### Backend repo commands (run from `C:\AI\Projects\nyxih-services`)

```powershell
# Local tests / server
npm test                              # local SQLite integration tests (10 at handoff)
node dev-server.mjs                   # http://127.0.0.1:8787

# Online verification (two identities, cleans up; never prints tokens)
node scripts/services-online-check.mjs
node scripts/services-online-check.mjs http://127.0.0.1:8787

# Deploy (only when user asks; Cloudflare OAuth must be logged in)
npx wrangler whoami
npx wrangler deploy

# Only if migrations/ changed (never edit an applied migration; add 0002_*.sql)
npx wrangler d1 migrations apply nyxih-services --remote

# Admin secret setup/rotation (never commit/print value)
npx wrangler secret put ADMIN_TOKEN
# then update %APPDATA%\Nyxih\services-admin-token.txt on the admin PC

# Observability / rollback
npx wrangler tail nyxih-services
npx wrangler deployments list
npx wrangler rollback <previous-version-id> --name nyxih-services --yes
```

- After a deploy/rollback, verify `/health` + `/meta` (version should match expected), run the private online check, and update the private deployment runbook (version/date/deploy record/rollback target). Do not put private IDs in the public CHANGELOG.
- Schema changes are higher risk: add a new migration, test locally, apply remote, verify, document rollback/time-travel plan (`wrangler d1 time-travel`); never modify applied migration 0001.
- Security/anti-abuse thresholds and hardening checklist are private. Public docs state the contract and that server-side enforcement exists.

### Public Services contract docs (keep in sync when backend contract changes)

- `docs/SERVICES-ONLINE.md` — bridge/API contract, auth/identity, endpoints.
- `docs/SERVICES.md` — feature design and data model/API surface.
- `docs/SERVICES-UI.md` — screen/DOM behavior and copy.
- `docs/SERVICES-ARCHITECTURE.md` — public/private split, auth, hardening status.
- `PRIVACY.md` — what is sent to GGG and to Nyxih Services; update when data handling changes (e.g. GGG character list loading).

---

## 8. How to fix and add things (recipes)

Before any recipe: read the relevant files/tests and search for existing patterns. Prefer data/config changes over new code. Keep PoE1/PoE2 separate. Add a regression test for every bug fix.

### 8.1 A bug fix (general)

1. Reproduce with a targeted test, fixture or clear code path; write down expected vs actual.
2. Find owner: main process (logic/IPC) vs renderer (render/HTML/input) vs data vs backend.
3. Small fix; keep IDs/API/format.
4. Add/modify regression test (fixtures in `test/fixtures`; source-contract tests are common).
5. Run targeted → full tests → audit; UI → smoke (with backup); inspect screenshots.
6. Update docs if behaviour/contract changed; log/commit/push; report honestly.

### 8.2 Campaign / guide content (“new items” for the companion)

- Files: `data/poe1-campaign.json`, `data/poe2-campaign.json` (schema `Documentation/DATA-SCHEMA.md`); PoE1 source `data/poe1-act-steps.json` + build via `npm run data:campaign`; PoE2 campaign/guide data is maintained directly in JSON; guide tips may live in `src/renderer/js/guide-tips.js` and related data/tests (`guide-tips.test.mjs`, `guide-timer.test.mjs`, `poe1-companion.test.mjs`, `poe2-campaign.test.mjs`).
- Rules: `zones[].name` must match the logged area name (PoE1 `You have entered …`; PoE2 `[SCENE] Set Source […]`, excluding hideouts/noise); **quest/objective IDs are permanent save keys** — never rename/delete an ID that users may have ticked; use stable new IDs. Keep `verified` honest (`false` if not checked in game). Keep PoE1/PoE2 separate.
- Workflow: edit source JSON (or act steps + rebuild for PoE1); run `npm run validate:data` (31 known warnings at 1.0.3), relevant tests, source smoke guide screenshots; bump `version.json` `dataVersion` in the next release; document source/date in `docs/` or `dataVersion`.
- Do not invent rewards/objectives; research sources and record them (existing guide research docs under `docs/`).

### 8.3 New unique items / layouts / game data (large, ask user)

This is the highest-risk data area; read `docs/game-data.md`, `docs/matrix-database.md`, `data/poe2/README.md`, and the latest `docs/POE2-DATA-AUDIT-*.md` before editing.

- **PoE1:** PoB source `data/poe1/pob/Uniques/`; builder `npm run data:poe1` (`scripts/build-matrix-db.mjs` + `scripts/build-unique-catalog.mjs`); DB `data/poe1/db/nyxih-poe1.sqlite` (tracked); audits `npm run audit:uniques` / `npm run audit:stats`; tests matrix/unique-defaults/corrupted-unique-rolls etc. Never copy PoE1 rows into PoE2.
- **PoE2:** inputs are local ignored snapshots `data/poe2/game/` (actual client export; current 1.0.0c), `data/poe2/pob/` (PoB v0.26.0), tracked `data/poe2/unique-definitions-1.0.json` (audited definitions; 74 at handoff), `data/poe2/expected/1.0-uniques.json` (expected list; `1.0-untraded.json`), optional pinned trade cache under `.tools/refresh/trade-cache-*`. Rebuild:
  ```powershell
  $env:POE2_GAME_DATA_DIR = 'data\poe2\game'
  $env:POE2_TRADE_CACHE_DIR = '.tools\refresh\trade-cache-<date>'  # if pinned (see data/poe2/README.md)
  node scripts/build-poe2-matrix-db.mjs
  node scripts/audit-poe2-matrix.mjs
  node scripts/audit-poe2-mod-headers.mjs
  node scripts/compare-poe2-game-data.mjs
  npm run validate:data
  ```
  `npm run data:poe2` is legacy/refuses by default; do not use it for 1.0. `scripts/export-poe2-game-data.ps1` + `ggpk-explorer` does a direct client export on patch day; preserve/backup old `data/poe2/game`; record build/version/trade-cache provenance; DB build writes a temporary file and swaps after checks; build manifest records hashes.
- Never invent unique layouts; use audited definitions/sources; keep missing/random layouts trade-fallback and honest. Data change requires `docs` audit note, tests, `dataVersion` bump and likely a release; ask the user before updating game data.
- Adding ordinary modifiers/stats/bases comes from the game export rebuild, not hand edits to SQLite. Do not hand-edit generated SQLite/manifest; run builders/audits.

### 8.4 Currency, bulk items, Services catalogs

- Many currencies/items/icons are data-driven from GGG trade static data and local icon caches; inspect `src/main/trade/items-data.js`, `src/main/trade/icon-store.js`, `src/main/services/catalog.js`, `src/main/services/bulk-beasts.js`, `data/` and `%APPDATA%\Nyxih\cache`.
- New Services **category/subtype** is a contract change: renderer `CATEGORY_TREE` in `src/renderer/js/services-window.js` + form validation/tests **and** backend validation/category tree in private repo `src/domain.js` (plus docs/tests and deploy). Do not add a client-only subtype the backend rejects.
- Tests: `services-catalog.test.mjs`, `services-ui.test.mjs`, `services-bridge.test.mjs`, `services-live-smoke.test.mjs`; smoke Services flags. Changes to fields/payload validation require updating public contract docs and (if server-enforced) backend tests.

### 8.5 Price Check: new item type / stat / filter / parser rule

- Parser: `src/main/trade/item-parser.js` (game-aware), tests `poe2-recognition`, `poe1-pricing`, `item-info`, fixtures. Add a real copied item fixture (strip account/private data), assert parsed fields and unsupported kinds honestly.
- Recognition/query: matrix engine `src/main/data/matrix/engine.js` + DB rows; query builder `src/main/trade/query.js` / `client.js`; stats/pseudo/unique layouts/categories in `src/main/trade/`. Never change PoE1/PoE2 shared rules blindly. Keep default-stat philosophy (general search first; opt-in stats; no all-stat defaults that return 0).
- Renderer: `src/renderer/js/views/price.js`, `price-window.js`; tests `price-*`, `search-*`. Rate limits: never live-probe in loops; use fixtures/mocks; `rate-limit` state shared with user's browser. If a change affects live GGG query shape, get user approval for a small controlled test.
- Current 1.0.1 behavior: 20 listings first (two parallel 10-fetches), no Load more, fixed 10-row viewport; do not reintroduce pagination unless user asks.

### 8.6 Trade Search / GGG account features

- `src/main/trade/search-service.js` (search/login), `client.js` (fetch/price), `live-search.js`, `live-protocol.js`, `http.js` (net.request; don't switch transport casually); `account-characters.js` (GGG character list; endpoints and parsing documented in code). Renderer `search.js`, `search-card.js`, `search-sort.js`, styles including **fixed** `search-ggg.css` (cards intentionally ignore app theme). New GGG endpoints/sessions: verify live carefully, handle 401/403 as loginRequired, never log cookies, don't add request bursts. Tests: `search-*`, `account-characters`, `trade-game-profile`, `listing-trade`, `services-ui` (identity dropdown).
- GGG website APIs used by Nyxih (PoE1 `/api/profile` + `/character-window/get-characters`; PoE2 pathofexile2.com `/internal-api/my-account/characters`) are website/account APIs, not the official OAuth developer API. They can change; keep fallback/login UI and tests. No GGG OAuth/passwords; no cookies to Services.

### 8.7 Services UI / bridge / incoming requests

- Renderer `services-window.js` (big; identity modal, post form, board, requests, modals), `styles/services.css`, `incoming-request.css`, `js/incoming-request.js`; main `services/live-bridge.js`, `log-bridge.js`, `incoming.js`, `smoke-transport.js`, token store; IPC/preload. Public contract docs; private backend for server changes.
- Keep one-action rules: one send per click, copy always available, no auto-accept/retry. Never send game input automatically. Game input for Services is recorded/tested in smoke.
- Public repo has deterministic `smoke-transport.js` for smoke; **never** make smoke hit live services. SMOKE `servicesCharacters` returns `{skipped:true}` and must not modify settings. Keep settings isolation test (`servicesIsolationOk`) passing.
- Identity/roster/GGG changes: keep `characterRosterStatus`/`rememberManualCharacter`/`selectServicesCharacter`/`loadServicesCharacters`/`loadGggCharacters`/`loginGgg` consistent; manual/Client fallback remains; bridge still validates resolved profile. Tests: `services-ui`, `services-bridge`, `services-live-smoke`, `account-characters`, `character-roster`, `log-identity`; source audit checks.

### 8.8 Regex Builder

- Affix/token data: `src/renderer/js/regex-affixes-poe1.js`, `regex-affixes-poe2.js`, `regex-affixes.js`, core `regex-core.js`, builder `regex-builder-window.js`, palette; generated from data/scripts (`build-mod-aliases`, taxonomy). Preserve exact regex round-trip and parity; tests `poe1-regex`, `regex-parity`, `regex-roundtrip`, `regex-builder-ui`, `regex-categories`. Add tokens via the established data pipeline rather than ad-hoc arrays if possible; validate in game context only when user asks.

### 8.9 Themes / UI styling

- Theme definitions: `src/shared/themes.js`; tokens `src/renderer/styles/tokens.css`; views CSS under `src/renderer/styles/`. Tests `theme`, `theme-settings`, `services-ui` copy, `search-card`. Trade Search GGG cards + Price Check `.price-detail-ggg`? (Search cards fixed; Price Check expanded tooltip is themed/well-bg — check before changing) and Services card colors: do not break deliberate fixed-color exceptions. Verify light/dark screenshots in smoke (`search-card-samaritan`, etc.). User dislikes loading flashes/black-edge artifacts; avoid new spinner/layout flicker and keep fixed-height behavior.

### 8.10 New window / IPC / feature

- Add `src/main/window.js` creator (bounds/persistence), `src/renderer/<name>.html` + JS (no Node; all via preload), `preload.js` allowlist, `ipc.js` handler + `main.js` context/open function, `main.js` close/cleanup, smoke coverage and screenshot, relevant tests, docs. Follow existing CSP (`default-src 'none'`, only self assets), `sandbox`/`contextIsolation`, external links via main gate. Update `docs/FEATURES.md`/README and handbook map if architecture changes.

### 8.11 Dependencies/build config

- Current deps: `electron`, `electron-builder`, `esbuild`, `electron-overlay-window`, `electron-updater`, `uiohook-napi`, `ws`. Avoid adding dependencies; no UI framework/bundler in renderer. If required: ask user, update lockfile, ensure packaged app includes files (`build.files`, `asarUnpack`), test build+installed smoke, note in CHANGELOG. Electron 45 traps are documented in `Memory/PROJECT_MEMORY.md` (async clipboard, net.request, poll starvation); don't undo those workarounds.

---

## 9. Current snapshot and open items (2026-12-18)

### What is true now

- **Version 1.0.3** is installed and released: tag `v1.0.3`, release commit `f73abd43`; CI `50184437669` passed; published 2026-12-17 23:39 UTC (2026-12-18 00:39 CET); release URL `https://github.com/Kyro-Sohlen/nyxih/releases/tag/v1.0.3`; assets verified; installed app running (7 processes at handoff); user state restored; `Documents\Nyxih\Regex` byte-identical (2 files). 1.0.2/1.0.1 remain in release history.
- **1.0.3 fix:** Services character list follows the running game (PoE 2 running → only PoE 2 characters; PoE 1 running → only PoE 1; Post new follows its Game select). Log in clears the target realm's old GGG session first; **Switch GGG account** replaces a stale account and drops its characters immediately; GGG list is authoritative per realm; default/active realm-scoped; Auto labelled newest character. Includes 1.0.2 (GGG account character dropdown, saved roster, manual/Client.txt fallbacks, non-Steam discovery) and 1.0.1 (Price Check 20 upfront/no Load more; fixed Trade Search cards; green Invite).
- **Verification evidence:** full suite **535 pass**; audit **126**; validate:data 2 valid/31 warnings; source smoke `SMOKE_OK`, 85 captures, 0 renderer errors, Price 216/56 ms, `servicesLinkOk: true`, `servicesIsolationOk: true`; installed 1.0.3 smoke exit 0, `SMOKE_OK`, stderr empty, Price 279/65 ms; installed 1.0.3 running; state restored/Regex identical; CI run `50184437669` success; release assets verified: setup 145,505,565 bytes / SHA-512 matches `latest.yml`, portable 129,862,300 MZ, blockmap 152,138, latest.yml 339, URLs 200. Full details in `Development/CHANGELOG.md` 1.0.3 and `Memory/HANDOFF.md`.
- **Backend:** v0.1.2 deployed, unchanged by 1.0.2 and 1.0.3. Private repo local at `C:\AI\Projects\nyxih-services` (commit `a5609fc`). Public/private split as section 7.
- **GGG fetch status:** both realms confirmed working — PoE 1 live-verified during 1.0.2; user confirmed live PoE 2 character fetching on 2026-12-18. Both endpoints/payload shapes documented in `src/main/trade/account-characters.js`; keep 401/403 → loginRequired fallback and update fixtures/tests if GGG changes them.
- **Current open/remaining items:**
  1. `src/main/trade/http.js` User-Agent still says `Nyxih/1.0.0` while the app is 1.0.3; consider bumping to the app version on the next release. Safe small follow-up.
  2. Older docs are stale: `Memory/KNOWN_ISSUES.md`, `Memory/PROJECT_MEMORY.md`, `Memory/SESSION_LOG.md`, `Memory/DECISIONS.md` (old entries), `Development/TASKS.md`, `Documentation/ARCHITECTURE.md`, `Documentation/UPDATES.md`, `Documentation/DATA-SCHEMA.md` describe earlier eras. They carry historical banners; do not "fix" current code to match them. `docs/1.0.0.md` is the only packaged historical release doc; 1.0.1–1.0.3 release notes live on GitHub + CHANGELOG.
  3. `release-notes-0.80.74.md` at repo root is an old leftover; ignore it for releases.
  4. Test fixture JSON for price results may contain older pagination fields (`listingLimit:10`, `canLoadMore:true`); Price Check no longer uses Load more — tests don't rely on those fields. Don't "fix" fixtures blindly.
  5. Cloudflare backend resource IDs/rollback targets live privately; none in public repo.
  6. If a wrong character list is reported again: confirm app 1.0.3, game realm, whether GGG login succeeded or Client.txt fallback is shown; use Switch GGG account (clears that realm's session) and check the GGG endpoint payload before changing code.
- **Installed app at handoff:** 1.0.3 running; user state restored; Regex unchanged. Do not kill/alter unless task needs it, and follow backup/relaunch.

### Next session (taking control back) — 5-minute start

1. Read `Memory/HANDOFF.md`, newest `Memory/LOCAL_MODEL_LOG.md`, top of `Development/CHANGELOG.md`, `git log -5`.
2. Run `git status` + `git pull --ff-only origin main`; run full tests + audit to confirm baseline (**535 / 126** at handoff).
3. Check remaining open items above (`http.js` User-Agent cleanup; older docs; see HANDOFF).
4. Read the specific docs/tests before editing. Follow section 4/5/6; keep the handoff + log current.
5. If a release is planned, follow section 6 checklist and bump to next version (**1.0.4+**), update all coupled files and release notes.

---

## 10. Change documentation and handoff protocol

Every job must leave a durable trail, because chat/context is not persistent.

### `Memory/LOCAL_MODEL_LOG.md` (append-only, newest first; internal)

Use this template (add new entries at the top under the header):

```markdown
## YYYY-MM-DD — short task title
- **Task / why:** one or two lines (user request).
- **Changed:** files/files; behaviour.
- **Verified:** exact commands + results (tests/audit/smoke/build/install), or "not verified — why".
- **Commit / push:** `<hash>` / pushed to main, or uncommitted.
- **Open / next:** remaining risk, follow-up, or "none".
- **Notes for next session:** anything subtle (e.g. local harness, user state, login state).
```

Rules: never write secrets, cookies/tokens, real account discriminators, or personal data. Include enough to reproduce verification. Append every change, even docs-only; newest at top (or append with date; be consistent — newest-first is easiest to read).

### `Memory/HANDOFF.md` (current state; update when state changes/release)

Keep it concise and current: updated date, current version/commit/release, installed state, what is verified, what is open, where to start. Replace outdated text rather than piling history (history belongs in CHANGELOG/log).

### `Development/CHANGELOG.md` (release history; internal details allowed)

Before each release: add a top entry `## X.Y.Z - YYYY-MM-DD — title` with user request, root cause, fix, files, verification, release record (tag/commit/CI/assets/SHA/URLs/install evidence). Update release record after publish. For non-release docs fixes, log them in LOCAL_MODEL_LOG; optionally add a short note only if it changes release documentation.

### Other docs to keep accurate when behaviour changes

- `README.md` (current status/highlights + docs index; legal/source tag)
- `docs/FEATURES.md` (authoritative feature list and current status)
- Relevant `docs/*.md` (e.g. SERVICES-UI/ONLINE/ARCHITECTURE, PRICE-CHECK-PERFORMANCE, game-data, matrix-database, UPDATES, etc.)
- `PRIVACY.md` / `SECURITY.md` when data reading/sending/security changes.
- `AGENTS.md` / this handbook only when operating rules/architecture change (do not rewrite casually).
- Do not edit historical docs (`docs/1.0.0.md`, old research audits) to pretend they describe the current version; add a new note/doc or update the current doc.

### Final answer to user

State: (1) what changed, (2) how verified (exact results), (3) what you could not verify or what needs user action, (4) commit/release link if relevant. Do not claim things you did not do. If the task was a release: include release URL, version, verification summary.

---

## 11. Appendices

### A. Essential paths

| Thing | Path |
| --- | --- |
| Public repo | `C:\AI\Projects\Nyxih` |
| Private backend repo | `C:\AI\Projects\nyxih-services` |
| Installed app | `%LOCALAPPDATA%\Programs\nyxih\Nyxih.exe` / `resources\app` |
| User state | `%APPDATA%\Nyxih` (settings, tokens, progress, cache, logs) |
| User docs / Regex | `%USERPROFILE%\Documents\Nyxih` (Regex default subfolder; notes/library) |
| Smoke output | `.smoke\` (ignored) / installed smoke output paths from section 5.4 |
| Build output | `dist\` (ignored) |
| Data snapshots (ignored) | `data\poe1\game`, `data\poe2\game`, `data\poe2\pob` |
| Backend deploy runbook | `C:\AI\Projects\nyxih-services\docs\SERVICES-DEPLOYMENT.md` |
| Global AI rules | `C:\AI\AI_Memory\AGENTS.md`, `C:\AI\AGENTS.md`, `C:\AI\AI_Memory\ROOT_ROUTER.md` |

### B. Command quick card

```powershell
Set-Location 'C:\AI\Projects\Nyxih'
$env:ELECTRON_RUN_AS_NODE = $null
$env:NYXIH_OCR_DEBUG = $null

# Read current state
git status --short
git log -5 --oneline
gh release view v1.0.3 --json tagName,name,publishedAt,url,assets

# Verify
node --test test/*.test.mjs
node scripts/overlay-input-audit.cjs
npm run validate:data
node scripts/check-release-notes.mjs .smoke\release-notes-<ver>.md

# Source smoke (backup state first; section 5.1)
npm run smoke

# Build/install for smoke
npx electron-builder --win nsis --publish never
Start-Process 'dist\Nyxih-<ver>-setup.exe' -ArgumentList '/S' -Wait

# Git/CI/release
git add -A; git commit -m "…"; git push origin main
git tag -a v<ver> -m "Nyxih <ver> — …"; git push origin v<ver>
gh run list --limit 1
gh run watch <run-id> --exit-status --interval 15

# Backend (only when asked; read private runbook first)
Set-Location 'C:\AI\Projects\nyxih-services'
npx wrangler whoami
npm test
node scripts/services-online-check.mjs
npx wrangler deploy
```

### C. Glossary

- **PoE1 / PoE2:** Path of Exile 1 / Path of Exile 2; separate databases, logs, trade endpoints, character realms. Never mix.
- **Client.txt:** game log written by the game; source for campaign areas/levels and Services presence/AFK/party/area/whisper events; passive watch. Does **not** record area changes with character name/level (only level-ups do); PoE2 area lines are `[SCENE] Set Source […]`.
- **GGG:** Grinding Gear Games; trade website/API and account login. Nyxih uses trade-site session login (cookies held locally); no game memory/files.
- **Trade login / POESESSID:** GGG website session cookie held in Electron's local session; used for trade/live search and GGG account character list (1.0.2+; realm-scoped, fresh login/Switch in 1.0.3); never sent to Nyxih Services or printed.
- **Services identity:** lightweight self-asserted Nyxih Services identity/token (stored encrypted locally); distinct from GGG login. Character is selected from GGG list or fallback; token is bearer for Services writes.
- **Roster:** saved characters in `settings.services.characters` (sources `ggg`, `client`, `manual`) + `activeCharacter` override ('' = Auto).
- **matrix:** local SQLite item/modifier/unique recognition database (`data/<game>/db/`), built from game data/PoB/trade cache; game-scoped.
- **Smoke:** automated launch/drive/capture of the real app via `--smoke`; writes report+PNGs; mutates user state (backup/restore).
- **GitHub Actions / release workflow:** tag-triggered build/asset attach; CI does not run full tests.
- **Cloudflare Worker/D1:** private backend at services.nyxih.com; source in private repo; no secrets in public repo.
- **Bionic:** local harness the user runs Qwen in; may start in another workspace; check directory and read the repo's `AGENTS.md` + this handbook.

### D. If you only remember five things

1. **Read first; verify with real commands; never invent results.**
2. **Back up user state before smoke/install; restore it; keep Regex identical.**
3. **Don't touch secrets, installed files, private backend, tags/history, or user docs without permission.**
4. **Full tests = `node --test test/*.test.mjs` (no `npm test`); UI = `npm run smoke`; release = section 6 checklist; CI does not run tests.**
5. **Log every change in `Memory/LOCAL_MODEL_LOG.md` and keep `Memory/HANDOFF.md` current; when in doubt, stop and ask.**
