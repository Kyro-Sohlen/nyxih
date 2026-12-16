# Nyxih Services — design and v1 launch notes

**Status:** v1 **live in 0.108.0** (2026-12-16); **0.108.1** (2026-12-16) adds
Client.txt auto-read character/level identity fields (display name optional,
character fallback); **0.108.2** (2026-12-16) adds Discord/Ko-fi community and
support links; **0.108.3** (2026-12-16) applies the **SLIM** layout (34px
topbar Discord + official Ko-fi symbol, About dark banner, one quiet Discord
link in the Services menu, no Services Ko-fi/sidebar block, tray unchanged).
The Cloudflare Worker + D1 backend (v0.1.2) is deployed at
`https://services.nyxih.com` (fallback `nyxih-services.kyro-sohlen.workers.dev`;
deploy record and 20/20 online check in
[`SERVICES-DEPLOYMENT.md`](SERVICES-DEPLOYMENT.md)). The main-process live
bridge (token store, heartbeat/presence, board/listings, requests, incoming
whisper matching + polling, one-action game sends), the live Services window /
menu / popup and the offline smoke transport are wired in Nyxih; preview sample
data and demo controls are gone. Contracts:
[`SERVICES-ONLINE.md`](SERVICES-ONLINE.md); UI: [`SERVICES-UI.md`](SERVICES-UI.md);
passive Client.txt bridge: [`SERVICES-CLIENT-LOG.md`](SERVICES-CLIENT-LOG.md).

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
- **User-clicked macros are allowed, with limits.** GGG's policy: macros must be
  manually invoked by the user; each invocation has one set function and may
  perform **one action** that interacts with the game (sending a single chat
  message or command counts as one action). Automated invocations — timers,
  reacting to file changes, reading the screen — are not allowed. Therefore:
  - one click may send **one** whisper or **one** `/invite` command;
  - no auto-accept, auto-invite, auto-reply, retries, or chained actions
    (Accept + Invite in one click is two actions);
  - reading Client.txt to **display** an incoming request is passive; it must
    never itself trigger game input;
  - keep Copy as the fallback for every direct action, and only send when the
    user explicitly clicks.
  Independent executables using GGG APIs must use a public OAuth client;
  Services itself does not call GGG APIs. See
  [GGG API policies](https://www.pathofexile.com/developer/docs/index).
- Our current trade login is a local website session: PoE 1 `/api/profile`
  gives the account name; the PoE 2 new-site login currently exposes only the
  session cookie. We will use that only to **link** the seller locally; we will
  not send POESESSID or session cookies to the Services backend.
- **Revisit** official OAuth if registration reopens. A verified badge can be
  added later; do not promise it now.

## 2. Identity

- One tiny Services identity per installation, created automatically from the
  game profile Nyxih already reads from Client.txt (campaign tracker). No
  separate username/password/signup.
- The app stores a random service token locally (OS-protected storage); the
  server stores only its hash. Every Services request uses that bearer token.
- **Character name + level are auto-read from Client.txt and required
  (0.108.1).** The most recent level-up line (`<Name> (Class) is now level N`)
  names the active character and level; the link and update dialogs show both
  read-only ("auto from Client.txt") and refresh them when the profile changes,
  with a **Refresh from Client.txt** control. If no character/level has been
  read yet (the game is not running/logged in, or no level-up line was seen
  yet), linking/saving is blocked with an instruction to open the game, log in
  (and level once) and refresh. Character-level values sent by the renderer are
  ignored — the main process overrides them with the auto-read profile.
- **Display name is optional (0.108.1).** A blank display name links with the
  character name as the public name; a custom display name can be set in the
  update dialog, and clearing it resets back to the character. The backend
  `POST /auth/link` (v0.1.2) also falls back to `poeCharacter` when
  `displayName` is omitted, so older clients keep working.
- PoE 1 account name is still read from the local trade session when available
  and attached as `poeAccount` (optional, no cookies/passwords ever sent).
- While linked, a character change read from Client.txt updates the stored
  character on the server (`PATCH /me {poeCharacter}`); a custom display name is
  kept, while a display name that still matched the old character follows the
  new one. Level stays local-only (never sent to the API).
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
- **AFK:** auto from the game's own `Client.txt` lines (`AFK mode is now ON` /
  `OFF`), plus a manual **Available / AFK / Offline** toggle and a fallback
  idle/unfocused rule. Nyxih-detected; the log bridge is passive.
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
availability, expiry, `details_json` validated per subtype.

The tree below is fixed; each category/subtype has a validated field schema.
Players create listings inside the tree; users cannot create categories.

### Category tree (locked)

1. **Carries**
   - Boss carry
   - Trial carry
   - Leveling carry
   - Map carry
   - Challenges
   - Other
2. **Crafting services**
3. **Bulk exchange**

The tree is fixed UI/API structure (`category` + `subtype`); players create
listings inside it. Categories are not user-created.

### Structured fields

Common: `game`, `league`, `region` (`EU`/`NA`/`ASIA`/`OCE`/`OTHER`), price
amount + in-game currency, title (≤ 80), description (≤ 500), contact
(Discord/IGN), expiry, `details_json` validated per subtype. No links/HTML.

- **Carries** — `target` (required, ≤ 80: boss/encounter, trial, level range,
  map/waystone, challenge, or "Other" label), `lootRule`
  (`your_loot` / `carry_keeps` / `split`; required for boss/trial, otherwise
  `not_applicable`), `spots` (0–6 open spots, optional; 0 = full after party
  joins), `partyMembers`/capacity tracked client-side for auto-sync.
  - Boss carry: target boss/encounter; loot rule; spots.
  - Trial carry: target trial (PoE 1 lab / PoE 2 Sekhemas or Chaos); loot rule;
    spots.
  - **Leveling carry: group play only** — buyer joins the party and plays or
    travels with the seller (campaign/XP runs). Never log into the buyer's
    account, never "level while offline", no piloting. `target` = level
    range/content; `lootRule = not_applicable`; optional spots.
  - Map carry: target map/waystone/tier; `lootRule` optional
    (`not_applicable` default); open spots.
  - Challenges: target challenge set/name; `lootRule = not_applicable`;
    optional challenge count; spots.
  - Other: target/label + description; `lootRule = not_applicable`; reportable
    and reviewed more closely; still no links/banned services.
- **Crafting services** — `craft` (required, ≤ 80: bench/specific craft),
  `collateral` (`none` / `seller` / `buyer` / `negotiable`),
  `materials` (`buyer` / `seller` / `split`), optional `item` (≤ 80).
  - **No account access, ever.** Trades/items/collateral happen in game.
    Accounts asking for login/remote access are banned.
  - Collateral/materials terms are seller-declared and not enforced by Nyxih;
    high-risk category, reportable. No "success guarantee" promises by Nyxih.
- **Bulk exchange** — `bulkType` (currency / fragments / maps / items / sets /
  other), `quantity` (required positive number), `unit` (e.g. sets, items,
  tabs), optional `minQuantity`, optional `preview` (≤ 1,000 chars plain text)
  and `regex` (≤ 200 chars). No images or full item dumps in v1.

### Disallowed (report/ban)

- Account sharing, account piloting, buying/selling accounts, RMT.
- Automation/botting services ("aurabot", automated resetters, scripts,
  exploits), or any listing that automates gameplay.
- Crafting/leveling services that require the buyer's account credentials or
  remote access.
- Links/Discord invites/HTML, images, full-tab dumps, and "Other" listings
  used to advertise banned services.

## 5. Trust and scam reduction

- **No account age or challenge verification** is available right now. Show
  only what we actually have: linked account/character, game, league, level,
  region, current presence, listing history, request history, and
  **request-bound votes + short reviews**.
- **Votes and reviews are tied to completed requests, not open to everyone.**
  A buyer can vote/review only after a real Nyxih request to that seller was
  **completed**. GGG gives us no delivery signal, so completion is explicit:
  - the seller can mark **Done** once accepted/invited;
  - the buyer confirms **I got the service** (after accepted/invited, before
    auto-close); only buyer confirmation sets `completed`, so the reviewer is
    the person who says they received the service;
  - requests that are never confirmed auto-close after ~24 h with no review.
  Rules:
  - one review per completed request: 👍 or 👎 plus **optional short text**
    (e.g. ≤ 200 chars), buyer → seller only in v1;
  - no self-votes; buyer and seller must be different linked accounts;
  - no open voting, no star ratings, no seller-written reviews;
  - the buyer can edit or delete their own review within 24 h; mods can hide a
    review/account; reviews are kept against the request for audit;
  - show raw counts and positive percentage, e.g. `👍 12 · 👎 1`, plus the
    number of completed Nyxih requests;
  - review text is plain text (no links/HTML), length-capped and reported
    through the same report queue.
  This stops drive-by votes and random review bombing, but reviews are still
  **self-reported** and alt accounts are possible; they are a signal, not proof.
  If we later want open "endorsements" or seller→buyer ratings, add them as
  separate, clearly labelled signals.
- **Review prompt:** after the buyer confirms the request completed, wait
  ~5–10 min (or next time they open Services) and show a small local prompt:
  "How was your service with @Seller?" 👍 / 👎 + optional short review / Skip.
  Remember Skip; never nag. The same prompt appears if the seller marked Done
  first, once the buyer confirms.
- **Reports** on listings and sellers; report reasons; mod queue; hide/remove,
  warn, suspend, ban. Repeated fake reports are rate-limited.
- **Disclaimer** in the Services tab and on posts: Nyxih is a listing board,
  not a party to the trade, no escrow/insurance/payments, trade at your own
  risk; not affiliated with or endorsed by Grinding Gear Games.
- **Moderation scope for launch:** structural limits (completed-request-only
  reviews, length caps, no links, rate limits, reports) plus reactive mod tools
  (hide/remove/ban). A full dispute/arbitration process is deliberately
  deferred; add moderators when real usage shows what is needed.

## 6. Requests, whisper detection and one-click actions

The request loop is the core differentiator: the buyer clicks **Request**,
Nyxih sends one preformatted whisper, the seller's Nyxih recognises it and
shows an incoming request with **Accept / Invite** buttons. Nothing happens
automatically in the game.

### Flow

1. **Buyer clicks Request** on an available listing. Nyxih calls
   `POST /listings/:id/request`. The server checks buyer/seller are in game and
   linked, not self, rate limits, one pending request per buyer/listing; it
   creates an unguessable code (e.g. `NX-7K3F2A`) and returns the whisper text
   plus the seller's current character. **Copy whisper** is always available as
   a fallback.
2. **Buyer's Nyxih sends one whisper** as a single game action on that click:
   `/w SellerCharacter requests: <short listing summary>` (no product name and
   no code in the first whisper — per user request; e.g.
   `/w VaalQueen requests: Boss carry — The Arbiter & Xesht (T15+) — 2 Divine`).
   The UI button is **Send request**. No retries or timers; if direct send
   fails, fall back to clipboard and let the user paste. Requests are only
   offered for sellers with a fresh in-game heartbeat, a current character and
   open spots.
3. **Seller's Nyxih tails Client.txt.** Observed locally in PoE 1: incoming
   `@From <character>: <message>`, outgoing `@To <character>: <message>`;
   global/local use `$`/`#` and are ignored. With the code removed from the
   initial whisper, the seller side matches `@From <buyer character>: requests:
   <summary>` against its own pending/accepted requests and listings (buyer
   character + summary). The request code stays in UI/status and seller
   replies (`Nyxih #<code> accepted`). Detection is passive: it shows UI and
   sends nothing.
4. **Incoming request popup** (seller side): a **standalone bottom-centre
   window** owned by the main process, independent of the Services window (it
   opens even when the big window is closed). It shows only the **New request**
   title, Nyxih divider, one line
   `@From Buyer: Requested to join "<listing>" for "<price>"`, then two buttons:
   - **Invite** — accepts and queues exactly one `/invite BuyerCharacter`
     command. The buyer accepts the in-game party invite manually. When the
     invited buyer joins or leaves the seller's area, Client.txt area
     join/leave lines adjust the listing's open spots automatically.
   - **Decline** — marks declined and queues one whisper:
     `/w Buyer Your request for "<listing>" was declined.` (one game action on
     that click; copy fallback if direct send fails).
   - The **request desk** keeps the detailed controls: Accept (reply whisper),
     Invite, Decline, Copy reply, Copy `/invite`, Mark done, open-spot sync
     status and the request code.
   No auto-invite, no auto-accept, no timed game action; each game action is
   one user click. Closing the popup sends nothing.
5. **Buyer's Nyxih** recognises the seller's reply whisper (matching code)
   and/or polls the active request; it shows **Accepted — party invite coming**
   or **Invited**. The buyer accepts the in-game invite manually; no auto-join.
6. Request states: `pending → seen → accepted → invited →
   completed` (or `declined`, `cancelled`, `expired`). Pending expires in ~5
   min. Once accepted/invited, the seller can mark **Done** (prompts the
   buyer); the **buyer confirms the service was received**, which is the only
   way the request becomes `completed` and unlocks the review. Unconfirmed
   requests auto-close after ~24 h. The seller's Done click is a server state
   change, not a game action.

### Wire format and safety

- The initial whisper is readable without Nyxih, e.g.
  `/w VaalQueen requests: Boss carry — The Arbiter & Xesht (T15+) — 2 Divine`.
  Seller replies include the request code and `accepted` / `declined` (e.g.
  `/w Astra Nyxih #NX-7K3F2A accepted — invite coming`). Because the first
  whisper has no code, request matching uses sender character + listing
  summary; the 5 s `GET /requests/incoming` poll is the safety net when a
  Client.txt line is missed.
- Codes are server-issued, single-use, unguessable and expiring. Validate the
  whisper sender character against the request's buyer character, and the
  seller's token/character; ignore arbitrary whispers, global/local/guild chat
  and outgoing `@To` lines.
- One active request per buyer/listing; create cooldown; request/send limits;
  no requests to offline or AFK sellers; no automatic retry on send failure.
- The log watcher triggers a **Nyxih popup** (UI only); it never sends game
  input. Game input happens only when the user clicks Accept/Invite (one
  action per click).
- Fallback if a Client.txt format differs or a whisper is missed: while online
  and Services is enabled, the seller's Nyxih can poll
  `GET /requests/incoming` (e.g. 5 s) and show pending requests. This only
  updates UI and never sends game input. The whisper remains the primary
  instant signal.
- If the seller changes character or leaves the game, pending requests expire;
  the buyer can retry with one click later. No background spam.
- No chat history: requests store structured fields, status, code, character
  names and the generated listing summary. Arbitrary buyer text is not stored
  in v1; an optional capped note can be added later.

## 7. Data model (D1 / SQLite)

All times are Unix seconds. Text is plain text, stripped and length-capped
server-side. No images, chat, payments, PoE tokens, or IP history stored.
The implemented schema is
[`services/migrations/0001_init.sql`](../services/migrations/0001_init.sql).

```sql
users (
  id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  poe_account TEXT,                 -- PoE 1 account name linked locally, nullable
  poe_character TEXT,               -- PoE 2 character / IGN, nullable
  display_name TEXT NOT NULL,       -- character name or chosen display name
  contact_discord TEXT, contact_ign TEXT, region TEXT,
  show_level INTEGER NOT NULL DEFAULT 1,
  banned_at INTEGER, banned_reason TEXT
);

listings (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL, league TEXT NOT NULL, category TEXT NOT NULL, subtype TEXT NOT NULL,
  title TEXT NOT NULL, description TEXT NOT NULL,
  price_amount REAL, price_currency TEXT, region TEXT,
  status TEXT NOT NULL DEFAULT 'open',   -- open | paused | removed | expired
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  bumped_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, removed_at INTEGER
);
CREATE INDEX listings_feed ON listings(status, game, league, category, subtype, expires_at, bumped_at);
CREATE INDEX listings_user ON listings(user_id, status);

presence (                             -- one row per user, overwritten; no history
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  game TEXT, league TEXT, character_name TEXT, class TEXT, level INTEGER,
  in_game INTEGER NOT NULL DEFAULT 0, afk INTEGER NOT NULL DEFAULT 0,
  afk_since INTEGER, accepting INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
);

requests (                             -- one service request per buyer/listing
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE,
  buyer_user_id TEXT NOT NULL, seller_user_id TEXT NOT NULL,
  listing_id TEXT NOT NULL,
  buyer_character TEXT NOT NULL, seller_character TEXT NOT NULL,
  game TEXT NOT NULL, league TEXT NOT NULL, summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending|seen|accepted|invited|declined|cancelled|completed|expired
  created_at INTEGER NOT NULL, whispered_at INTEGER, seen_at INTEGER,
  accepted_at INTEGER, invited_at INTEGER, seller_done_at INTEGER, completed_at INTEGER,
  closed_at INTEGER, expires_at INTEGER NOT NULL
);
CREATE INDEX requests_buyer ON requests(buyer_user_id, created_at);
CREATE INDEX requests_seller ON requests(seller_user_id, status, created_at);

reviews (                              -- buyer→seller, one per completed request
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE REFERENCES requests(id) ON DELETE CASCADE,
  buyer_user_id TEXT NOT NULL, seller_user_id TEXT NOT NULL, listing_id TEXT,
  value INTEGER NOT NULL CHECK (value IN (-1, 1)),
  body TEXT NOT NULL DEFAULT '',       -- optional short review, <= 200 chars
  created_at INTEGER NOT NULL,
  updated_at INTEGER,
  removed_at INTEGER, removed_by TEXT, remove_reason TEXT
);
CREATE INDEX reviews_seller ON reviews(seller_user_id, removed_at, created_at);

reports (
  id TEXT PRIMARY KEY, target_type TEXT NOT NULL, target_id TEXT NOT NULL,
  reporter_user_id TEXT NOT NULL, reason TEXT NOT NULL, note TEXT,
  created_at INTEGER NOT NULL, resolved_at INTEGER, resolved_by TEXT, action TEXT
);

mod_actions (
  id TEXT PRIMARY KEY, mod_id TEXT NOT NULL,
  target_type TEXT NOT NULL, target_id TEXT NOT NULL, action TEXT NOT NULL,
  note TEXT, created_at INTEGER NOT NULL
);

rate_limits (
  key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, count INTEGER NOT NULL
);
```

Notes:

- Presence row is retained for last-seen; `expires_at` is used for freshness,
  not deletion. No index on `updated_at`/`expires_at` so heartbeat updates are
  one row write. Cleanup removes old offline presence only after a long grace
  period (e.g. 7 days).
- Listings: default expiry 48 h; seller can refresh/bump (rate-limited);
  archived/removed rows purged after 7–30 days. Reports kept ~90 days; mod
  actions ~180 days. Closed requests kept ~90–180 days for review/audit
  integrity; pending/expired requests purged after ~7 days. Account deletion
  removes listings, presence, requests and reviews (or anonymizes them);
  reports are anonymized.
- Review counts and positive percentage are computed with indexed queries; no
  denormalized counters to keep in sync.
- D1 Time Travel + a periodic export for backups (no R2/image billing needed
  for v1).
- Presence is the only source of `online` / `afk` / `available`; user rows do
  not store a duplicate accepting flag or last-seen timestamp.

## 8. API surface (deployed v0.1.1, root paths)

All JSON, bearer service token except public board read. Renderer never calls
this directly; the main process does, so no secrets/CSP surface is added to the
window.

- `POST /auth/link` — create/attach a Services identity from the local trade
  login; body: linked PoE 1 account (optional), IGN/character, contact, region;
  returns service token once.
- `GET /me`, `PATCH /me` (display/character, contact, region, showLevel),
  `DELETE /me` (delete Services data); `GET /me/listings`.
- `POST /presence` — heartbeat/event: `{game, league, character, class, level,
  inGame, afk, afkSince, accepting}`; server sets timestamps/TTL. An
  `inGame:false` heartbeat is the final offline event. The heartbeat does not
  write to the rate-limit table.
- `GET /board?game=&league=&category=&subtype=&available=1&region=&q=&limit=&offset=` —
  returns open listings + computed presence + review summary/request counts;
  default `available=1`; 10 s public cache. A listing is available only when
  the seller is fresh, in game, not AFK, accepting, and on the same game/league
  as the listing.
- `POST /listings` (max 5 active per account), `PATCH /listings/:id`,
  `DELETE /listings/:id`, `POST /listings/:id/bump`.
- `POST /listings/:id/request` — create a request + code + whisper text;
  validates buyer and seller are in game in the listing's league, seller is
  available, one active request per buyer/listing, 10 s request cooldown and
  hourly quota. The buyer client sends the single whisper (or copies it).
- `GET /requests/code/:code` — seller client validates an incoming whisper
  code and gets request details; a seller read marks `seen`.
- `GET /requests/mine` — buyer/seller request list for polling and history;
  `GET /requests/incoming` — seller's active requests, the fallback if log
  detection misses a whisper.
- `POST /requests/:id/seen|accept|decline|invite|done|complete|cancel` — state
  transitions; validates the acting side. `done` is seller-only and `complete`
  is buyer-only (confirms service received). The **client** performs at most one
  game action on the matching click (`Accept` reply whisper, `Invite`
  `/invite`); the server never triggers game input.
- `POST /requests/:id/review` — buyer review `{value: 1 | -1, body?: string}`;
  only when `status = completed`, once per request; body ≤ 200 chars; no
  self-votes; returns updated review summary. `PATCH /reviews/:id` /
  `DELETE /reviews/:id` for the buyer's own review within 24 h.
- `GET /sellers/:id/reviews` — recent public reviews for a seller/listing
  (excludes removed reviews).
- `POST /reports` — `{targetType: listing|user|review|request, targetId, reason,
  note?}`.
- Admin routes (`Authorization: Bearer <ADMIN_TOKEN>`): `GET /admin/reports`,
  `POST /admin/reports/:id/resolve`, `POST /admin/users/:id/ban`,
  `POST /admin/listings/:id/remove`, `POST /admin/reviews/:id/remove`.
  Report alerts to a Discord webhook are planned for deployment.

Validation/limits:

- Allowlists for game, league, category/subtype, currency, region, report reasons.
- Title ≤ 80, description ≤ 500, preview/details caps; reject HTML, URLs and
  unknown fields; strip/escape on render. Review body ≤ 200 chars, plain text;
  no links/HTML; reject or strip on write.
- At most 5 active listings per user; hourly per-token quotas on link (hashed
  IP), listing create/edit, request create, review and report; one active
  request per buyer/listing; 10 s request cooldown; one bump per hour; one
  review per completed request; review edit/delete window 24 h.
- Board polling only while Services tab is open (20–30 s, plus manual refresh).
  Active requests / incoming-request fallback poll every ~5 s only while in
  game and Services is enabled. Heartbeat only while accepting/online. No
  WebSockets in v1.
- Graceful failure: if the Worker returns an error, the Services tab shows
  offline/retry; the rest of Nyxih works unchanged.

## 9. Free hosting on the existing Cloudflare account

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

## 10. Moderation and bans

- Report reasons: scam/not delivered, banned service (account sharing, RMT,
  botting), abusive review, spam, fake listing, other. Reviews are reportable
  and hideable; sellers cannot delete buyer reviews.
- Admin can hide/pause a listing, remove it, suspend or ban the account, and
  record a mod action. Banned tokens are rejected on every write and listed
  post; listings are hidden. Ban reasons recorded; no full chat logs exist.
- Discord webhook alerts mods on reports; admin UI can be a tiny
  secret-protected page or Worker route. No full-time moderation is automated;
  reports and disputes still need a human eventually.

## 11. Phases and open decisions

### Phase 0 — backend scaffolded; preview UI built (closed)

- **Done locally:** D1 migration, domain validation, Worker-compatible API,
  local Node SQLite server, admin routes and tests in
  [`services/`](../services/README.md). Category tree: Carries
  (Boss/Trial/Leveling/Map/Challenges/Other), Crafting services, Bulk exchange.
- **Preview UI rounds (history; sample data removed in 0.108.0):**
  - **0.103.3:** Companion Services menu + tray entry, full Services window
    (Board, Post a service, Requests, My listings, incoming request popup,
    review prompt, report/reviews/help modals) using sample data.
  - **0.103.4:** readable type scale; whisper wording
    `/w Character requests: …` with **Send request**; required title; boss/trial
    dropdowns from proper name lists; open-spot editing + auto join/leave sync
    (backend now accepts spots 0–6); bulk item + price icons from the cached
    trade catalog; passive Client.txt bridge for AFK/return and area
    joins/leaves; price-input caret fix. Details:
    [`SERVICES-CLIENT-LOG.md`](SERVICES-CLIENT-LOG.md).
  - **0.106.0:** seller popup reduced to the minimal
    **New request** window, now a **standalone bottom-centre popup** that works
    with the Services window closed — title, Nyxih divider, one-line ask with
    buyer, service title and price, and **Invite / Decline**. Invite accepts +
    invites in one click; Decline queues `/w Buyer Your request for "…" was
    declined.` and closes the popup. The request desk keeps Accept, Copy, Mark
    done and party sync. Details: [`SERVICES-UI.md`](SERVICES-UI.md).
  - **0.107.x:** main-process bridge scaffolding (token store, API client,
    incoming matching, deterministic smoke transport) landed behind the
    preview UI.
- **Closed 2026-12-16:** Cloudflare Worker + D1 deployed (v0.1.1) and verified
  by the two-identity online check (19/19); main-process live bridge wired to
  the window, menu and popup; one-action game sends recorded in SMOKE; preview
  UI/sample data removed. See [`SERVICES-DEPLOYMENT.md`](SERVICES-DEPLOYMENT.md)
  and [`SERVICES-ONLINE.md`](SERVICES-ONLINE.md).

### Phase 1 — v1 launch (delivered in 0.108.0)

- **Delivered:** token link via `POST /auth/link` (optional PoE 1 account name
  from the local trade login; no cookies sent), DPAPI-encrypted token, listings
  CRUD + bump/pause/resume/spots, presence heartbeat including auto-AFK and
  open-spot sync, Available-now board, code-free initial whisper + `@From`
  matching + incoming polling, one-action Accept/Invite/Decline + popup Invite,
  buyer-confirmed completion, request-bound votes + optional short reviews,
  reports/moderation, expiry/cooldown/limits, `services.nyxih.com` on the free
  plan, copy fallback, live Services window/menu/popup and the offline startup
  smoke.
- **Follow-ups after launch:** Discord webhook or admin alerting for reports;
  scheduled cleanup beyond read-time expiry; richer moderation/dispute tooling;
  real-time presence via WebSocket/Durable Object only if load warrants;
  optional seller replies/endorsements later.

### Phase 2 — later

- Verified GGG OAuth if registration reopens; heavier moderation/dispute
  tooling once usage shows what's needed; seller replies to reviews; open
  endorsements; images (R2 + moderation) only if worth the risk; WebSocket
  presence via Durable Object if load warrants.

### Open decisions — resolved for v1

All nine decisions below were settled for v1 along the recommended options:
linked-via-trade-login identity, one action per click, buyer-confirmed
completion, request-bound reviews, code-free initial whisper with whisper
matching + polling, Services rail page + minimal standalone popup, and a
Cloudflare Worker + D1 on the free plan.

1. **Identity:** “linked via trade login” for now (OAuth is closed); since
   0.108.1 the character name + level are auto-read from Client.txt and
   display name is optional (defaults to character), with the PoE 1 account
   name still optional from the local trade session.
2. **Category guardrails:** use the tree above; leveling carry = group play
   only; crafting services = in-game trades/collateral only, never account
   access; report/ban account sharing, piloting, RMT and bots. Confirm these
   safety definitions.
3. **Board entry:** browse read-only without posting; posting/heartbeat requires
   the linked identity. Browsing requires no login.
4. **Accept button:** mark accepted + send one prewritten reply whisper on the
   same click, with **Invite** as a separate click? (Recommended; one game
   action per click. State-only Accept is the alternative.)
5. **Completion:** buyer confirms "I got the service" (after accepted/invited);
   seller "Done" only prompts the buyer; unconfirmed requests auto-close after
   ~24 h. (Recommended; GGG gives us no delivery signal.)
6. **Reviews:** request-bound buyer→seller 👍/👎 + optional ≤200-char text in
   v1, one per completed request, buyer edit/delete within 24 h, no open voting
   or stars. (Recommended; open votes are too easy to game.)
7. **Request code flow:** preview sends `/w Character requests: …` with no
   product name or code (user request); code stays in replies/UI. Backend
   matching by buyer character + summary, with copy fallback and
   incoming-request polling as a safety net, is the remaining piece.
8. **UI location:** new top-level **Services** rail page + a minimal incoming
   **New request** popup with Invite / Decline. (Recommended.)
9. **Do we make one Cloudflare Worker + D1 now under the existing account**, or
   keep working fully local until the spec/UI is approved? (Recommended: local
   `wrangler dev` first, deploy when the UI is ready.)

## 12. Community & support links (SLIM, 0.108.3)

Discord (`https://discord.gg/CnsBF6vJnN`) and Ko-fi (`https://ko-fi.com/nyxih`)
are the only outbound community/support links; the repository remains
`https://github.com/Kyro-Sohlen/nyxih`.

- **Companion topbar (34px actions):** 22px inline Discord mark button
  (`#btn-discord`, “Join the Nyxih Discord”) → official Ko-fi white-tile symbol
  button (`#btn-kofi`, `kofi-symbol.png`, “Tip Nyxih on Ko-fi”) → 1px
  `.topbar-divider` with 6px + 1px + 5px = 12px total gap → 34px Hide button
  with a red hover. Icon-only (no visible text, no heart/Tip text button); the
  topbar reserves 140px on the right so the title clears the actions at
  360–420px.
- **Settings → About:** a “Community & support” row with the official dark
  “Support me on Ko-fi” banner first (`#about-kofi`, `kofi-banner-dark.png`,
  ~252×51, linking to Ko-fi), then **Join the Discord** and **Repository** text
  links, plus “Nyxih is free and GPL-3.0. Tips are optional and unlock nothing.”
  There is no separate Tip text link and no stacked badge in-app.
- **Services (slim):** no Ko-fi and no sidebar community block; the Services
  window and its sidebar have zero external links (the sidebar ends at Stay
  safe). The Services menu footer carries one quiet muted line — “Need help or
  feedback? Join the Nyxih Discord” — and nothing else.
- **Tray menu (unchanged):** “Join the Nyxih Discord” and “Tip Nyxih on Ko-fi”
  between Services and Exit.
- All links are explicit clicks only; nothing opens automatically. They go
  through the existing main-process `nyxih:open-external` handler, which accepts
  only `https://` URLs (`http:`, `javascript:` and `file:` are blocked). No
  community links appear in popups, request/identity/report/review modals,
  forms or minimal overlays, and the Services window has no external links.
- Tips are optional and unlock nothing; Services stays a listing board only —
  no payments, escrow, chat or account access, and no account-access/automation
  services. Window/menu/focus behaviour is unchanged from 0.108.1.
- Implementation: `.topbar-actions` (`#btn-discord`, `#btn-kofi`,
  `.topbar-divider`, `#btn-close-companion` in `src/renderer/index.html` +
  `src/renderer/styles/base.css` + delegated handler in
  `src/renderer/js/app.js`), `#about-community` / `#about-kofi`
  (`views/settings.js` + `views.css`), `#services-menu-help` /
  `#services-menu-discord` (`views/services.js` + `views.css`) and
  `src/main/tray.js`. Official assets: `src/renderer/assets/kofi-symbol.png`
  (321×258, topbar) and `kofi-banner-dark.png` (980×198, About);
  `Documentation/media/kofi-badge-dark.png` (README badge) and
  `Documentation/media/kofi-banner-dark.png` are kept for docs/release.
