# Services UI — live window (with preview history)

**Status:** live in **0.108.0** (2026-12-16); identity auto-fields in **0.108.1**
(2026-12-16); community/support links in **0.108.2** (2026-12-16). The Services
menu, window and incoming-request popup run on the main-process bridge to the
deployed backend (`services.nyxih.com`, Worker v0.1.2; see
[SERVICES-ONLINE.md](SERVICES-ONLINE.md) and
[SERVICES-DEPLOYMENT.md](SERVICES-DEPLOYMENT.md)). Sellers, listings, requests,
reviews, reports and presence are live data; sample sellers/listings and the
preview strip are gone. The earlier sample-data preview rounds are kept at the
end of this file as history.

## Where to open it

1. **Companion rail → Services** (the people icon) opens a Services menu with:
   - **Open Services** — the full board;
   - **Post a service** — the create-listing form;
   - **Requests** — incoming / outgoing request desk and reviews;
   - **Open incoming request** — opens the standalone seller popup **only when
     a live buyer request is waiting** (otherwise it says “No active request
     right now” and opens nothing; there is no demo request);
   - category shortcuts (Boss/Trial/Leveling/Map/Challenges/Crafting/Bulk).
2. **Tray → Services** opens the board directly.
3. Inside the window, the top tabs switch between **Board**, **Post a service**,
   **Requests** and **My listings**. The left menu keeps the category tree and
   your live presence available everywhere.
4. **Community & support:** Discord (`https://discord.gg/CnsBF6vJnN`) and Ko-fi
   (`https://ko-fi.com/nyxih`) are one click away from the Companion topbar
   (icon-only Discord/Tip buttons before Hide), **Settings → About**, the
   Services menu footer, the Services sidebar and the tray menu. Links open in
   your browser only on an explicit click; nothing opens automatically.

## Screens (live data)

| Screen | What it shows |
| --- | --- |
| Board | Live open listings from the backend (`GET /board`): Available-now sellers by default or all open listings; presence dots; category menu with live counts; search; game/league filter; cards with category-colour accent, seller character/class/level, rating from completed requests, price, structured details, Request / Report / Manage-listing actions. Your own listing is flagged “Your listing” and shows an incoming-request shortcut. Refresh button; error banner with Retry when offline. |
| Link / identity modal | **Display name** is optional (“optional · defaults to character”; blank links and shows the character name). **Character** and **Level** are read-only fields auto-read from Client.txt (`auto from Client.txt · required`), with a **Refresh from Client.txt** button and live re-sync while the modal is open. If no character/level has been read yet (game not running/logged in, or no level-up line seen), the modal shows an inline explanation and disables Link/Save until you open the game and refresh; Character and Level stay read-only and are submitted from the auto values, never typed. **Contact IGN**, Discord, Region (“used for party play”) and Show level remain editable. The linked modal adds **Unlink this PC** and **Delete Services data**, each behind an explicit confirmation. |
| Post a service | Category cards (Carries, Crafting services, Bulk exchange), subtype pills for carries, **required boss / trial dropdowns** (with Other fallback), **required title and description**, open spots, live card preview, icon-picked bulk item (from the local trade catalog; custom-name fallback when the catalog is unavailable), currency icon, safety rules and publish. Publishing creates a real 48 h listing through `servicesCreateListing` and lands in My listings / on the board. |
| Requests | Seller-side live incoming cards (Accept / Invite / Decline / Copy reply / Copy `/invite` / Mark done / Open popup) with automatic open-spot sync from Client.txt, and buyer-side outgoing cards with status track, “I got the service”, Cancel, Copy request, and the review prompt (Good / Bad, optional short text, Post review, Skip remembered locally). The desk is the detailed control surface; the popup stays minimal. |
| My listings | Your live open/paused/expired listings (`GET /me/listings`) with **Edit spots**, Bump, Pause/Resume, delete confirmation, open-spot counts, posting shortcut, linked-identity panel, rating totals, reviews modal and help. |
| Incoming request popup | A **standalone bottom-centre window** (its own BrowserWindow, 468×188) — not a modal in Services, and it opens even while the big Services window is closed. It shows only: **New request**, the Nyxih divider, one line `@From Astra: Requested to join "T16 Waystone carry — 5 runs" for "30 Chaos"`, then **Invite** and **Decline**. Invite accepts + sends one `/invite Astra`; Decline closes the popup and sends one `/w Astra Your request for "…" was declined.`. No cards, message, code, reply/invite copy blocks or explanatory copy. Copy-fallback and server errors stay inside the popup as a notice. |
| Request modal | Buyer-side modal showing the server whisper `/w Character requests: …` (no product code), Copy whisper and **Send request** (one click = one game action; copy fallback when direct send fails, never retried). Closing without sending cancels the prepared server request. |
| Reviews / Report / How it works | Live seller reviews (completed-request-only rule), report reasons/note submitted to moderation, and the safety/flow explanation. |
| Community & support | Companion topbar: two icon-only buttons before Hide — Discord (“Join the Nyxih Discord”) then Tip (“Tip Nyxih on Ko-fi”). **Settings → About**: a “Community & support” row with Join the Discord, Tip Nyxih on Ko-fi and Repository, plus “Nyxih is free and GPL-3.0. Tips are optional and unlock nothing.” Companion Services menu footer and Services sidebar (below Stay safe): “Join the Discord” and “Tip Nyxih on Ko-fi”. Tray menu: the same two entries. Explicit clicks only; opened in the default browser through the main-process https-only `openExternal` gate (`http:`/`javascript:` blocked). None appear in popups, request/identity modals or forms, and nothing opens automatically. |

Refreshed live screenshots live in `Documentation/media/`:

- [Services board](../Documentation/media/services-board.png)
- [Services sidebar — Stay safe + Community & support links (scrolled)](../Documentation/media/services-sidebar-community.png)
- [Board while unlinked — browse, link banner, Link identity](../Documentation/media/services-board-unlinked.png)
- [Link identity modal — auto Character/Level read-only from Client.txt + Refresh from Client.txt](../Documentation/media/services-identity-link.png)
- [Link identity modal — missing Client.txt character/level: inline explanation + disabled Link](../Documentation/media/services-identity-missing.png)
- [Linked identity — auto Character/Level, optional display name, unlink/delete gates](../Documentation/media/services-identity.png)
- [Request desk — live incoming + outgoing + review prompt](../Documentation/media/services-requests.png)
- [Incoming request popup](../Documentation/media/services-incoming.png)
- [Send request modal (server whisper)](../Documentation/media/services-request.png)
- [Post a service + live preview](../Documentation/media/services-post.png)
- [Board after publishing a bulk listing (live, own listing + 4 cards)](../Documentation/media/services-board-bulk.png)
- [My listings (bump / pause / spots / delete gate)](../Documentation/media/services-my-listings.png)
- [Companion Services menu (live “no active request” behaviour + community footer)](../Documentation/media/services-menu.png)
- [Services menu — Community & support footer](../Documentation/media/services-menu-community.png)
- [Companion topbar — icon-only Discord + Tip buttons before Hide (420 px)](../Documentation/media/companion-topbar.png)
- [Companion topbar at 360 px — title clear of the three actions](../Documentation/media/companion-topbar-360.png)
- [Settings → About — Community & support links + tips note](../Documentation/media/settings-about.png)
- [Offline banner + Retry](../Documentation/media/services-offline.png)
- [AFK auto-presence — own listing leaves Available now](../Documentation/media/services-afk.png)

## What is live now

- **Identity and token:** `servicesLink` / `servicesUpdateProfile` /
  `servicesUnlink` (`deleteRemote` for “Delete Services data”), plus
  `servicesRefreshProfile` for the modal’s **Refresh from Client.txt** button.
  The character name + level are auto-read from Client.txt/campaign profile and
  required; the main process overrides any character/level sent by the renderer
  and refuses to call `/auth/link` or `PATCH /me` without them
  (`character_required` / `level_required` / `character_invalid`). Display name
  is optional: blank links with the character name and a blank update resets to
  the character; a custom display name is kept when the character changes from
  Client.txt, while a display name that still matched the old character follows
  the new one. The service token is stored encrypted in
  `userData/services-token.bin` via Electron `safeStorage` (DPAPI); the renderer
  never sees it and never calls the API. The linked-identity modal keeps Unlink
  and Delete behind explicit confirmations; nothing is sent before the confirm
  click.
- **Presence:** Available / AFK / Offline controls call `servicesSetPresence`;
  heartbeats run while in game. **AFK / return** and **party/area joins/leaves**
  are read passively from Client.txt by the main-process log bridge: AFK moves
  your presence to “AFK · auto” and hides your listing under Available now;
  an accepted buyer joining/leaving your area updates open spots (0–6) for the
  matching listing and refreshes the desk. No game input is generated from log
  parsing or polling.
- **Board and listings:** live `servicesBoard` / `servicesMyListings`; creating,
  editing, bumping, pausing/resuming, spots and deleting all go through IPC and
  the server is the source of truth. Server errors are shown verbatim.
- **Requests:** `servicesRequests`, `servicesPrepareRequest`,
  `servicesSendRequest`, `servicesRequestAction` (seen / accept / decline /
  invite / done / complete / cancel / review), `servicesReviews`,
  `servicesReport`. One click = at most one game action; the bridge records one
  send attempt, never retries, and copies the line to the clipboard when direct
  send fails.
- **Incoming popup:** main-process owned; driven by the bridge’s live incoming
  cache (`@From` whisper matching and `/requests/incoming` polling). The popup
  opens only for a live pending/seen request and is never fabricated; Invite on
  a pending/seen request performs server accept + one `/invite`; Decline sends
  one title-specific decline whisper.
- **Unlinked browsing:** the board and seller reviews are readable without an
  identity; Request / Publish / Presence / Report open the link modal and resume
  the intended action after a successful link.
- **Reviews:** good/bad + optional ≤200-char text, only on a buyer-confirmed
  completed request; Skip is remembered per PC in `localStorage`; no open
  voting or stars.
- **Offline/retry:** an error banner with Retry appears when the backend is
  unreachable; cached rows stay visible, and Retry recovers without a restart.
- **Community & support links (0.108.2):** the Companion topbar (icon-only
  Discord then Tip buttons before Hide), Settings → About (Join the Discord,
  Tip Nyxih on Ko-fi, Repository + “Nyxih is free and GPL-3.0. Tips are optional
  and unlock nothing.”), the Companion Services menu footer and the Services
  sidebar (below Stay safe) carry the Discord (`https://discord.gg/CnsBF6vJnN`)
  and Ko-fi (`https://ko-fi.com/nyxih`) links; the tray menu has the same two
  entries. Links are explicit-click only, open in the default browser through
  the main-process https-only `openExternal` gate (`http:`/`javascript:`
  blocked), and never appear in popups, request/identity modals or forms.
  Window/menu/focus behaviour is unchanged from 0.108.1.
- **Readable type scale:** Services text is at least 10.5 px and body copy is
  12.5–13 px.

## Deliberate limits and offline fallbacks

- **No payments, escrow, chat, account access or automation.** Listing board
  only; leveling carries are group play only; crafting is in-game trades with
  seller-declared collateral. Banned services (account sharing, piloting, RMT,
  botting, scripts) are called out in report reasons and help copy.
- **No links/HTML/images/full item dumps** in listing text; plain text with
  length caps enforced by the backend.
- **Bulk catalog fallback:** the posting/currency icons come from the local
  trade item cache (`nyxih-icon://`). When that catalog has not been downloaded
  (for example in `--smoke`, which stays fully offline and does not read the
  trade cache), the bulk picker shows the custom-unit input with “Item catalog
  unavailable — custom name will show without an icon.” The real app fills the
  icon picker from the cached catalog.
- **SMOKE mode** uses the deterministic in-process transport and a recorded
  game adapter (memory-only token, no real network, no real game input), so the
  live UI/IPC/popup paths are exercised without touching the real Services
  token or profile.

## Preview history (removed)

- **0.103.3–0.103.4:** Companion Services menu + tray entry; full sample-data
  Services window; readable type scale; `/w Character requests: …` with **Send
  request**; required title; boss/trial dropdowns; open-spot editing and
  Client.txt join/leave sync; bulk/currency icons from the cached trade catalog;
  price-input caret fix.
- **0.106.0:** minimal **New request** popup became a standalone bottom-centre
  window (title, Nyxih divider, one-line ask, Invite / Decline), usable with
  Services closed; request desk kept Accept / Copy / Mark done / party sync.
- **0.107.x:** live-bridge scaffolding (token store, API client, incoming
  matching, smoke transport) landed behind the preview UI.
- **0.108.0:** preview sample data, preview strip/chip, demo AFK/party controls,
  “New sample request” and “Preview incoming request” were removed; the window,
  menu and popup are live-wired. Sample sellers/listings/requests and their
  screenshots were retired.
- **0.108.1:** identity modal now auto-reads character + level from Client.txt
  (read-only, required, refreshable) and makes display name optional with a
  character fallback.
- **0.108.2:** Discord and Tip (Ko-fi) links added to the Companion topbar
  (icon-only, Discord then Tip), Settings → About, the Services menu footer,
  the Services sidebar and the tray menu; explicit click only, https-only
  `openExternal`; window/menu behaviour unchanged from 0.108.1.

## Safety and trust rules (encoded in the live UI and bridge)

- Listing board only: no payments, escrow, account access or automation.
- Leveling carry copy: group play only; buyer joins party and plays/travels;
  never login/piloting/offline leveling.
- Crafting copy: in-game trades/collateral only; never account access;
  collateral/materials are seller-declared.
- No links/HTML/images/full item dumps; plain text and length caps.
- Incoming request popup: **Invite** and **Decline** are the two actions. Invite
  accepts + sends one `/invite`; Decline sends one decline whisper. Each is one
  user click; no auto-accept, auto-invite, retry or timed game action. The
  request desk keeps the detailed Accept / Copy / Mark done controls.
- The popup is main-process owned, so it opens for a real buyer request even
  while the Services window is closed. Popup actions sync to the request desk
  when Services is open, or are waiting there when it is opened later.
- Reviews: one per completed request, buyer-confirmed completion only, optional
  ≤200-char text, no open votes or stars, Skip remembered.
- Banned services (account sharing, piloting, RMT, botting, scripts) are called
  out in the report reasons and help copy.

## Verification

- `test/services-ui.test.mjs` (31 tests) checks the Companion menu, live window
  flows and DOM copy, the identity modal (read-only auto Character/Level,
  optional display name + fallback, Refresh from Client.txt, missing-field
  gating), the community/support buttons (topbar icon-only Discord/Tip,
  Services menu footer, Services sidebar, no links in modals/forms/popups),
  no-network/no-game-input rule, readable type floor, request wording, icon
  pickers, live mapping, unlinked gating, offline/retry, bulk/beasts picker
  data, and main/IPC/preload/tray/settings/overlay wiring.
- `test/community-links.test.mjs` (5) pins the exact Discord/Ko-fi/Repository
  URLs and placements (Companion topbar icon-only order/aria, Settings → About,
  Services menu footer, Services sidebar, tray), the single delegated
  `[data-open-url]` handler, the https-only `openExternal` gate, click-only /
  no-auto-open behaviour, the absence of links in minimal overlays, popups,
  request/identity modals and forms, and the docs mentions.
- `test/services-bridge.test.mjs` (41) covers link/token encryption, the
  Client.txt auto-read identity contract (`character_required` /
  `character_invalid` / `level_required` with no API call, blank display-name
  fallback, profile-change PATCH semantics, Refresh), presence, board/listing
  CRUD, request one-action/no-retry rules, copy fallback, incoming
  whisper/poll/popup, party sync, base-URL fallback, error redaction and the
  full IPC/preload/main contract; `test/services-log.test.mjs` (8) and
  `test/services-catalog.test.mjs` (7) cover Client.txt parsing/watcher
  behaviour and boss/trial/currency data.
- `test/services-live-smoke.test.mjs` (7) covers the offline identity/runtime
  contract the startup smoke relies on (display name optional, auto
  character+level, missing/invalid errors, spoofed payload ignored, refresh,
  profile-change PATCH, SMOKE transport/seed, one-action game recording, copy
  fallback, offline switch, token isolation) and audits the smoke block.
- **Startup smoke** (`npm run smoke`) now drives the live-wired Services UI
  against the deterministic SMOKE transport: unlinked browse + identity link
  (empty injected Client.txt profile → missing-field gating → Refresh →
  read-only auto fields → blank-display-name link → custom display name →
  blank reset → profile-change auto-refresh/PATCH semantics), prepare/send (one
  recorded whisper) + copy fallback, standalone popup Invite/Decline (one
  recorded game action each), request desk Accept/Invite/Mark done/Complete/
  Review/Report, My listings bump/Edit spots/Pause/Resume, AFK auto-presence,
  party area join/leave spot sync, live post + publish, offline banner + Retry,
  and token/profile isolation. It asserts the UI has no preview strip, demo
  buttons or sample data. `servicesNoDemoOk` and `servicesIsolationOk` are
  reported in `.smoke/report.json`; the 27 Services flags are unchanged from
  0.108.0 and this port adds no panel-activation flags.
- **Community & support smoke** (same run): `communityLinksOk` asserts the
  topbar has exactly two icon-only `[data-open-url]` buttons (Discord then Tip,
  exact URLs/titles/aria, sprites, 30×30 styling, 112 px topbar padding) before
  Hide at 420 px and at the 360 px minimum width with the title clear of the
  three actions; Settings → About carries Join the Discord / Tip Nyxih on
  Ko-fi / Repository plus the GPL/tips note; the Services menu footer and the
  Services sidebar (below Stay safe) carry both links; the tray menu has the
  same two entries. Main-process `shell.openExternal` is stubbed to record
  URLs, so clicking the topbar, About, menu and sidebar controls verifies the
  exact https targets without opening a browser; `http:`/`javascript:`/`file:`
  requests are blocked and tampered non-https attributes open nothing.
  `communityLinksOk` is in `.smoke/report.json` with `communityLinksDetails`
  (per-surface flags, recorded opens, failures; empty on pass) and the smoke
  asserts popups, request/identity modals, Helper, timer, price popup, note,
  regex palette and the live-search popup contain no community links.
- `npm run audit:overlay` (125 checks) includes the Services identity contract,
  the community/support placements + https-only/no-minimal-link checks and the
  tray Discord/Ko-fi check, plus the updated backend/smoke assertions.
- Backend: `node --test services/test/services.test.mjs` (10/10) and
  `node scripts/services-online-check.mjs` (20/20, v0.1.2, custom domain); see
  [SERVICES-DEPLOYMENT.md](SERVICES-DEPLOYMENT.md).
- No live GGG or Cloudflare requests are made by the Services smoke; the
  separate online check is the only script that touches production, and it
  deletes both test identities.
