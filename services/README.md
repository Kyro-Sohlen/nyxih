# Nyxih Services — backend (Phase 0)

Local, tested API for the presence-aware Services board. **No Cloudflare account
is needed yet**: it runs against Node's built-in SQLite with zero npm
dependencies. The full design is in [../docs/SERVICES.md](../docs/SERVICES.md).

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
bans. The test suite is part of `npm run test:matrix`.

## What exists

- `migrations/0001_init.sql` — D1 schema (users, listings, presence, requests,
  reviews, reports, mod_actions, rate_limits).
- `src/domain.js` — pure validation: category tree, structured `details`,
  text/link/HTML limits, whisper/reply templates, request-code parsing.
- `src/app.js` — fetch handler with routes for `/health`, `/meta`,
  `/auth/link`, `/me`, `/me/listings`, `/presence`, `/board`, listings CRUD/bump,
  request create/lookup/actions, review create/edit/delete/list, reports, and
  `/admin/*`.
- `src/index.js` — Cloudflare Worker entry (`env.DB` D1 binding).
- `src/node-d1.js` / `dev-server.mjs` — local SQLite adapter + HTTP server.
- `test/services.test.mjs` — local integration tests.

### Endpoint summary

- Public: `GET /health`, `GET /meta`, `GET /board`, `GET /sellers/:id/reviews`.
- Auth: `POST /auth/link` (returns a service token **once**; bearer token for
  everything else), `GET/PATCH/DELETE /me`, `GET /me/listings`.
- Seller: `POST/PATCH/DELETE /listings`, `POST /listings/:id/bump`,
  `GET/POST /presence`.
- Requests: `POST /listings/:id/request` (buyer; returns request + whisper text),
  `GET /requests/code/:code` (seller popup; marks seen),
  `GET /requests/mine` / `GET /requests/incoming`,
  `POST /requests/:id/{seen,accept,decline,invite,done,complete,cancel,review}`.
  The server never sends game input; Accept/Invite return the reply whisper and
  `/invite` command for the client to send on the matching user click.
- Reviews: `POST /requests/:id/review` (buyer-only, completed request, once),
  `PATCH/DELETE /reviews/:id` (author within 24h).
- Reports: `POST /reports`.
- Admin (`Authorization: Bearer <ADMIN_TOKEN>`): `GET /admin/reports`,
  `POST /admin/reports/:id/resolve`, `POST /admin/users/:id/ban`,
  `POST /admin/listings/:id/remove`, `POST /admin/reviews/:id/remove`.

## Security / privacy choices

- Service tokens are random `nxs_` tokens; only SHA-256 hashes are stored. The
  link response shows the token once.
- No PoE cookies/passwords, no IP history (the link rate-limit key is a hash),
  no chat logs, no images, no payment data.
- Plain text only: links, HTML and control characters are rejected; body sizes
  and field lengths are capped. Reviews are ≤ 200 chars and only from a
  completed request.
- Per-token hourly quotas on writes; one pending request per buyer/listing;
  one review per request; only one active request action per state transition.
- Presence is one overwritten row per user; freshness is server time + 180 s
  TTL. Board rows are cached for 10 s. No heartbeat writes to D1 rate limits.
- Admin routes are hidden (404) unless `ADMIN_TOKEN` is configured; compare the
  bearer value against the secret. Do not commit secrets.

## Deploying to Cloudflare (later, $0)

Requires the existing free Cloudflare account and `nyxih.com` zone. Nothing
below needs a paid plan or card.

```powershell
# 1. Install/run wrangler (not added to the root app dependencies)
npx wrangler@latest login
npx wrangler@latest d1 create nyxih-services
# 2. Put the returned database_id into wrangler.toml
npx wrangler@latest d1 migrations apply nyxih-services --remote
npx wrangler@latest secret put ADMIN_TOKEN
npx wrangler@latest deploy
```

Then attach the custom domain `services.nyxih.com` (free Worker custom domain;
the zone is already on Cloudflare) via the dashboard or the commented `routes`
block in `wrangler.toml`. D1/Workers Free limits: 100k requests/day, 5M row
reads/day, 100k row writes/day, 5 GB; Cron Triggers included. We intentionally
do not use R2/images yet (R2 requires a billing profile).

## Not built yet

- Nyxih renderer/main integration: Services rail page, trade-login → service
  token bridge, presence heartbeat, Client.txt request/whisper watcher,
  one-action whisper/invite sending, incoming-request popup.
- Cloudflare resources/D1 id, deployment, custom domain, real two-account test.
- Background cleanup cron for old presence/requests/listings (can be added in
  Worker `scheduled()`; expiry is already enforced lazily on read/action).
- Open decisions in [docs/SERVICES.md](../docs/SERVICES.md) §11.
