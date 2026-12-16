# Services backend — Cloudflare setup and open/closed-source options

**Status:** current as of 0.108.1 (backend 0.1.2). Written after the question
"how is the Cloudflare side actually set up, and should the backend be split
into a private repo like Gemini suggested?"

## Short answer

We did **not** split the backend into a private repository. The Cloudflare
Worker, D1 access layer, validation, rate limits, moderation routes and
deployment docs live in this **public GPL-3.0 repo** under `services/` and
`docs/SERVICES-DEPLOYMENT.md`. No secrets are in the repo:
`ADMIN_TOKEN` is a Cloudflare Worker secret with a local copy outside git, and
deployment uses the existing Wrangler OAuth login (no Cloudflare API token is
stored in the repo).

The backend is server-authoritative and already applies validation, caps,
quotas and rate limits on Cloudflare. Splitting it into a private repo would
hide the implementation and anti-abuse thresholds and make a copycat backend
less convenient, but it would **not** make the endpoints secret (the desktop
client must call them), and it would not replace server-side enforcement. It is
a reasonable next step if you want the moderation/anti-abuse logic private; not
an emergency fix.

## What is actually deployed

| Piece | Current setup |
| --- | --- |
| Cloudflare account | Existing free account (Wrangler OAuth login) |
| Worker | `nyxih-services` (Workers Free), `services/src/index.js` with D1 binding `DB` |
| D1 | `nyxih-services`, region EEUR; one migration `0001_init.sql`; tables: users, listings, presence, requests, reviews, reports, mod_actions, rate_limits, d1_migrations |
| Custom domain | `https://services.nyxih.com` (custom domain on the existing `nyxih.com` zone) |
| Fallback host | `https://nyxih-services.kyro-sohlen.workers.dev` (workers.dev enabled) |
| KV / Durable Objects / R2 | **Not used** — Worker + D1 only; no paid add-ons |
| Backend framework | Plain JS `fetch` handler + pure validation module; local tests use Node SQLite with zero npm dependencies |
| Deploy | Manual `npx wrangler deploy` from `services/`; no backend deploy workflow in GitHub Actions |
| Admin | API-only (`/admin/*` with `Authorization: Bearer <ADMIN_TOKEN>`); no admin UI; token local copy at `%APPDATA%\Nyxih\services-admin-token.txt` |
| Backups | D1 SQL export and deployment history captured with the 0.108.0 stable backup; Cloudflare D1 Time Travel is also available |

Exact IDs, version history, deploy/rollback commands and verification logs are
in [SERVICES-DEPLOYMENT.md](SERVICES-DEPLOYMENT.md). See
[SERVICES-ONLINE.md](SERVICES-ONLINE.md) for the client bridge contract.

## How auth and identity work today

1. `POST /auth/link` creates an identity and returns a random token (`nxs_` +
   32 random bytes, 64 hex chars) **once**. The server stores only its SHA-256
   digest in `users.token_hash`.
2. The desktop **main process** stores the token encrypted on this PC via
   Electron `safeStorage` (Windows DPAPI). Renderers never see it; only the
   main process attaches it as `Authorization: Bearer …` to writes.
3. Every write is validated and authorised on the Worker: the token must match
   a user row, the user must not be banned, and resource ownership is checked
   (seller-only listing edits/pause/bump, buyer/seller-only request actions,
   buyer-only reviews).
4. Identity fields are self-asserted, **not GGG-verified**: a PoE 1 account
   name is attached only when the local trade login exposes one; from 0.1.2 a
   character name is required and the 0.108.1 client takes it (plus level)
   automatically from Client.txt. GGG OAuth is not available for this kind of
   third-party registration, so there is no proof that the character/account
   belongs to the person linking.
5. Tokens are long-lived bearer tokens until the user deletes Services data
   (`DELETE /me`, which removes the user and revokes the token). Local unlink
   removes the local token but does not delete the server identity.
6. No GGG cookies, POESESSID, passwords or game session data are sent; the
   Worker never talks to GGG.

### Server-side enforcement and rate limits

- Body size cap (32 KiB), strict field validation and text/link/HTML limits in
  `services/src/domain.js`; no client-supplied trust for prices, states,
  ownership or timestamps.
- Per-IP link limit: 30/hour (SHA-256 of the IP, never the raw IP).
- Per-user limits (D1 `rate_limits`): listing create 20/h, listing edit 120/h,
  request 30/h, review 30/h, report 20/h; bump once per hour.
- Caps and TTLs: 5 active listings per user; listings 48 h; presence 180 s;
  pending requests 5 min; active requests 24 h; review window 24 h; one review
  per completed request; one active request per buyer/listing; request
  cancel/decline/expiry rules enforced server-side.
- Content rules: board only, no links in free text, banned categories
  reportable, reports + admin resolve/remove/ban routes, mod action log.
- Public reads: `/health`, `/meta`, `/board`, `/sellers/:id/reviews`. No CORS
  headers are emitted; the Electron main process calls the API from Node, not
  from a browser page.

### What is *not* in place yet

- No Cloudflare WAF/bot-management rules or Turnstile on `/auth/link`; abuse
  relies on the Worker's per-IP/per-token limits and manual moderation.
- Long-lived tokens with no expiry/rotation (they live in DPAPI storage on the
  PC).
- No PoE ownership proof (see above); identity is reputation/moderation-based.
- No admin UI; moderation is curl/PowerShell against `/admin/*` or via the
  online check's admin verification.
- No automated D1 backups beyond the captured 0.108.0 snapshot / D1 Time
  Travel.
- Backend source, deployment account/database/version IDs and rate-limit
  thresholds are public in this repository's history.

## How this compares to Gemini's split-repo recommendation

| Recommendation | Current state |
| --- | --- |
| Keep desktop client open-source (GPL-3.0), no secrets | **Done.** The repo is public GPL-3.0; no API keys/admin flags/secrets in client; admin token stays outside; only the public Services URL and normal bearer requests are in the client. |
| Keep Worker, D1 logic, rate limits, moderation rules private | **Not done.** All of `services/**` and deployment docs are in the public repo and its history. |
| Enforce validation, limits and caps on the Worker, not the client | **Done.** Client checks are only UX mirroring; the Worker validates everything and owns caps/TTLs/ownership. |
| Require a valid PoE account link | **Only self-asserted.** No GGG OAuth; PoE 1 account name is best-effort local trade-login metadata, character comes from Client.txt. GGG does not offer open OAuth registration for this. |
| Short-lived session token for every write | **Not done.** Long-lived bearer token, encrypted at rest on the PC; deletes revoke it; no expiry/rotation yet. |
| Protect Cloudflare quota from forks/spoofing | **Partially.** Per-IP link limit + per-user quotas + 5-listing cap + admin bans; no WAF/Turnstile; endpoints and client request patterns are public; free-tier quotas are the outer limit. |

Copycat clients can always observe endpoints and request shapes from the
running app; a private backend mainly prevents someone from cloning the Worker
source, seeing exact thresholds, and reusing the moderation logic. Real abuse
resistance comes from server-side limits, Cloudflare protection and moderation.
Also note: the backend code is already in the public git history, so moving it
to a private repo now keeps **future** implementation private, not past
commits, unless history is rewritten.

## If you want the split (recommended shape)

1. Create a **new private repo**, e.g. `nyxih-services`, with fresh history:
   move `services/**`, `docs/SERVICES-DEPLOYMENT.md`, backend deployment/ops
   notes and the D1 migration/export tooling. Do not push the existing shared
   history; that would carry the old public backend commits along.
2. Keep the public repo GPL-3.0 with the desktop app, the client bridge, the
   public API contract (`docs/SERVICES-ONLINE.md` / `docs/SERVICES.md` and the
   endpoint/validation essentials), and a public two-identity smoke client if
   useful. Remove backend source and infrastructure IDs (Cloudflare account,
   D1 id, Worker version IDs) from the public docs.
3. Deploy from the private repo with Wrangler; keep `ADMIN_TOKEN` only in
   Cloudflare + `%APPDATA%`; no secrets ever in either repo.
4. Treat the backend licensing as its own decision: the existing public
   commits remain GPL-3.0; your own code can be licensed separately in the new
   private repo.
5. Independently of the split, the useful hardening steps are:
   disable the `workers.dev` fallback if not needed; add Cloudflare WAF/rate
   limiting or Turnstile on `/auth/link`; add token expiry/rotation; remove
   account/database IDs from public docs; add alerting/monitoring and a
   documented admin-token rotation; keep the existing server-side validation
   and caps.

This document is descriptive, not legal advice; if the split is wanted, the
main practical work is moving the backend files to a fresh private repo and
updating deployment docs, with no change to the desktop client's API contract.
