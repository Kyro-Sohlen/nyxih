# Price Check: GGG temporary refusals (HTTP 405)

## What the report looked like

Price Check sat on **reading clipboard…** with no item and no price. The
in-window logs showed:

- `price-debug.log`: several `unique-relax` attempts in a row, then
  `error: Trade API returned 405.` and later `The price check timed out. Try again.`
- Direct probes of both `www.pathofexile.com/api/trade2/search/poe2/...` and
  `pathofexile2.com/api/trade2/search/poe2/...` returned a plain
  `405 Not Allowed` from **openresty** while the same search worked again a few
  minutes later.
- The trade APIs were healthy again afterwards (a normal PoE2 search and a PoE1
  search both returned 200 with listings).

GGG's trade edge uses a plain 405 (not always a JSON 429) when it is refusing
traffic from an IP/account that has been hitting the trade API too hard. The
rate budget is shared by the trade website, in-game trade, and every tool on
the same connection/account.

## Why it stayed stuck in 0.107.0

- 405 was treated as a generic failure. The unique fallback ladder caught it and
  tried up to ten more candidates, each one a new request, and those were
  swallowed in the same way. The popup therefore stayed in its loading state
  while the app kept sending refused requests.
- Pressing **Alt+Q** again started another full check while older checks were
  still walking their ladders. The older checks kept spending requests even
  though their result was already ignored.
- The limiter trusted older session headers (for example `8:10` per IP) even
  though the current public search rules advertise `5:10` and `30:300`. Six
  searches inside one 10-second window were allowed.

## What 0.107.1 does

- **405 and 403 are a temporary refusal, not a retryable error.** The request
  stops immediately, every trade policy is paused locally for **180 seconds**
  (persisted in `rate-limit.json`), and the popup shows the parsed item and
  filters with:

  > GGG is temporarily refusing trade requests. Wait a few minutes and try again.

  No fallback candidates are tried. The next attempts fail fast with a wait
  countdown instead of hitting GGG again.
- **Superseded checks stop.** Each price check gets a generation. A newer
  check, or closing the popup, cancels the old one at its next progress point
  (the client's fallback loops all stop on the rate-limited marker), so a ladder
  cannot keep running in the background.
- **Conservative search safety window.** In addition to the limits GGG
  advertises, searches are capped at **5 per 10 s, 15 per 60 s, 30 per 300 s and
  600 per 6 h**. The account rule (for example `3:5`) still applies on top, so
  the limiter always waits for the strictest bucket. This stays below the
  current public IP quotas even if older headers are more optimistic.
- **No more silent spinner.** A refusal is a normal rate-limited result: the
  item and its stat rows stay visible and the message appears under **Not
  priced**; the loading spinner is cleared.

## If it happens again

1. Read the message/countdown and wait for it to finish — don't press Alt+Q
   repeatedly. Repeated 4xx responses count as invalid requests and can extend
   the restriction.
2. Don't run in-game/trade-site searches at the same time; they share the same
   IP/account budget.
3. After the pause, a normal check should return listings again.

## 1.0.6 — real outage checks are not rate limits

A Cloudflare challenge page (`cf-mitigated: challenge`, or HTML containing
`Just a moment...` / `cf-challenge` from the Cloudflare edge) is now recognised
before the 403/405 handling. During a GGG trade-site outage that page is shown
as a temporary site check and never starts the 180-second refusal pause, so a
first price check cannot claim the user is rate-limited because GGG itself is
down. Genuine `405 Not Allowed` from openresty still uses the frozen refusal
path. Opening a listing detail also preserves the `.listings-card .listing-list`
scroll position, so the result list no longer jumps to the top.

## Quiet budget warning (0.107.2; refined 0.108.7)

Price Check keeps a low-key warning for when **searches** cannot run, without a
permanent bar, a progress bar, or any numbers. Since 0.108.5 it is one small
centered alarm line under the Search button; since 0.108.7 it only appears when
the search budget is actually full or paused:

- **Hidden while searches can still run.** A fresh check, one or two searches,
  and any normal listing-detail or chaos-rate lookups show nothing extra — no
  permanent line, no percentage, no request count, no "almost full" state.
- **Full / paused only:** the line turns red and reads **Budget full — wait a
  moment before new requests.** It appears when the **search** policy has used
  every request in an adopted GGG window, when a search receives a 429, or when
  a 405/403 refusal pauses all trade policies.
- **Why 0.108.7 changed it:** GGG's reported Account limits are tight (search
  `3 per 5 s`, exchange `3 per 5 s`, fetch `6 per 4 s`). The old rule warned when
  any policy had one request or fewer left in any window, so two searches in
  5 s — or even the first search plus two background exchange calls for chaos
  rates — triggered "almost full". The warning now reflects only the search
  policy, so background fetch/exchange activity never triggers it. With the
  `3 per 5 s` Account rule, the warning only appears once all three searches
  in the window are used (or a request is refused).
- **How it is calculated:** the main process keeps per-policy diagnostics
  (`policies.search`, `.fetch`, `.exchange`) across adopted GGG scopes (`Ip`,
  `Account`) plus the local safety window, and returns the top-level budget
  fields from the **search** policy only. `near` is gone; blocked/exhausted
  search state is what the renderer shows. The renderer only polls this local
  value while the Price Check window is visible; it never sends a trade request
  to update the warning.
- **No numeric values** are rendered in the line (no percentages, counts or
  seconds); the wait countdown remains only in the existing rate-limit/error
  text when a check is already blocked.

The warning clears on its own as the sliding search windows drain. A blocked
window clears when the local pause (180 s after 405/403) ends.

![Full/paused budget line under the Search button](../Documentation/media/price-budget-warning.png)

## Diagnostics

- `%APPDATA%\Nyxih\price-debug.log` (rotates to 120 entries): `start`, `search`,
  `unique-relax`, `error` (`Trade API returned 405.`), timeouts.
- `%APPDATA%\Nyxih\rate-limit.json`: adopted per-policy limits (`Ip`,
  `Account`, `IpSafety`), recent request timestamps and active blocks.
- `%APPDATA%\Nyxih\hotkey-debug.log`: `fired` / `begin-sent` / `shown` per
  **Alt+Q** press.

## Verification

- `test/rate-limit.test.mjs`: 405/403 map to a clear 180 s refusal; every trade
  policy is paused; the search safety caps override looser adopted headers; the
  account rule still applies; supersession cancels the older check; a
  rate-limited result renders the item and refusal message without a spinner.
- Full suite and overlay audit counts are recorded in the release notes and
  `Development/CHANGELOG.md`.
