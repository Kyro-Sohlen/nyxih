# Services auto-presence, party spots and posting data

**Date:** 2026-12-15 (updated 2026-12-16)  
**Scope:** Client.txt bridge, open-spot automation, carry target lists and bulk
item icons. Originally written during the 0.103.4 preview; since **0.108.0**
the same passive log bridge feeds the live Services backend (presence/AFK,
incoming request whispers, buyer reply whispers and open-spot sync) via the
main-process bridge. See [SERVICES-ONLINE.md](SERVICES-ONLINE.md).

This note records what the game actually writes to `Client.txt`, how Nyxih uses
it passively, and where the preview stops before the backend is connected.

## What Client.txt really contains

Read from the local logs (read-only) on 2026-12-15:

| Event | Client.txt line | Source observed |
| --- | --- | --- |
| Local AFK on | `... [INFO Client 28968] : AFK mode is now ON. Autoreply "This player is AFK."` | PoE 2 and PoE 1 logs |
| Local AFK off | `... [INFO Client 28968] : AFK mode is now OFF.` | PoE 2 and PoE 1 logs |
| Another player enters the area | `... [INFO Client 9260] : Hazardvar has joined the area.` | PoE 1 log |
| Another player leaves the area | `... [INFO Client 9260] : Hazardvar has left the area.` | PoE 1 log |

Party join/leave system lines (`X has joined/left the party.`,
`X has gone offline.`) were **not** present in the recent local logs — the game
writes area membership to `Client.txt` instead, while party joins appear in the
chat window. Nyxih therefore keys spot automation off **area join/leave** lines
for accepted buyers, and also accepts party/offline lines if a client build
writes them.

Chat lines (`$Name:`, `#Name:`, `@From`/`@To`, trade whispers) are never treated
as presence or party events; the parser requires the `[INFO Client n] :`
system-line shape.

## AFK / return → presence

- The main process watches the configured `Client.txt` with the existing
  incremental watcher (`src/main/game/log-watcher.js`). This is passive file
  reading only: no game input, no GGG requests.
- `AFK mode is now ON` sets the local seller to **AFK** (auto), hides their
  listings from “Available now” and stores the previous manual state.
- `AFK mode is now OFF` restores that previous state (Available, or Offline if
  the seller had deliberately chosen Offline).
- `[WINDOW] Gained focus` also clears a stale AFK state: PoE can leave
  `AFK mode is now ON` in the log after the player returns, so focusing the game
  window counts as being back. Prime uses the same rule (the most recent AFK or
  focus-gained line wins).
- A manual presence click clears the auto flag; the next Client.txt event takes
  over again.
- Prime (existing tail when Nyxih starts) restores AFK only when the log was
  written in the last 15 minutes, so reopening Nyxih hours after a session does
  not show a stale AFK state.
- The Services sidebar shows whether `Client.txt` is connected and has
  **Preview AFK** / **Preview return** buttons that feed the same handlers while
  the game is closed.

## Accepted buyer joins/leaves → open spots

`details.spots` means **open spots a buyer can claim now** (0–6, 0 = full).

1. Advertiser sets open spots when posting or at any time from **My listings →
   Edit spots**.
2. Accepting or inviting a request does **not** change spots — only a real join
   does.
3. When Client.txt reports an accepted/invited buyer joining the local seller's
   area (or party), one open spot is held: `spots = max(0, spots - 1)`, and the
   buyer is recorded in the listing's party list.
4. When that buyer leaves the area/party (or goes offline), the spot returns:
   `spots = min(capacity, spots + 1)`.
5. Capacity stays `open spots + joined buyers` at the last manual edit, so
   joined buyers remain counted when the seller edits spots.
6. The card shows the open count and an “In party” chip; My listings shows
   `N open spots · M in party`.

Only the **local** seller's own Client.txt is available to Nyxih, so this
preview auto-syncs your own listings. Other sellers will report the same state
from their own Nyxih heartbeat once the Services backend is connected (their
Client.txt → their heartbeat → your board).

Preview controls (**Preview join** / **Preview leave**) live on the incoming
request card and popup; they call the same handler as the log bridge, so the
full flow can be reviewed without entering the game. They require the sample
request to be accepted or invited first.

## Posting data

### Boss and trial targets

- Boss carries use a required dropdown from `src/main/services/catalog.js`,
  grouped into **Pinnacle & endgame bosses** and **Campaign bosses** for each
  game. The PoE 2 list follows the 1.0 roster (Arbiter of Divinity, Arbiter of
  Ash, Xesht, Tangmazu, The Bodach, The Vessel of Kulemak, Atziri, The
  Trialmaster, Zarokh, The King in the Mists, Olroth, campaign bosses); PoE 1
  covers the Maven, Sirus, Exarch, Eater, Elder/Shaper, Atziri, Catarina, the
  Vaal Omnitect and the campaign bosses.
- **Other boss — type below** keeps new/unknown fights possible; the typed name
  is stored in `details.target` (max 80 chars, matching backend validation).
- Trial carries use a required trial/point dropdown:
  - PoE 2: Trial of the Sekhemas floors 1–4 and all 8 points; Trial of Chaos
    1st–8th points and all 8 points (Trialmaster).
  - PoE 1: Labyrinth 1st–8th points, all 8 points and Uber Lab.
  - **Other trial** falls back to free text.
- Title is clearly marked and enforced as required; description remains required
  because the backend requires it. The old free-text “which boss” field is gone.

Sources used for the name lists: the PoE 2 1.0 bosses/pinnacle pages
(poe2.mgn.gg, Dec 2026), the PoE 2 wiki ascension-trial points, and the PoE 1
pinnacle/act boss roster.

### Bulk item and price icons

- The Services window requests a posting catalog through
  `nyxih:services:meta`; the main process reads the cached trade static data
  (`loadStaticData` + `loadCurrencyIcons` with `cacheOnly`) and returns icon
  URLs resolved via `nyxih-icon://` when local, or the direct `https:` CDN URL
  otherwise. Catalog listing never queues hundreds of icon downloads; the
  window only loads the icons it actually shows.
- Every static bulk item with an icon is in the searchable picker (647 in the
  current PoE 2 cache, 635 in PoE 1 — currencies, fragments, runes, waystones/
  maps, essences, scarabs, etc.). The default list prioritises currencies,
  orbs, waystones and maps, then shows 96 at a time; typing filters all items.
- A picked bulk item is shown with its icon on the card, on the live preview and
  in the post-form selector. **Other / custom item name** covers items not in the
  static catalog (text-only).
- All Services prices render the currency icon beside the amount; the post form
  currency select shows the selected currency icon. Currency options with no
  icon for the selected game are omitted (e.g. PoE 2 has no Fusing/Scouring).

## Price field caret fix

The post form used to re-render the whole form on every `input` event. For
`<input type="number">` the caret cannot be restored, so typing `1`, `0`, `0`
produced `001`. Post-form typing now updates **only the live preview card**
(`updatePostPreview()`); the input itself stays in place. The startup check
types `100` with real key events and asserts the same DOM node still holds
`100`.

## Verification

- `test/services-log.test.mjs` (8 tests): AFK lines, focus-gained AFK return, area/party join/leave,
  offline, ignored chat/trade lines, latest-AFK prime, live temp-file watcher,
  stale-AFK suppression, disabled bridge.
- `test/services-catalog.test.mjs` (4 tests): boss names, trial/point options,
  currency definitions/lookups and no-download icon fallback.
- `test/services-ui.test.mjs` (4 tests): menu, window flow, readable type floor
  (no sub-10px text), request wording, preview-only update path, wiring.
- Startup smoke covers AFK preview, party join/leave spot changes, boss/trial
  selectors, required title, price typing, spots editing, bulk picker icons,
  bulk preview icons + price coin, request wording and Send request.
- No live GGG trade requests or live game input are involved.
