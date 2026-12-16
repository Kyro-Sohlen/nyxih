# Nyxih Services — deployment and verification

**Status:** backend deployed and verified **2026-12-16** (Worker version `0.1.1`).
The desktop bridge is tracked separately in
[SERVICES-ONLINE.md](SERVICES-ONLINE.md); the feature design is in
[SERVICES.md](SERVICES.md) and backend notes are in
[../services/README.md](../services/README.md).

This file records the exact Cloudflare resources, deploy/rollback commands,
the admin-token location and the verification evidence. **No secrets live in the
repo** — the Worker secret and its local copy stay outside git.

## Live resources

| Resource | Value |
| --- | --- |
| Worker | `nyxih-services` (Workers Free) |
| Cloudflare account | `cdcfef15a153296292ad03aee79d8872` |
| D1 database | `nyxih-services`, id `e8ec6f3e-e720-4c81-999b-62c904f0b45c`, region `EEUR` |
| Schema | `services/migrations/0001_init.sql` applied remotely (unchanged by 0.1.1) |
| Custom domain | https://services.nyxih.com (Worker custom domain on the existing `nyxih.com` zone) |
| workers.dev fallback | https://nyxih-services.kyro-sohlen.workers.dev |
| Wrangler config | `services/wrangler.toml` (Worker name, `DB` binding + D1 id, custom-domain route) |
| Admin secret | Worker secret `ADMIN_TOKEN`; local copy at `%APPDATA%\Nyxih\services-admin-token.txt` |
| Current deployed version | `dd1d22c6-47c5-427d-a6f0-e0533c9ce851` (v0.1.1 + Bestiary/unit fix, deployed 2026-12-16T09:40Z) |
| Previous version | `0012648c-8dc9-4568-913b-0a9cb97503d4` (v0.1.1, deployed 2026-12-16T09:22:23Z) |
| Earlier version | `3f58f19e-db95-402b-8a27-1ab145b0f1e8` (v0.1.0, deployed 2026-12-16T09:15:24Z) |
| Runtime | `compatibility_date = "2026-12-15"`, Workers Free; no paid add-ons, no R2 |

Auth for deploys is the existing Wrangler OAuth login (`npx wrangler whoami`);
no Cloudflare API token is stored in the repo or in `wrangler.toml`.

## API changes in 0.1.1 (backend contract)

These are the pieces the desktop bridge relies on; details are in
[SERVICES-ONLINE.md](SERVICES-ONLINE.md).

- **Pause/resume (seller-only):** `POST /listings/:id/pause` and
  `POST /listings/:id/resume`, bearer service token required.
  - `open → paused` and `paused → open`; repeating the current state is a
    no-op that still returns `{ ok: true, listing }`.
  - `409 listing_removed` for removed listings; `409 listing_expired` for
    expired listings, including a paused listing whose original 48 h expiry has
    passed. `404` for an unknown listing, `403` for another seller, `401`
    without a valid token.
  - Paused listings drop off the board (the feed only reads `open` rows), reject
    new requests (`409 listing_unavailable`) and bump (`409 listing_not_open`),
    but keep their details, existing requests and original expiry clock. A
    paused listing past expiry is reported as `expired` by `GET /me/listings`.
- **Code-free initial whisper:** `POST /listings/:id/request` now returns
  `whisperText: "requests: <summary>"` — no code, no `Nyxih` prefix. The client
  sends the full line `/w <sellerCharacter> requests: <summary>`.
  Seller replies remain `Nyxih #<code> accepted — invite coming` /
  `Nyxih #<code> declined`.
- **Code parser:** `REQUEST_CODE_RE` in `services/src/domain.js` matches both
  reply codes (`Nyxih #NX-…`) and the legacy `Nyxih request #NX-…` form.
  `parseRequestCode()` returns the uppercase code, or `null` for the code-free
  initial whisper. The bridge should use the same pattern for incoming
  `@From` lines.
- **Account deletion:** `DELETE /me` now also removes the deleted user's
  per-user `rate_limits` rows (listing-create/edit, request-create, review,
  report). `link:<ip-hash>` rows intentionally remain for link throttling.
- **Bestiary bulk + long unit names (deployed after the initial 0.1.1 cut):**
  `BULK_TYPES` includes `beasts` for PoE1 Bestiary listings (the renderer posts
  `bulkType: "beasts"` directly), and `details.unit` accepts up to 80 chars so
  long beast/item names (e.g. `Farric Flame Hellion Alpha`) validate.
- **Version:** `GET /health` and `GET /meta` report `"version": "0.1.1"`.

## Deploying

Prerequisites: `npx wrangler whoami` shows the Cloudflare account, and the
D1 id/route in `services/wrangler.toml` are correct. Run from the repo root or
`services/`:

```powershell
cd C:\AI\Projects\Nyxih\services
npx wrangler whoami
npx wrangler deploy
```

The deploy output lists the Worker URLs and `Current Version ID`; update the
table above when deploying. Wrangler is run via `npx` (4.174.0 used for this
release) and is not added to the root app dependencies.

Only when `services/migrations/` changes:

```powershell
npx wrangler d1 migrations apply nyxih-services --remote
```

This release did **not** change the D1 schema; migration `0001` was already
applied. Do not edit an applied migration — add `0002_*.sql` and apply it.

Admin secret setup/rotation (the value is never stored in the repo):

```powershell
npx wrangler secret put ADMIN_TOKEN
# then update %APPDATA%\Nyxih\services-admin-token.txt locally
```

Live logs: `npx wrangler tail nyxih-services`.

### Rollback

Use a previous Worker version when a deploy is bad; 0.1.1 has no schema change,
so a code rollback is complete and safe:

```powershell
cd C:\AI\Projects\Nyxih\services
npx wrangler deployments list
npx wrangler rollback 3f58f19e-db95-402b-8a27-1ab145b0f1e8 --yes
```

Rolling back to `3f58f19e` restores v0.1.0, which has the old
`Nyxih request #<code>: <summary>` whisper and no pause/resume endpoints — only
do that if the bridge is not yet relying on the 0.1.1 contract. Otherwise fix
forward with `npx wrangler deploy`. To roll back to a different prior version,
pass its id from `deployments list` (or run
`npx wrangler rollback <version-id> --name nyxih-services --yes` from anywhere).
After a rollback, `GET /health` should report the expected older version.

D1 Time Travel is available if a future migration needs data rollback:
`npx wrangler d1 time-travel restore nyxih-services --help` shows the
timestamp/bookmark flags. No D1 restore is needed for 0.1.1.

## Verification (2026-12-16, v0.1.1)

Run from the repo root; Node v26.13.0 was used.

```powershell
node --test services/test/services.test.mjs
node --test test/services-catalog.test.mjs test/services-log.test.mjs test/services-ui.test.mjs
node scripts/services-online-check.mjs
```

### Automated tests

- **Backend:** `9/9` tests pass. Covers the existing auth/categories/presence/
  board/request/review/admin/ban suites plus new tests for pause/resume guards
  (seller-only, removed, expired, paused-expired, idempotency, existing requests
  kept), the code-free whisper and reply/legacy code parser, and `DELETE /me`
  removing user content and per-user rate-limit rows.
- **Related client tests:** `28/28` pass across `services-catalog.test.mjs`,
  `services-log.test.mjs` and `services-ui.test.mjs`.

### Online smoke (`scripts/services-online-check.mjs`)

The script runs a full two-identity lifecycle against the deployed backend,
never prints service tokens, and deletes both temporary identities in cleanup
even when a step fails. Run with:

```powershell
node scripts/services-online-check.mjs
# or: node scripts/services-online-check.mjs https://nyxih-services.kyro-sohlen.workers.dev
# or: $env:NYXIH_SERVICES_BASE_URL = 'http://127.0.0.1:8787'; node scripts/services-online-check.mjs
```

With no argument/env it tries `https://services.nyxih.com` and falls back to
the workers.dev host on DNS/network failure. Result on 2026-12-16:
**19/19 checks PASS**, using the workers.dev fallback:

- health `0.1.1`; meta categories Carries / Crafting services / Bulk exchange,
  presence TTL 180 s; board baseline 0 listings.
- Two `/auth/link` identities, seller accepting heartbeat + buyer in-game
  heartbeat; listing created and visible on the available board.
- Pause → hidden from the board; resume → open and back on the board.
- Request created; `whisperText` was
  `requests: Boss carry — Online Check Target — 1 divine` (no code, no `Nyxih`
  prefix); seller lookup by code → `seen`.
- Accept returned `Nyxih #NX-… accepted — invite coming` and the reply code
  parsed back to the request code; invite returned `/invite <buyer>`;
  seller done → buyer complete → completed; buyer review public (`👍 1 · 👎 0`,
  completed requests 1); report created.
- Cleanup: `DELETE /me` 200 for buyer and seller, both tokens → `401`,
  board total 0 with the test listing gone.

Health/meta/board were also checked directly over HTTPS on both hosts:

- `GET https://nyxih-services.kyro-sohlen.workers.dev/health` →
  `{"ok":true,"service":"nyxih-services","version":"0.1.1",...}`;
  `/meta` → v0.1.1 categories/TTL; `/board` → `total: 0`.
- `GET https://services.nyxih.com/health` → v0.1.1 when the host is resolved
  via `curl.exe --resolve services.nyxih.com:443:104.21.16.1`.

Admin auth still works after the deploy (token read from
`%APPDATA%\Nyxih\services-admin-token.txt`, never printed):
`GET /admin/reports?status=open` → `200 {"ok":true,"reports":[]}`.

### D1 state after the smoke

Queried with `npx wrangler d1 execute nyxih-services --remote --json --command ...`:

| Table | Rows |
| --- | --- |
| `users`, `listings`, `presence`, `requests`, `reviews`, `reports`, `mod_actions` | 0 each |
| `rate_limits` | 1 (`link:<ip-hash>` count 2 from the two `/auth/link` calls) |

All test content is gone. The single `rate_limits` row is the per-IP link
throttle (30 links/hour) and is intentionally kept; if a pristine dev database
is wanted, reset it with:

```powershell
npx wrangler d1 execute nyxih-services --remote --command "DELETE FROM rate_limits WHERE key LIKE 'link:%';"
```

## DNS caveat for `services.nyxih.com`

At verification time the custom domain was live at Cloudflare's edge, but the
Windows system resolver on the dev machine still returned **NXDOMAIN** (negative
cache):

- `Resolve-DnsName services.nyxih.com -Type A` → DNS name does not exist.
- Cloudflare DoH (`https://cloudflare-dns.com/dns-query`) and
  `Resolve-DnsName services.nyxih.com -Type A -Server 1.1.1.1` → `104.21.16.1`,
  `104.21.32.1`.
- `curl.exe --resolve services.nyxih.com:443:104.21.16.1 https://services.nyxih.com/health`
  → `{"ok":true,...,"version":"0.1.1"}`.

The Worker and certificate are fine; only local DNS resolution is stale. Until
it clears (try `ipconfig /flushdns`), use the workers.dev host or let the
desktop bridge's custom-domain → workers.dev fallback do its job. The online
check script does the same fallback and prints a `NOTE` when it is used. This is
consistent with [SERVICES-ONLINE.md](SERVICES-ONLINE.md).

## Operational notes

- Free-tier budget: 100k Worker requests/day, 100k D1 row writes/day, 5M row
  reads/day, 5 GB storage. Heartbeats are 60 s while in game; board reads use a
  10 s public cache; presence is one overwritten row per user.
- Reports are stored in D1 and read through `GET /admin/reports`; there is no
  Discord webhook or scheduled cleanup cron in 0.1.1 (expiry is enforced lazily
  on read/action). Both remain follow-ups.
- Running the online check against production creates and removes two
  identities and consumes two link-rate-limit hits from the runner's IP. It
  never reads the admin token or prints service tokens; do not pass tokens as
  arguments.
- Never commit: the admin token, the `%APPDATA%` token file, Wrangler OAuth
  state/tokens, `services/.local/*.sqlite`, or `.dev.vars`. `wrangler.toml`
  contains only public resource ids.
