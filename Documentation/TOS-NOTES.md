# ToS notes

Source: <https://www.pathofexile.com/developer/docs/index#policy> (read 2026-12-07;
account, trade and War Atlas endpoint notes updated 2026-12-21).
This page describes how Nyxih currently behaves and how that maps to GGG's
third-party policy. It is a factual project note, not legal advice and not an
endorsement by Grinding Gear Games.

## What GGG actually says

> Ordinarily we only allow the creation of applications that run completely separate from the
> game. … Executable apps that run independently from the game: While not encouraged, these are
> permitted.

> Apps that use information sourced from the screen, the clipboard, or the game's logs **must**
> follow our overlay rules:
> - You may only read this information as long as the user is aware of what you are doing with
>   that data.
> - Reading from the screen or clipboard may only be performed once per manual key press.

> Executable apps that interact with the game or game files … is strictly against our Terms of
> Use (sections 7b, 7c, 7i).

Also mandatory: an identifiable User-Agent on API calls, a visible statement that the tool
is not affiliated with or endorsed by Grinding Gear Games, and use of GGG's documented
resources. New OAuth application registrations are currently closed. Nyxih has no
registered OAuth application or client credentials. Its optional account, market and War
Atlas data paths are described in the next section; several are outside the official API
documentation and remain an open policy question. This file does not claim that GGG has
approved them.

## Account, website and data endpoints (updated 2026-12-21)

- **Optional login.** Nyxih opens GGG's own `pathofexile.com` / `pathofexile2.com` login
  page in a separate window and follows that site's normal sign-in/OAuth redirect. It has
  no registered OAuth client and stores no GGG password. Cookies and session state stay
  in Electron's local profile, are attached only to matching GGG hosts, and are never
  sent to the Nyxih Services backend. Nyxih does not ask users to paste or share a
  `POESESSID`; an old pasted-session file is removed at startup.
- **Characters.** While logged in, optional features read the account's own character
  list through the website endpoints: PoE 1
  `www.pathofexile.com/character-window/get-characters`; PoE 2
  `pathofexile2.com/internal-api/my-account/characters`. The list is held locally. Only
  the selected character fields are sent to Services when linking or posting.
- **Trade and Live Search.** Price Check, Trade Search and Live Search use the trade
  endpoints behind the official trade websites (`www.pathofexile.com/api/trade/...` and
  `/api/trade2/...`, plus the PoE 2 site's live WebSocket). Live Search uses the local
  signed-in website session. Direct trade HTTP requests use the Nyxih User-Agent; the
  embedded pages and Live Search use Electron's normal browser User-Agent.
- **War Atlas.** The desktop window reads `services.nyxih.com`. The Worker fetches the
  public `web.poecdn.com/api/endgame-castles/...` data for each league every five
  minutes, with `User-Agent: Nyxih-Services War Atlas`, and stores the public castle
  payloads and derived history. The window may show your own castles using a locally
  entered or locally detected account name; that name is not sent to the War Atlas
  backend.
- **API policy gap.** GGG's current developer documentation says that only its documented
  resources and Data Exports are supported, that requests for other internal website
  APIs will be denied, and that reverse-engineering undocumented endpoints is against the
  Terms of Use (section 7i). The website character, trade and Conquerors paths above are
  not listed in the current API documentation. That is a real, unresolved compliance
  question, not something this file should hide. The project should ask GGG what is
  acceptable before relying on these paths for public promotion.

## How Nyxih maps to that

| Rule | How Nyxih currently behaves |
| --- | --- |
| User aware of what is read | Settings → About, the README, `PRIVACY.md` and this file state what is read. The `Client.txt` tail and the clipboard/screen actions are described there. |
| One read per manual key press | Clipboard: `Alt+Q` reads it once (and sends one copy shortcut when auto-copy is enabled). Screen: `Alt+S` takes one user-selected snip and OCRs it locally. No periodic screen or clipboard polling. |
| Log reading | `Client.txt` is tailed passively while Nyxih runs: the campaign tracker reads area/level/system lines; the Services log bridge reads AFK/return, area/party join/leave and whisper lines for presence, open-spot sync and incoming-request matching. This is local, read-only, and disabled in the automated smoke run. Services only uploads presence while you are linked. |
| No automated gameplay | No movement, clicks, pathing, combat or game-file edits. No scheduled input loops or auto-retries. Custom hotkeys send only user-triggered one-shot chat commands. |
| Explicit game input | Game input happens only from actions you trigger: the price-check copy shortcut (`Alt+Q`), custom chat-command hotkeys (defaults `/hideout`, `/remaining`, `/played`), Services request/accept/invite/decline commands, Trade Search travel/whisper, and Regex Builder copy (`Ctrl+F`/`Ctrl+V` in the stash search). Each is a user-triggered one-shot action, not a repeating loop. |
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
change policy. The overlay/input fit described above is about *behaviour*, which we
control. It is not an endorsement. The largest open risk is the endpoint/account use:
GGG's current documentation does not list the website character, trade or Conquerors
paths in the section above, and states that requests for undocumented internal website
APIs will be denied. The project should treat that as unresolved and ask GGG before
relying on those paths for public promotion.

Mitigations outside that open question: open source, no telemetry, explicit user-triggered
actions, disclosed passive log reading, no automated gameplay, and a design that can be
audited.

If GGG's policy or the app's behaviour changes, this file and `PRIVACY.md` must be updated
before release. Users remain responsible for following GGG's Terms of Use and the rules of
any third-party service they use with Nyxih.
