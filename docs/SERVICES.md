# Nyxih Services — design draft

**Status:** draft for review (2026-12-15). Not implemented yet.

Presence-aware listing board for in-game services: boss carries, trials, group
runs, and bulk exchanges. Nyxih is a **listing board only** — no payments,
escrow, chat, account access, or real-money trading.

## 1. External constraints (checked 2026-12-15)

- **GGG OAuth registration is currently closed.** Path of Exile's developer docs
  say: *"We are currently unable to process new applications."*
  ([getting started](https://www.pathofexile.com/developer/docs/index)).
  So "verified PoE account via OAuth", official character verification and
  account age/challenges cannot be built right now.
- Official OAuth would allow `account:profile` (uuid, name, locale, twitch),
  `account:characters` (name, realm = `pc`/`poe2`, class, league, level) and
  `account:leagues`; there is no account-age field and no reliable challenge
  field for the account.
  ([authorization](https://www.pathofexile.com/developer/docs/authorization),
  [reference](https://www.pathofexile.com/developer/docs/reference))
- Do **not** reverse-engineer or add undocumented GGG endpoints, and do not
  auto-send game input. GGG's third-party policy requires public OAuth clients
  for independent executables that use its APIs, and treats automated input
  beyond manual single-action macros as a violation.
- Our current trade login is a local website session: PoE 1 `/api/profile`
  gives the account name; the PoE 2 new-site login currently exposes only the
  session cookie. We will use that only to **link** the seller locally; we will
  not send POESESSID or session cookies to the Services backend.
- **Revisit** official OAuth if registration reopens. A verified badge can be
  added later; do not promise it now.

## 2. Identity

- One tiny Services identity per installation, created automatically from the
  existing trade login. No separate username/password/signup.
- The app stores a random service token locally (OS-protected storage); the
  server stores only its hash. Every Services request uses that bearer token.
- Link what we can:
  - PoE 1 account name from the local trade session.
  - Character name / IGN (PoE 2: confirm once because the new-site login does
    not give us the account name; or link a PoE 1 account if present).
- Show **"Linked via Nyxih login"**, not "verified". A linked session proves
  local possession of a GGG session to the app; it is not a backend-verified
  identity.
- PoE accounts are free, so linking does not eliminate throwaway spam. Rate
  limits, caps, reports, expiry and moderation do that work.
- Optional later: Discord OAuth for contact/community identity; never required
  to post. No PoE passwords or session cookies are ever sent to our server.
- Services bans revoke the token, hide listings and block new posts. The
  offline overlay/trade/price-check features cannot be remotely banned; if an
  app-wide check is wanted later it is a separate, easily-bypassed feature.

## 3. Presence and heartbeat

**Goal:** show "who is actually available right now" without stale listings.

| State | Meaning | Shown as |
|---|---|---|
| Available | Fresh heartbeat, in game, `accepting`, not AFK | Green dot; included in "Available now" |
| AFK | Fresh heartbeat, in game, AFK or `accepting` off | Amber dot + AFK time |
| Offline | No fresh heartbeat (app/game closed, crash, logout) | Gray dot + last seen |
| Paused | Listing paused or expired | Not in board |

- **Heartbeat interval:** 60 s while Nyxih is running with the game active
  (90 s is acceptable if the free-tier write budget is tight). The BP's 3–5
  minute interval would make AFK/offline status up to 10 minutes stale.
- **Server TTL:** 180 s. Do not trust client timestamps for freshness.
- **Immediate events, no waiting for the timer:** presence toggle, game
  focus/blur, AFK transition, character/level change, listing create/pause,
  game exit/quit. Send a final `inGame:false` when the game closes; the TTL is
  the crash fallback.
- **AFK:** auto from Windows idle time or game unfocused for 5 min, plus a
  manual **Available / AFK** toggle. Nyxih-detected; GGG's internal AFK flag is
  not available.
- **Character / level / league:** active character and level from Client.txt
  (level-up lines), plus a one-time seller-selected character/service level
  where the log does not know it; show "updated Xm ago". Do not invent
  precision. PoE 1 account linking does not prove the character.
- **Listings are not deleted when someone goes offline.** Default board /
  "Available now" hides stale/AFK sellers; an "All" or seller view can show
  them offline with last seen. This is more useful and less confusing than
  listings vanishing mid-click. Listings auto-expire (default 48 h, refreshable)
  and can be paused by the seller.
- Server computes availability as:
  `fresh heartbeat AND in_game AND accepting AND NOT afk AND listing.status='open'`.
- Presence is one overwritten row per user; **no history**, no exact location.
  The board may show "in hideout" / "mapping" only if the seller opts in.
- Presence is entirely local to Nyxih + our Worker. **It adds zero GGG API
  calls** and does not depend on the GGG session after linking.

## 4. Categories and structured fields

Game-aware fields (PoE 1 and PoE 2 differ). Common columns: game, league,
region (`EU`, `NA`, `ASIA`, `OCE`, `OTHER`), price + in-game currency, contact,
availability, expiry, `details_json` validated per kind.

### v1 (safe categories)

- **Boss carries / pinnacle encounters**
  - boss/encounter (game-specific list + custom), loot rule
    (`your_loot` / `carry_keeps_loot` / `split`), spots, region, price.
  - PoE 1: Voidstones, Maven, Uber bosses, etc.; PoE 2: pinnacle bosses and
    trials. Do not mix game-specific options.
- **Trials / ascendancy**
  - trial type (PoE 1 labs, PoE 2 Trial of the Sekhemas / Trial of Chaos),
    spots, service character level, price, region.
- **Group runs / rota / XP**
  - activity (5-way, breach/rota, group XP, etc.), spots open, runs per batch,
    price per set/run, region, optional support/aura role.
  - **Group play only.** No account piloting, no bots, no "aurabot"/resetter
    automation services.
- **Bulk sets / bulk exchange**
  - item/set type, quantity/unit, price, league, region; preview text or regex
    for maps/bulk items; optional "must buy full set".
  - Cap preview size (e.g. 1,000 characters) and keep it plain text. No images
    at launch.

### Deferred / disallowed

- Account sharing, account piloting, "leveling" someone's account, RMT.
- Automation/botting services ("aurabot", automated resetters, scripted play).
- Crafting/bench services that need account access, and collateral-based
  crafting at launch — high scam/chargeback risk. If added later: no account
  access, explicit collateral rule, mod approval or a separate high-risk flag.
- Full-tab sales with images or huge item dumps at launch; start with capped
  bulk sets/preview text and revisit.
- Arbitrary links, HTML, Discord invite links, or "other" free-text categories
  at launch. Report/ban anyone attempting banned services.

## 5. Trust and scam reduction

- **No account age or challenge verification** is available right now. Show
  only what we actually have: linked account/character, game, league, level,
  region, current presence, listing history, and self-reported vouches.
- **Vouch prompt:** after the buyer clicks **Copy whisper** (and the server
  records a contact event), show a small local prompt later (5–10 min, or next
  time they open Services): "Did your service with @Seller go smoothly?
  Yes / Skip". One vouch per buyer account per listing, and one per buyer per
  seller per 24 h. Only buyers with a recorded whisper click are eligible.
  Label the count **self-reported**; no star ratings or free-text reviews in
  v1. It is not proof and can still be farmed; it is a weak signal only.
- **Reports** on listings and sellers; report reasons; mod queue; hide/remove,
  warn, suspend, ban. Repeated fake reports are rate-limited.
- **Disclaimer** in the Services tab and on posts: Nyxih is a listing board,
  not a party to the trade, no escrow/insurance/payments, trade at your own
  risk; not affiliated with or endorsed by Grinding Gear Games.
- Start conservative: new accounts/categories can require mod approval until
  the rules settle.

## 6. Data model (D1 / SQLite sketch)

All times are Unix seconds. Text is plain text, stripped and length-capped
server-side. No images, chat, payments, PoE tokens, or IP history stored.

```sql
users (
  id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  poe_account TEXT,                 -- PoE 1 account name linked locally, nullable
  poe_character TEXT,               -- PoE 2 character / IGN, nullable
  display_name TEXT NOT NULL,       -- character name or chosen display name
  contact_discord TEXT, contact_ign TEXT, region TEXT,
  accepting INTEGER NOT NULL DEFAULT 0,
  show_character INTEGER NOT NULL DEFAULT 1, show_level INTEGER NOT NULL DEFAULT 1,
  banned_at INTEGER, banned_reason TEXT, last_seen_at INTEGER
);

listings (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL, league TEXT NOT NULL, kind TEXT NOT NULL,
  title TEXT NOT NULL, description TEXT NOT NULL,
  price_amount REAL, price_currency TEXT, region TEXT,
  status TEXT NOT NULL DEFAULT 'open',   -- open | paused | removed | expired
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  bumped_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, removed_at INTEGER
);
CREATE INDEX listings_feed ON listings(status, game, league, kind, expires_at, bumped_at);
CREATE INDEX listings_user ON listings(user_id, status);

presence (                             -- one row per user, overwritten; no history
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  game TEXT, league TEXT, character_name TEXT, class TEXT, level INTEGER,
  in_game INTEGER NOT NULL DEFAULT 0, afk INTEGER NOT NULL DEFAULT 0,
  afk_since INTEGER, accepting INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
);

contacts (                             -- whisper-copy events, enables vouch
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  buyer_user_id TEXT NOT NULL, listing_id TEXT NOT NULL, seller_user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX contacts_buyer ON contacts(buyer_user_id, listing_id, created_at);

vouches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  buyer_user_id TEXT NOT NULL, seller_user_id TEXT NOT NULL,
  listing_id TEXT, created_at INTEGER NOT NULL,
  UNIQUE (buyer_user_id, listing_id)
);

reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, listing_id TEXT, reporter_user_id TEXT,
  seller_user_id TEXT, reason TEXT NOT NULL, note TEXT,
  created_at INTEGER NOT NULL, resolved_at INTEGER, resolved_by TEXT, action TEXT
);

mod_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, mod_id TEXT NOT NULL,
  target_type TEXT NOT NULL, target_id TEXT NOT NULL, action TEXT NOT NULL,
  note TEXT, created_at INTEGER NOT NULL
);
```

Notes:

- Presence row is retained for last-seen; `expires_at` is used for freshness,
  not deletion. No index on `updated_at`/`expires_at` so heartbeat updates are
  one row write. Cleanup removes old offline presence only after a long grace
  period (e.g. 7 days).
- Listings: default expiry 48 h; seller can refresh/bump (rate-limited);
  archived/removed rows purged after 7–30 days. Reports kept ~90 days; mod
  actions ~180 days. Account deletion removes listings, presence, contacts,
  vouches; reports are anonymized.
- Vouch count is computed with an indexed query; no denormalized counters to
  keep in sync.
- D1 Time Travel + a periodic export for backups (no R2/image billing needed
  for v1).

## 7. API surface (Worker, `/v1`)

All JSON, bearer service token except public board read. Renderer never calls
this directly; the main process does, so no secrets/CSP surface is added to the
window.

- `POST /auth/link` — create/attach a Services identity from the local trade
  login; body: linked PoE 1 account (optional), IGN/character, contact, region;
  returns service token once.
- `GET /me`, `PATCH /me` (contact, region, show-level/character, accepting),
  `DELETE /me` (delete Services data).
- `POST /presence` — heartbeat/event: `{game, league, character, class, level,
  inGame, afk, afkSince, accepting}`; server sets timestamps/TTL; returns
  `{now, ttl, banned}`. Also `POST /presence/offline` for final event.
- `GET /board?game=&league=&kind=&available=1&region=&q=&cursor=` — returns
  open listings + computed presence + usable vouch count; default
  `available=1`; short edge cache (10–15 s).
- `POST /listings` (max 5 active per account), `PATCH /listings/:id`,
  `DELETE /listings/:id`, `POST /listings/:id/bump`.
- `POST /listings/:id/contact` — buyer clicked whisper copy (for vouch
  eligibility; no message content).
- `POST /listings/:id/vouch` — buyer vouch after a contact event; limits above.
- `POST /reports` — listing/user report.
- Admin routes under a separate secret/Cloudflare Access-protected path (queue,
  hide, pause, ban); report alerts to a Discord webhook.

Validation/limits:

- Allowlists for game, league, kind, currency, region, report reasons.
- Title ≤ 80, description ≤ 500, preview/details caps; reject HTML, URLs and
  unknown fields; strip/escape on render.
- One active listing per user per **kind** (or at most 5 total), create/edit
  rate limits, post cooldown, report/vouch limits; per-token and per-IP limits.
- Polling only while Services tab is open (20–30 s, plus manual refresh);
  heartbeat only while accepting/online. No WebSockets in v1.
- Graceful failure: if the Worker returns an error, the Services tab shows
  offline/retry; the rest of Nyxih works unchanged.

## 8. Free hosting on the existing Cloudflare account

Use the existing Cloudflare account + `nyxih.com`; **no paid plan, no card**:

- Worker: `services.nyxih.com` custom domain (free custom domain + certificate
  on Workers Free; the domain renewal is already paid).
- Workers Free: 100,000 requests/day, 10 ms CPU, 5 Cron Triggers; D1 Free:
  5,000,000 row reads/day, 100,000 row writes/day, 5 GB storage, 10 databases;
  no egress charges.
  ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
  [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/))
- No R2/images in v1 (R2 requires adding a payment method/billing profile even
  for the free tier). No paid auth, email, or custom domain service. Discord
  webhook for reports is free. Durable Objects (WebSocket presence) are
  available on Workers Free if we ever need them.
  ([R2 pricing](https://developers.cloudflare.com/r2/pricing/),
  [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/))

Budget math (60 s heartbeat, 20–30 s board refresh only while tab open):

- 100k Worker requests/day ≈ 100 users online 8 h/day at 60 s heartbeat +
  60 s refresh (or ~35 online 24/7).
- 100k D1 row writes/day ≈ 200 users online 8 h/day at 60 s heartbeat.
- Board reads are cached and indexed; D1 read budget is ample.
- If growth approaches limits: move presence to a Durable Object/WebSocket,
  increase cache time, and only then consider a paid tier. Free limits fail
  hard rather than auto-charging.
- Local development with `wrangler dev` + local D1 needs no Cloudflare account;
  deployment later uses the existing account. Never commit Cloudflare tokens
  or OAuth secrets.

## 9. Moderation and bans

- Report reasons: scam/not delivered, banned service (account sharing, RMT,
  botting), abusive, spam, fake listing, other.
- Admin can hide/pause a listing, remove it, suspend or ban the account, and
  record a mod action. Banned tokens are rejected on every write and listed
  post; listings are hidden. Ban reasons recorded; no full chat logs exist.
- Discord webhook alerts mods on reports; admin UI can be a tiny
  secret-protected page or Worker route. No full-time moderation is automated;
  reports and disputes still need a human eventually.

## 10. Phases and open decisions

### Phase 0 — this draft + local prototype

- Spec, D1 schema/migrations, Worker skeleton + tests using local D1, mock
  Services UI in Nyxih (sample online/AFK/offline sellers, Available now filter,
  post form, whisper copy).

### Phase 1 — v1 launch

- Trade-login linking, listings CRUD, heartbeat/presence, Available now,
  whisper copy, reports/admin, expiry, categories above, vouch prompt (or defer
  vouches if mod load is high), `services.nyxih.com` on the free plan.

### Phase 2 — later

- Verified GGG OAuth if registration reopens; crafting/collateral with
  safeguards; richer trust/reputation; images (R2 + moderation) only if worth
  the risk; WebSocket presence via Durable Object if load warrants.

### Open decisions before Phase 1 code

1. **Identity:** accept "linked via trade login" for now, with PoE 2 sellers
   confirming their IGN/character once? (Recommended; OAuth is closed.)
2. **Categories:** launch without crafting/collateral and without any
   botting/account-sharing services? (Recommended.)
3. **Board entry:** browse read-only without posting; posting/heartbeat requires
   the linked identity. Browsing requires no login.
4. **Vouches:** enable the self-reported prompt in v1, or wait until after the
   first mod tools/community? (Recommended: include it, clearly labelled.)
5. **Do we make one Cloudflare Worker + D1 now under the existing account**, or
   keep working fully local until the spec/UI is approved? (Recommended: local
   `wrangler dev` first, deploy when the UI is ready.)
