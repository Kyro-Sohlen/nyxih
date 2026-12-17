# Services UI — live window (with preview history)

**Status:** live in **0.108.0** (2026-12-16); identity auto-fields in **0.108.1**
(2026-12-16); community/support links in **0.108.2** (2026-12-16); SLIM
community layout in **0.108.3** (2026-12-16); region-free Services and trimmed
identity card (2026-12-17); **Post new** form simplification (0.110.10,
2026-12-17); **1.0.0 stable** (2026-12-17); **1.0.1** Price Check/Trade cards;
**1.0.2 GGG account character dropdown + latest-level-up fallback + manual first link** (2026-12-17);
**1.0.3 running-game character list + fresh GGG login/Switch GGG account** (2026-12-18). The Services menu, window and
incoming-request popup run on the main-process bridge to the live backend
(`services.nyxih.com`; backend source/ops are private in
`Kyro-Sohlen/nyxih-services`; see
[SERVICES-ONLINE.md](SERVICES-ONLINE.md) and
[SERVICES-ARCHITECTURE.md](SERVICES-ARCHITECTURE.md)). Sellers, listings, requests,
reviews, reports and presence are live data; sample sellers/listings and the
preview strip are gone. The earlier sample-data preview rounds are kept at the
end of this file as history.

## Where to open it

1. **Companion rail → Services** (the people icon) opens a Services menu with:
   - **Open Services** — the full board;
   - **Post new** — the create-listing form;
   - **Requests** — incoming / outgoing request desk and reviews;
   - **Open incoming request** — opens the standalone seller popup **only when
     a live buyer request is waiting** (otherwise it says “No active request
     right now” and opens nothing; there is no demo request);
   - category shortcuts (Boss/Trial/Leveling/Map/Challenges/Crafting/Bulk).
2. **Tray → Services** opens the board directly.
3. Inside the window, the top tabs switch between **Board**, **Post new**,
   **Requests** and **My listings**. The left menu keeps the category tree and
   your live presence available everywhere. Clicking **Post new** picks up the
   selected row on the left (e.g. Trial carry or Bulk exchange); switching to a
   different type opens a clean draft, while opening the same type keeps the
   current draft.
4. **Community & support (SLIM, 0.108.3):** the Companion topbar carries a
   34px Discord icon button and the official Ko-fi white-tile symbol button,
   separated from the 34px red-hover Hide button by a 1px divider and 12px gap;
   **Settings → About** has the official dark “Support me on Ko-fi” banner
   (`#about-kofi`) plus **Join the Discord** and **Repository** links and the
   optional-tips note. The Services menu footer has one quiet muted Discord
   help link (`Need help or feedback? Join the Nyxih Discord`); the Services
   window and its sidebar carry **no** Ko-fi or community block and no external
   links. The tray menu keeps both entries. Links open in your browser only on
   an explicit click; nothing opens automatically.

## Screens (live data)

| Screen | What it shows |
| --- | --- |
| Board | Live open listings from the backend (`GET /board`): Available-now sellers by default or all open listings; presence dots; category menu with live counts; search; game/league filter; cards with category-colour accent, seller character/class/level, rating from completed requests, price, structured details, Request / Report / Manage-listing actions. Your own listing is flagged “Your listing” and shows an incoming-request shortcut. Refresh button; error banner with Retry when offline. |
| Link / identity modal | **Display name** is optional (“optional · defaults to character”; blank links and shows the character name). **GGG account characters are the primary Character source:** the modal loads the logged-in trade-session account's characters (PoE1 via `character-window/get-characters`; PoE2 via pathofexile2.com's `my-account/characters` API) and shows a **Character dropdown** with name · class · level · realm; Level follows the selection. **1.0.3:** the dropdown and login row are scoped to the **running game** (PoE 2 running → only PoE 2 characters; PoE 1 running → only PoE 1), so old/other-realm entries cannot leak in. A missing/expired session for that game shows its **Log in** button; the login always clears that game's old GGG session first so it starts a fresh login for the intended account. When logged in, **Switch GGG account** clears that realm's session and reopens login, removing its old characters immediately; the other realm and manual entries are preserved. Every recognised character is saved in the local roster; the **Post new → Character shown to buyers** dropdown lists only characters for the post's selected game and switches what Nyxih uses (Auto = newest character for that game). Without a GGG login, the **latest level-up line in Client.txt** is read as a fallback (scanned beyond the short campaign tail; entering a new area alone writes no character/level), and a first-time manual Character + Level entry is saved to the roster. **Refresh from Client.txt** and **Locate Client.txt…** remain for that fallback, and **Link identity** / Save force-read the log when nothing is selected. It still never links/updates with missing, invalid or stale values. **Contact IGN** and Show level are editable; region is not collected, sent or shown anywhere. The linked modal adds **Unlink this PC** and **Delete Services data** behind explicit confirmations. |
| Your identity (sidebar & My listings panel) | Your display name and `L<level> · <class>` line, linked chip, the **Source** row (“Nyxih login · service token encrypted on this PC”), auto-AFK chip, presence buttons, **Edit identity / unlink**, and the Client.txt/Services status rows. The old Account, Character and Contact rows are gone: Character is already in the identity line/modal and the account/contact details are not needed on the card. |
| Post new | Category cards (Carries, Crafting services, Bulk exchange), subtype pills for carries, live card preview in the right pane with a large matte-green **Publish listing** button directly under the card, and **Reset** at the bottom of the form. **Trial/Boss:** no Listing block (no Title/Description) — the selected boss/trial dropdown value is the card title; **Details** holds the target, **Loot rule** (default **Carry keeps loot**), Open spots, optional **Extra info** (the description; blank shows “Message the seller for details.”), and Price + Currency. **Leveling/Map/Challenges/Other:** Title + Details (target, open spots; Challenge count for Challenges; optional Extra info) + Price + Currency; no Description and no Loot rule; Other uses the Map layout. **Crafting:** keeps Title + Description + Craft, Collateral, Materials, Item, with Price + Currency in Crafting services details. **Bulk exchange:** current Bulk exchange details stay (Bulk type, Quantity, Min per trade, Bulk item picker, Listing notes) with Price + Currency inside; Title and Description are optional (blank title falls back to the Bulk item, blank Description to Listing notes or the friendly line). **Game & league** is a separate card for every type; there is no region field. Publishing creates a real 48 h listing through `servicesCreateListing` and lands in My listings / on the board. The sidebar’s online row reads just “Services online” (no host suffix). |
| Requests | Seller-side live incoming cards (Accept / Invite / Decline / Copy reply / Copy `/invite` / Mark done / Open popup) with automatic open-spot sync from Client.txt, and buyer-side outgoing cards with status track, “I got the service”, Cancel, Copy request, and the review prompt (Good / Bad, optional short text, Post review, Skip remembered locally). The desk is the detailed control surface; the popup stays minimal. |
| My listings | Your live open/paused/expired listings (`GET /me/listings`) with **Edit spots**, Bump, Pause/Resume, delete confirmation, open-spot counts, posting shortcut, linked-identity panel, rating totals, reviews modal and help. |
| Incoming request popup | A **standalone bottom-centre window** (its own BrowserWindow, 468×188) — not a modal in Services, and it opens even while the big Services window is closed. It shows only: **New request**, the Nyxih divider, one line `@From Astra: Requested to join "T16 Waystone carry — 5 runs" for "30 Chaos"`, then **Invite** and **Decline**. Invite accepts + sends one `/invite Astra`; Decline closes the popup and sends one `/w Astra Your request for "…" was declined.`. No cards, message, code, reply/invite copy blocks or explanatory copy. Copy-fallback and server errors stay inside the popup as a notice. |
| Request modal | Buyer-side modal showing the server whisper `/w Character requests: …` (no product code), Copy whisper and **Send request** (one click = one game action; copy fallback when direct send fails, never retried). Closing without sending cancels the prepared server request. |
| Reviews / Report / How it works | Live seller reviews (completed-request-only rule), report reasons/note submitted to moderation, and the safety/flow explanation. |
| Community & support (rail footer) | Companion **rail footer** (below Settings): 36px Discord icon button (`#rail-discord`, 22px inline SVG, “Join the Nyxih Discord”), a 20×1 `.rail-sep`, then the official Ko-fi cup button (`#rail-kofi`, `kofi-cup-white.png`, “Tip Nyxih on Ko-fi”); icon-only, no visible text. The **topbar** keeps only the 34px close button with a neutral hover (no red/pink, centred glyph). **Settings → About**: official dark “Support me on Ko-fi” banner (`#about-kofi`, 252×51) followed by Join the Discord and Repository links and “Nyxih is free and GPL-3.0-only. Tips are optional and unlock nothing.”; a legal line below links `NOTICE.md` and `PRIVACY.md`. Companion Services menu footer: one quiet muted line — “Need help or feedback? Join the Nyxih Discord”. The Services window/sidebar has **no** Ko-fi and no community block and zero external links. Tray menu: Join the Nyxih Discord and Tip Nyxih on Ko-fi (unchanged). Explicit clicks only; opened through the main-process https-only `openExternal` gate (`http:`/`javascript:` blocked). Nothing appears in popups, request/identity modals or forms, and nothing opens automatically. |

Refreshed live screenshots live in `Documentation/media/`:

- [Services board](../Documentation/media/services-board.png)
- [Board while unlinked — browse, link banner, Link identity](../Documentation/media/services-board-unlinked.png)
- [Link identity modal — Character dropdown loaded from the GGG account (login prompt when missing) + Client.txt fallback](../Documentation/media/services-identity-link.png)
- [Link identity modal — no characters loaded yet: login buttons + manual Character/Level fallback](../Documentation/media/services-identity-missing.png)
- [Linked identity — character/level selection, optional display name, unlink/delete gates](../Documentation/media/services-identity.png)
- [Request desk — live incoming + outgoing + review prompt](../Documentation/media/services-requests.png)
- [Incoming request popup](../Documentation/media/services-incoming.png)
- [Send request modal (server whisper)](../Documentation/media/services-request.png)
- [Post new (Trial carry) + live preview + matte-green publish button](../Documentation/media/services-post.png)
- [Board after publishing a bulk listing (live, own listing + 4 cards)](../Documentation/media/services-board-bulk.png)
- [My listings (bump / pause / spots / delete gate)](../Documentation/media/services-my-listings.png)
- [Companion Services menu (live “no active request” behaviour; quiet Discord help line sits at the bottom)](../Documentation/media/services-menu.png)
- [Services menu — quiet muted Discord help link (scrolled)](../Documentation/media/services-menu-help.png)
- [Companion — rail footer Discord + official Ko-fi cup, close-only topbar with neutral hover (420 px)](../Documentation/media/companion-topbar.png)
- [Companion at 360 px — rail links and close control stay in view](../Documentation/media/companion-topbar-360.png)
- [Settings → About — official dark Ko-fi banner, Discord + Repository links, tips note](../Documentation/media/settings-about.png)
- [Offline banner + Retry](../Documentation/media/services-offline.png)
- [AFK auto-presence — own listing leaves Available now](../Documentation/media/services-afk.png)

Official Ko-fi assets: `Documentation/media/kofi-badge-dark.png` (README badge)
and `Documentation/media/kofi-banner-dark.png` (About banner) are kept for docs
and release notes; the in-app copies are `src/renderer/assets/kofi-cup-white.png`
(rail button cup, 287×224) and `src/renderer/assets/kofi-banner-dark.png` (About).
`kofi-symbol.png` and the topbar community buttons were retired in 0.108.4.

## What is live now

- **Identity and token:** `servicesLink` / `servicesUpdateProfile` /
  `servicesUnlink` (`deleteRemote` for “Delete Services data”),
  `servicesCharacters` (GGG account character fetch + per-game login state) and
  `servicesSelectCharacter` (roster/Auto switch used by Post new), plus
  `servicesRefreshProfile` for the modal’s **Refresh from Client.txt** button.
  `servicesCharacters` returns both realms’ fresh list; the renderer shows only
  the running game’s characters (and the Post game’s characters in Post new).
  Services login calls `tradeSearchLogout({game})` before opening the login
  window, clearing only that realm’s GGG session/roster; full Trade Search
  logout still clears both realms.
  Characters are primarily selected from the GGG account list/roster (saved with
  source `ggg`/`manual`/`client`); main saves a selection/manual entry as the
  active roster character and resolves the profile from it, and still refuses to
  call `/auth/link` or `PATCH /me` without a valid character/level
  (`character_required` / `level_required` / `character_invalid`). The latest
  Client.txt level-up is the fallback. Display name
  is optional: blank links with the character name and a blank update resets to
  the character; a custom display name is kept when the character changes from
  Client.txt, while a display name that still matched the old character follows
  the new one. The service token is stored encrypted in
  `userData/services-token.bin` via Electron `safeStorage` (DPAPI); the renderer
  never sees it and never calls the API. The linked-identity modal keeps Unlink
  and Delete behind explicit confirmations; nothing is sent before the confirm
  click. The **Your identity** card keeps the name + `L<level> · <class>` line,
  linked chip, **Source** row, auto-AFK/presence controls, Edit/unlink and
  Client.txt/Services status; the Account, Character and Contact rows were
  removed. Region is not collected, sent, filtered or displayed anywhere in
  Services; legacy backend region values are ignored and stripped.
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
- **Community & support links (rail footer, 0.108.4):** Discord
  (`https://discord.gg/CnsBF6vJnN`) and Ko-fi (`https://ko-fi.com/nyxih`) live
  in the Companion rail footer below Settings: a 36px Discord icon button
  (`#rail-discord`, 22px SVG), a 20×1 separator, then the 36px Ko-fi cup button
  (`#rail-kofi`, `kofi-cup-white.png`, 22px tall) — icon-only, no heart/Tip
  text button and no topbar community controls. The topbar keeps only the 34px
  close X (neutral hover, no red). Settings → About keeps the
  “Community & support” row with the official dark “Support me on Ko-fi” banner
  (`#about-kofi`, 252×51) first, then **Join the Discord** and **Repository**
  links and “Nyxih is free and GPL-3.0-only. Tips are optional and unlock nothing.”
  The Services menu footer carries a single quiet muted link — “Need help or
  feedback? Join the Nyxih Discord” — and the Services window/sidebar has no
  Ko-fi, no community block and no external links. The tray menu keeps both
  entries. All links are explicit-click only, open in the default browser
  through the main-process https-only `openExternal` gate (`http:`/
  `javascript:`/`file:` blocked), and never appear in popups, request/identity
  modals or forms. Window/menu/focus behaviour is unchanged from 0.108.1.
  The Contact field is IGN-only; the old Discord contact input was removed
  (clients still send the legacy empty `contactDiscord` field for backend
  compatibility). The old Region field was removed from linking, updating,
  posting, boards and filters; the desktop client never sends a region and
  never displays a legacy region returned by the backend.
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
- **0.108.2:** initial community/support links (Discord + Ko-fi) in the
  Companion topbar, Settings → About, Services and tray; explicit click only,
  https-only `openExternal`; superseded by the SLIM layout below.
- **0.108.3 (SLIM):** community links trimmed to the light-touch layout: 34px
  topbar actions (22px Discord icon, official Ko-fi white-tile symbol button
  `#btn-kofi`, 1px divider + 12px gap, 34px red-hover Hide; heart/Tip text
  button removed), official dark “Support me on Ko-fi” banner in Settings →
  About (plus Join the Discord + Repository + tips note), one quiet muted
  Discord help link in the Services menu footer only, and **no** Ko-fi or
  community block in the Services window/sidebar; tray unchanged; explicit
  click only, https-only `openExternal`; window/menu/focus behaviour unchanged
  from 0.108.1.
- **0.108.4 (rail + neutral close):** community buttons moved from the topbar
  to the rail footer (`#rail-discord` SVG + `#rail-kofi` `kofi-cup-white.png`
  after Settings and a separator); topbar is close-only with a neutral hover
  (the red-hover X is gone); Discord contact field removed (IGN only);
  `kofi-symbol.png` retired. All windows gained the dark theme system
  (blue/brass/wraeclast/amethyst/graphite/custom, Ivory retired); Trade Search
  gained stat groups and the GGG-style card redesign.
- **2026-12-17 (privacy trim):** region settings/display removed across the
  desktop Services experience (identity modal, post form, listings, board,
  search/query params, settings defaults) and the “Your identity” card trimmed
  to the meta line, linked chip, Source, presence and status rows (Account,
  Character and Contact rows removed; identity modal fields otherwise unchanged).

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

- `test/services-ui.test.mjs` (40 tests) checks the Companion menu, live window
  flows and DOM copy, the identity modal (GGG character dropdown + login prompt,
  manual/Client.txt fallback, optional display name + fallback, Refresh from
  Client.txt, missing-field gating), the Post new character picker, the trimmed
  identity card and region-free surfaces, the SLIM
  community buttons (34px topbar Discord + official Ko-fi
  symbol + divider + red-hover close, About dark banner + Discord/Repository,
  quiet Discord-only Services menu line, Services window link-free, no links in
  modals/forms/popups),
  no-network/no-game-input rule, readable type floor, request wording, icon
  pickers, live mapping, unlinked gating, offline/retry, bulk/beasts picker
  data, and main/IPC/preload/tray/settings/overlay wiring.
- `test/community-links.test.mjs` (5) pins the SLIM contract: exact
  Discord/Ko-fi/Repository URLs and placements (topbar 34px Discord + official
  Ko-fi symbol, order/divider/red-hover CSS, About dark banner + Discord/Repo +
  note, one quiet Discord-only Services menu line, link-free Services window),
  the official assets and `Documentation/media` copies, renderer-wide URL
  placement (Ko-fi only in index.html + Settings; Discord only in index.html +
  Settings + Services menu), the single delegated `[data-open-url]` handler,
  the https-only `openExternal` gate, click-only/no-auto-open, the absence of
  links in minimal overlays/popups/modals/forms, tray unchanged, and docs.
- `test/services-bridge.test.mjs` (42) covers link/token encryption, the
  Client.txt auto-read identity contract (`character_required` /
  `character_invalid` / `level_required` with no API call, blank display-name
  fallback, profile-change PATCH semantics, Refresh), legacy-region stripping
  and region-free link/update/listing/board payloads, presence, board/listing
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
- **Community & support smoke (rail footer)** (same run): `communityLinksOk`
  asserts the rail footer order is Settings → separator → `#rail-discord`
  (22px SVG, icon-only, `pointer-events`-safe hit test) → `#rail-kofi`
  (`kofi-cup-white.png`, 287×224, displayed 22px tall, `pointer-events:none`),
  with exact titles/aria/URLs, no `i-heart`/tip text, 36×36 rail buttons,
  20×1 separator, no overlapping hit rects, centre hit-tests landing on the
  right control, and the rail links inside the viewport at 420px and the 360px
  minimum width. The topbar keeps only `#btn-close-companion` (34×34,
  grid-centred glyph, neutral grey colour, transparent background/border; no
  red hover, no community controls), 52px right padding and title clearance.
  Settings → About has
  the official dark `kofi-banner-dark.png` banner (980×198 natural, ~252×51,
  `#about-kofi` → Ko-fi URL) plus `#about-discord` and `#about-repository` and
  the exact GPL/tips note, with no `#about-tip` text link; the Services menu
  footer has one quiet 12px underlined Discord link (`#services-menu-help` /
  `#services-menu-discord`, no Ko-fi, no community block); the Services window
  has zero external links, no sidebar community block, and Stay safe is the
  last sidebar block. Main-process `shell.openExternal` is stubbed to record
  URLs, so clicking the rail, About and menu controls verifies the exact
  https targets without opening a browser (rail Discord+Ko-fi, About
  Ko-fi+Discord+Repository, menu Discord); `http:`/`javascript:`/`file:`
  requests are blocked and tampered non-https attributes open nothing, and
  nothing opens before the clicks. `communityLinksOk` is in
  `.smoke/report.json` with `communityLinksDetails` (stubbed, topbar,
  topbarCompact, topbarClicks, topbarTamper, about, aboutClicks, menu,
  menuClicks, services, httpsOnly, noAutoOpen, minimal, opened, failures; empty
  failures on pass) and the smoke asserts popups, request/identity modals,
  Helper, timer, price popup, note, regex palette and the live-search popup
  contain no community links. Tray static checks remain unchanged.
- `npm run audit:overlay` includes the Services identity contract, the rail
  community/support placements + assets + https-only/no-auto-open/no-minimal-
  link checks and the tray Discord/Ko-fi check, plus the updated
  backend/smoke assertions.
- Backend tests and the two-identity online check live in the private
  `Kyro-Sohlen/nyxih-services` repo.
- No live GGG or Cloudflare requests are made by the Services smoke; the
  private online check is the only script that touches production, and it
  deletes both test identities.
