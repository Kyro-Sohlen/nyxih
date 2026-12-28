# ToS notes

Source: <https://www.pathofexile.com/developer/docs/index#policy> and the API Reference /
Changelog there (policy and endpoint notes re-read 2026-12-28).
This page describes how Nyxih currently behaves and how that maps to GGG's
third-party policy. It is a factual project note, not legal advice and not an
endorsement by Grinding Gear Games.

## What GGG actually says

> Ordinarily we only allow the creation of applications that run completely separate from the
> game. … Executable apps that run independently from the game: While not encouraged, these are
> permitted. They must use a public OAuth client if interacting with our APIs.

> Apps that use information sourced from the screen, the clipboard, or the game's logs **must**
> follow our overlay rules:
> - You may only read this information as long as the user is aware of what you are doing with
>   that data.
> - Reading from the screen or clipboard may only be performed once per manual key press.

> Executable apps that interact with the game or game files … is strictly against our Terms of
> Use (sections 7b, 7c, 7i).

> Introducing features against these guidelines or our Terms of Use can result in account
> termination for you as well as your users.

Also mandatory or expressly stated in the current docs: API applications must use a public OAuth
client and an identifiable OAuth-prefixed User-Agent; only resources in the API Reference or Data
Exports are supported; public tools should display the non-affiliation statement; and GGG
reserves the right to remove API/service access at its discretion. New OAuth application
registrations are currently closed, and Nyxih has no registered OAuth application or client
credentials. Its optional account, market and War Atlas data paths are described next.

## Account, website and data endpoints (re-checked 2026-12-28)

- **Optional login.** Nyxih opens GGG's own `pathofexile.com` / `pathofexile2.com` login
  page in a separate window and follows that site's normal sign-in/OAuth redirect. It has
  no registered OAuth client and stores no GGG password. Cookies and session state stay
  in Electron's local profile, are attached only to matching GGG hosts, and are never
  sent to the Nyxih Services backend. Nyxih does not ask users to paste or share a
  `POESESSID`; an old pasted-session file is removed at startup.
- **Characters.** GGG's API Reference documents Account Characters (and Account Leagues)
  on `api.pathofexile.com` with OAuth scopes `account:characters` / `account:leagues`.
  Nyxih does **not** use that OAuth API: without a registered client it reads the account's
  own list through website-session endpoints: PoE 1
  `www.pathofexile.com/character-window/get-characters`; PoE 2
  `pathofexile2.com/internal-api/my-account/characters`. Those website paths are not the
  documented developer endpoints. The list is held locally. Only the selected character
  fields are sent to Services when linking or posting.
- **Trade and Live Search.** Price Check, Trade Search and Live Search use the trade
  endpoints behind the official trade websites (`www.pathofexile.com/api/trade/...` and
  `/api/trade2/...`, plus the PoE 2 site's live WebSocket). Live Search uses the local
  signed-in website session. Direct trade HTTP requests use the Nyxih User-Agent; the
  embedded pages and Live Search use Electron's normal browser User-Agent. GGG's API
  Reference does not list these trade-search, fetch or live endpoints as developer resources.
- **War Atlas.** The desktop window reads `services.nyxih.com`. The Worker fetches the
  public `web.poecdn.com/api/endgame-castles/...` data for each league every five
  minutes, with `User-Agent: Nyxih-Services War Atlas`, and stores the public castle
  payloads and derived history. The window may show your own castles using a locally
  entered or locally detected account name; that name is not sent to the War Atlas
  backend. GGG added this [Endgame Castles endpoint](https://www.pathofexile.com/developer/docs/reference#endgamecastles)
  to its docs on 2026-12-18; the Worker calls that documented public endpoint.
- **Market Info.** Reads `web.poecdn.com/api/currency-exchange...`, documented under
  Public API → [Currency Exchange](https://www.pathofexile.com/developer/docs/reference#currencyexchange).
- **Remaining API policy gap.** GGG's docs say only API Reference resources and Data Exports
  are supported, requests for other internal website APIs will be denied, and
  reverse-engineering endpoints outside the docs is against the Terms of Use (section 7i).
  As of this re-check, War Atlas and Market Info match documented public endpoints, while
  Nyxih's account-character website paths and its trade website endpoints remain outside
  the documented developer API. GGG currently cannot process new OAuth registrations, so
  Nyxih cannot move to the documented account API at present. This is an unresolved
  compliance question, not evidence of GGG approval; ask GGG before relying on those paths
  for broad public promotion.

## How Nyxih maps to that

| Rule | How Nyxih currently behaves |
| --- | --- |
| User aware of what is read | Settings → About, the README, `PRIVACY.md` and this file state what is read. The `Client.txt` tail and the clipboard/screen actions are described there. |
| One read per manual key press | Clipboard: `Alt+Q` reads it once (and sends one copy shortcut when auto-copy is enabled). Screen: `Alt+S` takes one user-selected snip and OCRs it locally. No periodic screen or clipboard polling. |
| Log reading | `Client.txt` is tailed passively while Nyxih runs: the campaign tracker reads area/level/system lines; the Services log bridge reads AFK/return, area/party join/leave and whisper lines for presence, open-spot sync and incoming-request matching. This is local, read-only, and disabled in the automated smoke run. Services only uploads presence while you are linked. |
| No automated gameplay | No movement, clicks, pathing, combat or game-file edits. No scheduled input loops or auto-retries. Custom hotkeys send only user-triggered one-shot chat commands. |
| Explicit game input | Game input happens only from actions you trigger: the price-check copy shortcut (`Alt+Q`), custom chat-command hotkeys (defaults `/hideout`, `/remaining`, `/played`), Services request/accept/invite/decline commands, Trade Search travel/whisper, and Regex Builder copy (`Ctrl+F`/`Ctrl+V` in the stash search). Each is a user-triggered one-shot action, not a repeating loop. |
| OAuth and documented API access | No registered OAuth client. War Atlas and Market Info use documented public endpoints; account-character website paths and trade website endpoints remain outside the API Reference (see above). |
| No game files or memory | Only the `Client.txt` log the game itself writes; no game memory, process injection, packets, or edits to game files. |
| Identifiable User-Agent | Direct trade HTTP requests send the Nyxih User-Agent (`Nyxih/1.0.0 (Path of Exile fan tool; +https://github.com/Kyro-Sohlen/nyxih)`). Embedded website pages and Live Search use Electron's normal browser User-Agent; the War Atlas Worker sends `Nyxih-Services War Atlas`. |
| Non-affiliation notice | Settings → About, README, `NOTICE.md` and the release page. |
| Background network | Trade/API requests and price data; on-demand wiki pages; GitHub update checks (installed builds may download/install a newer release on startup); War Atlas readings while its window is open (the Worker polls public castle data every five minutes); and the Nyxih Services backend while Services is in use. |

## Why not "just read /passives"

Tested against a real 121k-line PoE 1 log: **the log does not contain `/passives` command
output at all.** What it does contain is:

```
: You have received a Passive Skill Point.
: You have received 2 Passive Skill Points.
```

That is better anyway — no chat command, no extra user step, and it is timestamped and ordered,
so reward acquisition can be aligned against campaign order. Quest tracking therefore keys off
these lines plus zone transitions, not `/passives`.

## Game input and clipboard/screen reads (current design)

### Price check (`Alt+Q`)

- Sends **one** synthetic `Ctrl+C` to the game window when auto-copy is enabled, then reads
  the clipboard once. It is the same copy action a player performs manually.
- Guard rails in `src/main/input.js`: only when the game has focus, polls for item text for
  at most 800 ms, restores the previous clipboard when enabled, and is disabled in automated
  test/smoke runs.
- Toggleable in Settings; with auto-copy off, Nyxih only reads a clipboard you filled.

### Custom hotkeys and other commands

- User-defined custom hotkeys (defaults `/hideout`, `/remaining`, `/played`) call
  `sendChatCommand`, which opens chat, pastes the configured command and presses Enter —
  one command per explicit press.
- Services actions (request, accept, invite, decline) send at most one whisper/invite
  command per explicit click; they are never auto-sent or retried in a loop. Copy is always
  available as a fallback.
- Trade Search travel/whisper buttons send one travel or whisper command per explicit
  click.
- Regex Builder copy sends `Ctrl+F`/`Ctrl+V` into the game's stash search on an explicit
  copy action.
- These are keyboard actions only (no mouse movement/clicking, no gameplay automation).
  Global hotkeys are system-wide and only fire when you press them.

### Screen (`Alt+S`)

- Opens the Windows snipping overlay so you select one region; only that image is OCR'd,
  and OCR runs locally. It is not a continuous screen reader.

## Overlay-rule fit (behaviour only)

- The user initiates clipboard, screen and game-input actions with a manual key press or
  explicit click; none of them is timed, scheduled or looped.
- `Client.txt` reading is passive and local; the app explains what it reads and why.
- Nyxih does not interact with the game client beyond the explicit copy/chat/search hotkeys
  described above, and does not touch game memory or game files.
- Copying/pasting is disclosed and toggleable where applicable; no account passwords or
  game cookies are sent to `services.nyxih.com`.
- This section addresses overlay and input behaviour only. It does not resolve the
  account, website-session or undocumented-endpoint question in the section above.

## What Nyxih never does

- Read game memory, inject into the game process, or modify game files.
- Automate movement, clicks, combat, trading or any repeated gameplay loop.
- Poll the clipboard or capture the screen continuously.
- Ask users to paste or share their `POESESSID`, or store a pasted session file.
- Read any file other than `Client.txt` for game information (settings, logs and caches
  that Nyxih itself writes live in its own data folders).
- Send GGG session cookies to the Nyxih Services backend. The optional trade login keeps
  cookies in Electron's local session and sends them only to the matching GGG host; the
  Services backend may receive your PoE 1 account name read locally when linking, and the
  selected character/profile fields described in `PRIVACY.md`; it does not receive the
  full GGG character list.

## Zone line formats (verified on real logs)

| Game | Line |
| --- | --- |
| PoE 1 | `… [INFO Client 10348] : You have entered Lioneye's Watch.` |
| PoE 2 | `… [INFO Client 14556] [SCENE] Set Source [Ogham Village]` |

PoE 2 emits **zero** `You have entered` lines (0 in 6,977 sampled lines). Its `[SCENE]` values
include noise that must be filtered: `(null)`, `(unknown)`, `Act 1`, `Act 2`, `… Hideout`.

## Residual risk — stated honestly

GGG permits independent executables but does not encourage them, and reserves the right to
change policy or remove access. The overlay/input fit described above is about *behaviour*,
which we control. It is not an endorsement. The largest open risk is API/account access:
GGG now documents Endgame Castles and Currency Exchange, but not the trade website endpoints
or the website-session character paths Nyxih uses instead of the documented OAuth Account
Characters API. GGG's docs say other internal website APIs are unsupported and may be denied,
and new OAuth registrations are closed. The project should treat this as unresolved and ask
GGG before relying on those paths for broad public promotion.

Mitigations outside that open question: open source, no telemetry, explicit user-triggered
actions, disclosed passive log reading, no automated gameplay, and a design that can be
audited.

If GGG's policy or the app's behaviour changes, this file and `PRIVACY.md` must be updated
before release. Users remain responsible for following GGG's Terms of Use and the rules of
any third-party service they use with Nyxih.
