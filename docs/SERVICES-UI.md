# Services preview UI

**Date:** 2026-12-15  
**Status:** preview/menu improved in 0.103.4; backend is built locally but not
deployed and not yet connected to this window.

The Services menu and window let us review the full listing-board design inside
Nyxih before wiring Cloudflare. Sellers, listings, requests and reviews are
sample data held in memory; the window makes no HTTP requests and sends no game
input. It does read the local trade icon catalog (via IPC) and passively listens
to your own Client.txt for AFK and area join/leave lines (see
[SERVICES-CLIENT-LOG.md](SERVICES-CLIENT-LOG.md)).

## Where to open it

1. **Companion rail → Services** (the people icon) opens a Services menu with:
   - **Open Services** — the full board;
   - **Post a service** — the create-listing form;
   - **Requests** — incoming / outgoing request desk and reviews;
   - **Preview incoming request** — opens the standalone seller request popup
     directly (the big Services window stays closed);
   - category shortcuts (Boss/Trial/Leveling/Map/Challenges/Crafting/Bulk).
2. **Tray → Services** opens the board directly.
3. Inside the window, the top tabs switch between **Board**, **Post a service**,
   **Requests** and **My listings**. The left menu keeps the category tree and
   your preview presence available everywhere.

## Screens

| Screen | What it shows |
| --- | --- |
| Board | Available-now sellers (default) or all open listings; presence dots; category menu; search; game/league filter; cards with category-colour accent, seller character/class/level, rating, price, structured details, Request / Report / Your-listing actions. Own listing appears first with a “Your listing” flag and an incoming-request shortcut. |
| Post a service | Category cards (Carries, Crafting services, Bulk exchange), subtype pills for carries, **required boss / trial dropdowns** (with Other fallback), **required title**, open spots, live card preview, icon-picked bulk item, currency icon, contact fields, safety rules and publish/reset. Publishing adds a sample listing to My listings and the board. |
| Requests | Seller-side incoming request card (Accept / Invite / Decline / Copy reply / Copy `/invite` / Mark done) with **Preview join / Preview leave** party sync, and buyer-side outgoing request card with status track, “I got the service”, Cancel, and the review prompt with Good / Bad, optional short text, Post review and Skip. The desk is the detailed control surface; the popup stays minimal. |
| My listings | Own open/paused sample listings with **Edit spots**, Bump and Pause/Resume, open/in-party counts, posting shortcut, linked-identity panel, rating totals, reviews modal and help. |
| Incoming request popup | A **standalone bottom-centre window** (its own BrowserWindow, 468×188) — not a modal in Services, and it opens even while the big Services window is closed. It shows only: **New request**, the Nyxih divider, one line `@From Astra: Requested to join "T16 Waystone carry — 5 runs" for "30 Chaos"`, then **Invite** and **Decline**. Invite accepts + queues `/invite Astra`; Decline closes the popup and queues `/w Astra Your request for "…" was declined.`. No cards, message, code, reply/invite copy blocks or explanatory copy. |
| Request modal | Buyer-side modal showing the exact product-name-free wording `/w Character requests: …`, Copy whisper and **Send request** (preview sends nothing). |
| Reviews / Report / How it works | Seller review history (completed-request-only rule), report reasons/note, and the safety/flow explanation. |

Sample screenshots live in `Documentation/media/`:

- [Services board](../Documentation/media/services-board.png)
- [Bulk listing with item + price icons](../Documentation/media/services-board-bulk.png)
- [Incoming request popup](../Documentation/media/services-incoming.png)
- [Request desk + review prompt](../Documentation/media/services-requests.png)
- [Post a service + live preview](../Documentation/media/services-post.png)
- [Bulk item picker and live preview](../Documentation/media/services-post-bulk.png)
- [Send request modal](../Documentation/media/services-request.png)
- [My listings + edit spots](../Documentation/media/services-my-listings.png)
- [Companion Services menu](../Documentation/media/services-menu.png)

## What is real vs preview

**Real (usable now):**

- Companion rail menu, tray entry, window management and remembered window size.
- Fixed category tree: Carries (Boss, Trial, Leveling, Map, Challenges, Other),
  Crafting services, Bulk exchange.
- Presence states (Available / AFK / Offline), Available-now filtering, game
  switching, search, category counts and presence legend.
- **AFK / return auto-presence** from the local Client.txt for your own seller
  state, with preview AFK / return controls; **open-spot auto-sync** when an
  accepted buyer joins/leaves your area (area/party lines), plus manual Edit
  spots at any time.
- Structured listing cards, boss/trial dropdowns, required title, bulk item
  icon picker, price currency icons, live validation and preview card.
- Readable type scale: Services text is at least 10.5 px and body copy is
  12.5–13 px (the 0.103.3 pass was too small).
- Minimal **New request** popup as a standalone bottom-centre window (title,
  Nyxih divider, one-line ask, Invite / Decline), usable with Services closed.
  Invite accepts + queues one `/invite`; Decline queues one “your request was
  declined” whisper. The request desk keeps Accept, Copy, Mark done and
  completion as separate state/action controls.
- Buyer confirmation → review prompt → Good/Bad + optional text → Skip
  remembered; review tied to the completed request.
- Report flow, seller reviews, safety/help copy, preview-mode notice.

**Preview only (not wired yet):**

- Sellers, listings, requests, reviews and presence are sample in-memory data;
  they reset when the window restarts.
- No HTTP calls, no Cloudflare Worker/D1, no trade-login bridge, no service
  token, no network heartbeat, no remote-seller Client.txt, no game input.
  Buttons show “demo” in their toasts and send nothing.
- Party/area spot changes and AFK state apply to your own preview listing only;
  other sellers are sample data until the backend is connected.
- No account binding, persistence, moderation queue, or real report delivery.

## Backend hooks already built

The local Phase 0 backend under [`services/`](../services/README.md) already
implements auth/link, presence heartbeat, board, listings CRUD, request
lifecycle, completion/reviews, reports and admin actions. The next step is a
main-process bridge (not renderer calls) for:

1. link service identity from the existing trade login; store token hash only;
2. fetch board/listings and send presence heartbeats;
3. create/cancel requests and accept/invite/done/complete state transitions;
4. Client.txt request detection + incoming-request polling (the AFK/area bridge
   already exists locally; request matching still needs buyer-character +
   summary matching because the whisper no longer carries a product name/code);
5. send presence (including auto AFK) and open spots in the heartbeat so remote
   sellers' boards update; allow spots 0 in the backend (done locally);
6. one-action game input on explicit clicks; Copy fallback;
7. Cloudflare Worker + D1 deploy and optional `services.nyxih.com`.

The renderer is already structured around those operations; swapping sample
data for IPC-backed calls will not change the layout.

## Safety and trust rules encoded in the preview

- Listing board only: no payments, escrow, account access or automation.
- Leveling carry copy: group play only; buyer joins party and plays/travels;
  never login/piloting/offline leveling.
- Crafting copy: in-game trades/collateral only; never account access;
  collateral/materials are seller-declared.
- No links/HTML/images/full item dumps; plain text and length caps.
- Incoming request popup: **Invite** and **Decline** are the two actions. Invite
  accepts + queues one `/invite`; Decline queues one decline whisper. Each is
  one user click; no auto-accept, auto-invite, retry or timed game action. The
  request desk keeps the detailed Accept / Copy / Mark done controls.
- The popup is main-process owned (demo state in the main process), so it opens
  from the Companion menu's **Preview incoming request** without opening the
  Services window. Popup actions sync back to the request desk when Services is
  open, or are waiting there when it is opened later.
- Reviews: one per completed request, buyer-confirmed completion only, optional
  ≤200-char text, no open votes or stars, Skip remembered.
- Banned services (account sharing, piloting, RMT, botting, scripts) are called
  out in the report reasons and help copy.

## Verification

- `test/services-ui.test.mjs` (4 tests) checks the Companion menu, window flows,
  no-network/no-game-input rule, readable type floor, request wording, icon
  pickers, preview-only typing path, and main/IPC/preload/tray/settings/overlay
  wiring.
- `test/services-log.test.mjs` (7) and `test/services-catalog.test.mjs` (4)
  cover Client.txt parsing/watcher behavior, boss/trial data and currency icon
  lookup data.
- Smoke opens the Services window, verifies the board and bulk icons, toggles
  preview AFK/return, accepts and invites the sample request, joins/leaves the
  party to move open spots, confirms completion and submits a review, checks
  required title, boss/trial options and the price-typing regression, publishes
  a listing, edits its open spots, searches/picks a bulk item with icons,
  opens report/request modals with the new whisper wording, and opens Services
  from the Companion menu.
- No live GGG or Cloudflare requests are involved.
