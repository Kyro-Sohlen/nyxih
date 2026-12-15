# Services preview UI

**Date:** 2026-12-15  
**Status:** preview/menu implemented in 0.103.3; backend is built locally but
not deployed and not yet connected to this window.

The Services menu and window let us review the full listing-board design inside
Nyxih before wiring Cloudflare. Everything in the window is sample data and runs
in memory: no network requests, no game input, no account data.

## Where to open it

1. **Companion rail → Services** (the people icon) opens a Services menu with:
   - **Open Services** — the full board;
   - **Post a service** — the create-listing form;
   - **Requests** — incoming / outgoing request desk and reviews;
   - **Preview incoming request** — opens the board and the seller request popup;
   - category shortcuts (Boss/Trial/Leveling/Map/Challenges/Crafting/Bulk).
2. **Tray → Services** opens the board directly.
3. Inside the window, the top tabs switch between **Board**, **Post a service**,
   **Requests** and **My listings**. The left menu keeps the category tree and
   your preview presence available everywhere.

## Screens

| Screen | What it shows |
| --- | --- |
| Board | Available-now sellers (default) or all open listings; presence dots; category menu; search; game/league filter; cards with category-colour accent, seller character/class/level, rating, price, structured details, Request / Report / Your-listing actions. Own listing appears first with a “Your listing” flag and an incoming-request shortcut. |
| Post a service | Category cards (Carries, Crafting services, Bulk exchange), subtype pills for carries, live card preview, conditional structured fields, game/league/region, price/currency, contact fields, safety rules and publish/reset. Publishing adds a sample listing to My listings and the board. |
| Requests | Seller-side incoming request card (Accept / Invite / Decline / Copy reply / Copy `/invite` / Mark done) and buyer-side outgoing request card with status track, “I got the service”, Cancel, and the review prompt with Good / Bad, optional short text, Post review and Skip. |
| My listings | Own open/paused sample listings with Bump and Pause/Resume, posting shortcut, linked-identity panel, rating totals, reviews modal and help. |
| Incoming request popup | The seller popup: buyer, class/level, listing, price, message, request code, status, generated reply whisper and `/invite` command, Accept, Invite, Decline, Copy reply, Copy `/invite`, Mark done and Dismiss. Accept and Invite are separate buttons; Invite stays disabled until accepted. |
| Request modal | Buyer-side modal showing the exact one-whisper payload with request code, Copy whisper and Queue whisper (demo). |
| Reviews / Report / How it works | Seller review history (completed-request-only rule), report reasons/note, and the safety/flow explanation. |

Sample screenshots live in `Documentation/media/`:

- [Services board](../Documentation/media/services-board.png)
- [Incoming request popup](../Documentation/media/services-incoming.png)
- [Request desk + review prompt](../Documentation/media/services-requests.png)
- [Post a service + live preview](../Documentation/media/services-post.png)
- [Companion Services menu](../Documentation/media/services-menu.png)

## What is real vs preview

**Real (usable now):**

- Companion rail menu, tray entry, window management and remembered window size.
- Fixed category tree: Carries (Boss, Trial, Leveling, Map, Challenges, Other),
  Crafting services, Bulk exchange.
- Presence states (Available / AFK / Offline), Available-now filtering, game
  switching, search, category counts and presence legend.
- Structured listing cards and post form fields, live validation, preview card.
- Request lifecycle presentation and the one-action-per-click separation:
  Accept queues one reply whisper; Invite is a separate `/invite`; Mark done
  and completion are state changes; Copy is always available.
- Buyer confirmation → review prompt → Good/Bad + optional text → Skip
  remembered; review tied to the completed request.
- Report flow, seller reviews, safety/help copy, preview-mode notice.

**Preview only (not wired yet):**

- Sellers, listings, requests, reviews and presence are sample in-memory data;
  they reset when the window restarts.
- No HTTP calls, no Cloudflare Worker/D1, no trade-login bridge, no service
  token, no heartbeat, no Client.txt watcher, no game input. Buttons show
  “demo” in their toasts and send nothing.
- No account binding, persistence, moderation queue, or real report delivery.

## Backend hooks already built

The local Phase 0 backend under [`services/`](../services/README.md) already
implements auth/link, presence heartbeat, board, listings CRUD, request
lifecycle, completion/reviews, reports and admin actions. The next step is a
main-process bridge (not renderer calls) for:

1. link service identity from the existing trade login; store token hash only;
2. fetch board/listings and send presence heartbeats;
3. create/cancel requests and accept/invite/done/complete state transitions;
4. Client.txt request detection + incoming-request polling (UI only);
5. one-action game input on explicit clicks; Copy fallback;
6. Cloudflare Worker + D1 deploy and optional `services.nyxih.com`.

The renderer is already structured around those operations; swapping sample
data for IPC-backed calls will not change the layout.

## Safety and trust rules encoded in the preview

- Listing board only: no payments, escrow, account access or automation.
- Leveling carry copy: group play only; buyer joins party and plays/travels;
  never login/piloting/offline leveling.
- Crafting copy: in-game trades/collateral only; never account access;
  collateral/materials are seller-declared.
- No links/HTML/images/full item dumps; plain text and length caps.
- Incoming request: Accept and Invite are separate clicks; no auto-accept,
  auto-invite, retry or timed game action.
- Reviews: one per completed request, buyer-confirmed completion only, optional
  ≤200-char text, no open votes or stars, Skip remembered.
- Banned services (account sharing, piloting, RMT, botting, scripts) are called
  out in the report reasons and help copy.

## Verification

- `test/services-ui.test.mjs` checks the Companion menu, window flows,
  no-network/no-game-input rule, and main/IPC/preload/tray/settings/overlay
  wiring.
- Smoke opens the Services window, verifies the board, accepts and invites the
  sample request, opens the request desk, confirms completion and submits a
  review, publishes a listing into My listings, opens report/request modals,
  opens the preview popup, and opens Services from the Companion menu.
- No live GGG or Cloudflare requests are involved.
