# Nyxih Services — backend

Deployed, tested API for the presence-aware Services board. **Live backend:**
Worker `nyxih-services` + D1 `nyxih-services` in the existing free Cloudflare
account — https://services.nyxih.com (custom domain) with
https://nyxih-services.kyro-sohlen.workers.dev as fallback. Exact resources,
deploy/rollback commands and verification evidence are in
[../docs/SERVICES-DEPLOYMENT.md](../docs/SERVICES-DEPLOYMENT.md); the full
design is in [../docs/SERVICES.md](../docs/SERVICES.md).

Local development and tests still need **no Cloudflare account**: they run
against Node's built-in SQLite with zero npm dependencies.

Nothing here talks to GGG. The desktop client owns game input, log watching and
one-action whispers/invites; this API stores listings, presence heartbeats,
requests, reviews and reports.

## Run locally

```powershell
# from the repo root
npm run services:dev
# -> http://127.0.0.1:8787  (SQLite at services/.local/nyxih-services.sqlite)
```

`ADMIN_TOKEN` defaults to `dev-admin-not-for-production` locally. Override with
`$env:ADMIN_TOKEN = '...'`. Try:

```powershell
Invoke-RestMethod http://127.0.0.1:8787/health
Invoke-RestMethod http://127.0.0.1:8787/meta
```

## Test

```powershell
npm run test:services          # from the repo root
cd services; npm test          # same tests
```

Tests use in-memory SQLite and cover auth/link, category validation,
presence/availability, request lifecycle (accept/invite/done/complete),
request-bound reviews and edits, expiry/cooldowns, reports, admin actions and
bans, plus the character-first identity link (required `poeCharacter`, optional
`displayName` fallback, `PATCH /me` display-name rules), pause/resume listing
guards, the code-free initial whisper and reply/legacy request-code parsing,
and `DELETE /me` cleanup. The test suite is part of `npm run test:matrix`.

Two-identity online smoke against the deployed backend (or a local
`services/dev-server.mjs`):

```powershell
# from the repo root
node scripts/services-online-check.mjs
node scripts/services-online-check.mjs http://127.0.0.1:8787   # local dev server
```

It checks that a link without a character is rejected (`400 poeCharacter`),
links the seller with an explicit display name and the buyer without one
(expecting the character fallback), exercises presence, listing + pause/resume,
board, request (code-free whisper), accept/invite/done/complete, review and
report, then deletes both identities via `DELETE /me` and confirms the board is
clean. It tries `services.nyxih.com` first and falls back to workers.dev when
the custom domain cannot be resolved. Tokens are never printed; test data is
cleaned up even on failure.

## What exists

- `migrations/0001_init.sql` — D1 schema (users, listings, presence, requests,
  reviews, reports, mod_actions, rate_limits).
- `src/domain.js` — pure validation: category tree, structured `details`,
  text/link/HTML limits, whisper/reply templates, request-code parsing.
- `src/app.js` — fetch handler with routes for `/health`, `/meta`,
  `/auth/link`, `/me`, `/me/listings`, `/presence`, `/board`, listings CRUD/bump,
  pause/resume, request create/lookup/actions, review create/edit/delete/list,
  reports, and `/admin/*`.
- `src/index.js` — Cloudflare Worker entry (`env.DB` D1 binding).
- `src/node-d1.js` / `dev-server.mjs` — local SQLite adapter + HTTP server.
- `test/services.test.mjs` — local integration tests (10).

### Endpoint summary

- Public: `GET /health`, `GET /meta`, `GET /board`, `GET /sellers/:id/reviews`.
- Auth: `POST /auth/link` — requires `poeCharacter` (`400` with field
  `poeCharacter` when missing/invalid); `displayName` is optional and falls
  back to the character; account/region/contact stay optional; returns a
  service token **once** (bearer token for everything else). `GET/PATCH/DELETE
  /me`, `GET /me/listings`; `PATCH /me` keeps a supplied `displayName`
  non-empty.
- Seller: `POST/PATCH/DELETE /listings`, `POST /listings/:id/bump`,
  `POST /listings/:id/pause` / `POST /listings/:id/resume` (seller-only
  open↔paused; removed/expired rejected; returns `{ok, listing}`),
  `GET/POST /presence`.
- Requests: `POST /listings/:id/request` (buyer; returns the request, its code
  and the code-free `whisperText` — `requests: <summary>` — which the client
  sends as `/w <sellerCharacter> requests: <summary>`),
  `GET /requests/code/:code` (seller popup; marks seen),
  `GET /requests/mine` / `GET /requests/incoming`,
  `POST /requests/:id/{seen,accept,decline,invite,done,complete,cancel,review}`.
  The server never sends game input; Accept/Invite return the reply whisper and
  `/invite` command for the client to send on the matching user click. Seller
  replies carry the code: `Nyxih #NX-… accepted — invite coming` /
  `Nyxih #NX-… declined`; `REQUEST_CODE_RE` / `parseRequestCode()` in
  `src/domain.js` parse those replies and the legacy
  `Nyxih request #NX-…` form (not the code-free initial whisper).
- Reviews: `POST /requests/:id/review` (buyer-only, completed request, once),
  `PATCH/DELETE /reviews/:id` (author within 24h).
- Reports: `POST /reports`.
- Admin (`Authorization: Bearer <ADMIN_TOKEN>`): `GET /admin/reports`,
  `POST /admin/reports/:id/resolve`, `POST /admin/users/:id/ban`,
  `POST /admin/listings/:id/remove`, `POST /admin/reviews/:id/remove`.

## Security / privacy choices

- Service tokens are random `nxs_` tokens; only SHA-256 hashes are stored. The
  link response shows the token once.
- Character-first identity (0.1.2): the in-game character is the required
  identity field (it can come straight from Client.txt), while display name is
  optional and defaults to the character. A link without a character is
  rejected (`400`, field `poeCharacter`) even if an account or display name is
  sent. Old clients that send both fields still link as before; `PATCH /me`
  accepts `poeCharacter` and optional non-empty `displayName` independently.
- No PoE cookies/passwords, no IP history (the link rate-limit key is a hash),
  no chat logs, no images, no payment data.
- The initial request whisper is code-free; the single-use request code stays on
  the request/UI and in seller replies. Validation on the seller side uses the
  buyer character + listing summary, with reply-code matching for status.
- Plain text only: links, HTML and control characters are rejected; body sizes
  and field lengths are capped. Reviews are ≤ 200 chars and only from a
  completed request.
- Per-token hourly quotas on writes; one pending request per buyer/listing;
  one review per request; only one active request action per state transition.
- Presence is one overwritten row per user; freshness is server time + 180 s
  TTL. Board rows are cached for 10 s. No heartbeat writes to D1 rate limits.
- Paused listings leave the board and reject new requests/bumps but keep their
  details and original 48 h expiry; resuming an expired listing is refused.
  `DELETE /me` removes the user's listings, presence, requests, reviews,
  reports and per-user rate-limit rows (the per-IP `link:` throttle stays).
- Admin routes are hidden (404) unless `ADMIN_TOKEN` is configured; compare the
  bearer value against the secret. Do not commit secrets.

## Deployed on Cloudflare ($0)

The Worker is live at **https://services.nyxih.com** and
**https://nyxih-services.kyro-sohlen.workers.dev** on the free Cloudflare
account and `nyxih.com` zone. `wrangler.toml` in this folder holds the real D1
database id and custom-domain route; Wrangler auth uses the existing login (no
API token or secret is committed). Deploy from this folder:

```powershell
npx wrangler whoami
npx wrangler deploy
```

Only when `migrations/` changes:
`npx wrangler d1 migrations apply nyxih-services --remote`. Rotate the admin
secret with `npx wrangler secret put ADMIN_TOKEN` (local copy:
`%APPDATA%\Nyxih\services-admin-token.txt`, never commit/print it).

Resources, the 0.1.2 contract (required character + optional display name,
pause/resume, code-free initial whisper, reply code parser), rollback
(`npx wrangler rollback <version-id> --yes`), the DNS note and the full
verification log are in
[../docs/SERVICES-DEPLOYMENT.md](../docs/SERVICES-DEPLOYMENT.md).

D1/Workers Free limits: 100k requests/day, 5M row reads/day, 100k row writes/day,
5 GB; Cron Triggers included. R2/images are intentionally not used yet (R2
requires a billing profile).

## Not built yet

- Background cleanup cron for old presence/requests/listings (can be added in
  Worker `scheduled()`; expiry is already enforced lazily on read/action).
- Report alerts (Discord webhook) and a small admin UI.
- Open decisions in [docs/SERVICES.md](../docs/SERVICES.md) §11.

The desktop bridge and live Services window landed in app 0.108.0; their
contract and follow-ups are tracked in
[../docs/SERVICES-ONLINE.md](../docs/SERVICES-ONLINE.md).
