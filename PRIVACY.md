# Nyxih privacy notice

**Applies to:** Nyxih 1.0.x for Windows (installed and portable builds). **Last updated:** 2026-12-28

Nyxih is a local-first desktop overlay for Path of Exile 1 and Path of Exile 2. This notice covers what it reads on your PC, what it sends over the network, where data is stored and how to remove it. Third-party sites you open from Nyxih (Grinding Gear Games, poe.ninja, the Path of Exile wikis, GitHub, Discord, Ko-fi) have their own policies.

**In short:** no Nyxih account or email is required; there is no telemetry, analytics, advertising, crash reporting or sale of data; network requests happen only for features you use, plus background trade-metadata/icon preloading and GitHub update checks; Services is optional and links only when you ask; and you can delete local and Services data yourself.

See also: [NOTICE.md](NOTICE.md), [SECURITY.md](SECURITY.md), [docs/1.0.0.md](docs/1.0.0.md), [Documentation/TOS-NOTES.md](Documentation/TOS-NOTES.md), [docs/SERVICES-ONLINE.md](docs/SERVICES-ONLINE.md).

## 1. What Nyxih reads locally

### `Client.txt` (game log)

- Nyxih reads **only** the game's own `logs/Client.txt`; it does not read game memory, process state, network packets or other game files. The path is auto-detected for common Steam and standalone installs and can be changed in Settings; if no path is set, the log is not read.
- While Nyxih runs, a passive watcher (`fs.watch` plus a 2-second size poll) reads recent lines and follows new ones. It feeds campaign progress (areas, character, level, class) and, when Services is linked, presence (AFK/return), accepted-buyer area/party join/leave for open spots, and incoming request whisper matching.
- Reading is local, read-only and sends **no game input**. The raw log is not uploaded; Services receives only the derived profile/presence/request fields in section 3. The campaign **Refresh** action restarts the tail and rereads recent lines.

### Clipboard and screen

- **Price Check (`Alt+Q`):** with the optional auto-copy setting on, Nyxih sends the game one synthetic `Ctrl+C` (only while the game is focused) and reads the clipboard once for the item text; with auto-copy off, it reads a clipboard you filled yourself. With "restore clipboard" on, the previous clipboard text is put back afterwards.
- **Chat, paste and copy actions:** custom hotkeys (default `/hideout`, `/remaining`, `/played`), Services request/accept/invite/decline and Trade Search travel/whisper put the command on the clipboard, send it to the game once and then restore the previous clipboard text. Regex click-to-paste writes the regex to the clipboard and sends `Ctrl+F` / `Ctrl+V`; it leaves the regex on the clipboard. Copy buttons write the copied text to the clipboard. Other clipboard tools on your PC can see clipboard contents.
- **Screen check (`Alt+S`):** the Windows snipping overlay captures only the region you select; it is OCR'd **locally** with the bundled OCR engine. Temporary PNGs are written under `%APPDATA%\Nyxih` and deleted after OCR. Images are not uploaded; there is no continuous screen capture or background OCR.

### Game detection and your files

- Nyxih detects whether a Path of Exile client is running and focused (process image path/command line, window title, `Client.txt` fallback) to place its overlay and gate hotkeys. It does not read window contents.
- Notes and Regex entries are read from your library folder (default `Documents\Nyxih`); settings, saved searches and campaign progress come from `%APPDATA%\Nyxih`. These stay local and are used only to show your own data.

## 2. What is stored on your PC

| Location | Contents |
| --- | --- |
| `%APPDATA%\Nyxih\settings.json` | Settings: window positions, hotkeys, themes, game profile, league, UI state, Services identity fields (display name, character, optional contact fields, level), saved character roster (name, class, level, source, game/league) and the active character selection. |
| `%APPDATA%\Nyxih\cache\` | Local caches: trade item/stat data, icons, on-demand wiki item details (~7 days), price results, icon manifests, rate-limit state. |
| `%APPDATA%\Nyxih\` (other files) | Campaign progress per game, saved trade searches (`trade-searches-native.json`), mini timer state, optional campaign-data overrides under `data\`, and local diagnostic logs (`*.log`). |
| `%APPDATA%\Nyxih\services-token.bin` | Services bearer token, encrypted with Electron `safeStorage` (Windows DPAPI). Never plaintext; if secure storage is unavailable, linking fails. |
| `%APPDATA%\Nyxih` Electron profile | Chromium cache and local browser cookies from the optional GGG login window (section 3). |
| `Documents\Nyxih\Notes\`, `Documents\Nyxih\Regex\` (or configured library path) | Your notes, saved regexes and category list (`.nyxih-categories.json`). You can point the library elsewhere. |
| Install directory | Packaged app, databases and bundled data. Treated as read-only. |

- A stale `trade-session.bin` from an older build (pre-1.0 pasted-session support) is deleted at startup; Nyxih no longer stores a pasted `POESESSID` or trade session file.
- Diagnostic logs are local and not uploaded automatically. They may include item, trade-query or route details and timestamps, so redact them before sharing. Uninstalling Nyxih does not delete `%APPDATA%\Nyxih` or `Documents\Nyxih` (see section 6).

## 3. What is sent, where and when

Nyxih contacts only the services below, over HTTPS (the GGG Live Search socket is WSS). Direct trade API requests carry a Nyxih User-Agent (`Nyxih/1.0.0 ...`). Embedded GGG website pages and Live Search use Electron's normal browser User-Agent because they operate through the signed-in website session. After startup Nyxih preloads GGG trade metadata, league lists and cached item icons in the background so the first search is fast.

| Service | When | What is sent |
| --- | --- | --- |
| GGG (`pathofexile.com`, `pathofexile2.com`, `web.poecdn.com`) | Price Check, Trade Search, Live Search, bulk values, icons, league lists, optional login, account-character features, Services character list, War Atlas public castle data (from the Nyxih Worker) | Item text or manual search terms; trade filters; game/league identifiers; listing IDs; your GGG account's character list when you are logged in and an account-aware feature loads it; the league's public Conquerors castle data for War Atlas; standard request metadata (IP, headers, User-Agent). If logged in, GGG session cookies are attached only to matching GGG hosts. |
| [poe.ninja](https://poe.ninja/) | Bulk price checks and item-family values | The overview request for the game; standard request metadata. |
| [pobb.in](https://pobb.in/) | Only when you import or refresh a pobb.in share link | The public build id; standard request metadata. Uses its documented public raw endpoint and a Nyxih User-Agent with contact URL. |
| [SolvedExile](https://app.solvedexile.com/) | Only when you import or refresh a SolvedExile share link | The public share slug/handle; standard request metadata. |
| [PoE Wiki](https://www.poewiki.net/) / [PoE 2 Wiki](https://www.poe2wiki.net/) | Opening item details for bulk items | The item page title being looked up; standard request metadata. |
| GitHub Releases | Update checks (startup, hourly, manual) | Standard request metadata; download of a newer release when available. |
| Nyxih Services (`services.nyxih.com`; fallback `nyxih-services.kyro-sohlen.workers.dev`) | Opening Services or War Atlas (public reads), or linking/using Services (writes, presence, requests) | See below. |
| External links | Only when you click one | Opens your default browser to that URL (Discord, Ko-fi, GitHub, wikis, exljbris and so on). |

Automatic website imports from Mobalytics, Maxroll and poe.ninja builds/profiles are disabled. Their links are rejected locally without contacting those sites; open those guides in your browser and paste a Path of Building export code if one is available. The existing parser code is retained behind an explicit permission gate.

**GGG login window.** Live Search, travel/whisper, Services identity and some other account-aware features use an optional login. **Login** opens a separate Nyxih window on GGG's own `pathofexile.com` / `pathofexile2.com` login page (restricted to GGG login hosts and Cloudflare challenge pages). Nyxih does not ask for or store your GGG password; the site sets its cookies in Electron's local session on your PC. Those cookies go only to matching GGG hosts, never to Nyxih Services. **Log out** clears GGG cookies and storage.

**GGG account characters (Services identity / Post new / account-aware features).** When you are logged in and an account-aware feature asks for your characters (for example Link identity, the Services character picker or Post new), Nyxih requests your account's characters for PoE 1 and/or PoE 2 from GGG using that local login session. The returned character names, classes, levels, realms/leagues and latest-character marker are held locally and saved in your Services character roster so you can pick one from the dropdown. This is a direct request to GGG; no GGG cookies or character-list response are sent to Nyxih Services. Only the character/level you select (and existing profile fields) are sent to Services when you link/save/use presence, as described below. Without a GGG login, the latest Client.txt level-up or a manually entered character/level can be used instead.

**War Atlas.** The War Atlas window loads public readings and history from Nyxih Services. The Worker fetches the public Conquerors of Wraeclast castle data for each league every five minutes and stores the public payloads and derived history. No GGG account data is needed for War Atlas. If the window's optional account highlight is on, the account name is typed locally or read from the local Trade/Services session for highlighting; it stays local and is not sent to the War Atlas backend. The window sends the selected league and history/snapshot requests to Nyxih Services. War Atlas is a public-data view, not a service listing or player-tracking feature.

**Nyxih Services.**

- Browsing needs no account. An unlinked installation makes no Services calls at startup; opening Services, War Atlas, or Public Plans in Farming Plans loads public endpoints, and seller reviews when you view them.
- **Linking** requires the GGG website sign-in and selected character. It creates a lightweight, self-asserted identity (not GGG-verified) and sends: display name (optional; defaults to your character), character, the GGG account name read locally from the website session, optional contact details (Discord/IGN) and show-level preference. The server normalizes the account name for ban enforcement. The server returns a bearer token stored encrypted on your PC.
- **Listings, requests, reviews and reports** you create send their content and state (game, league, category, title, description, price, details such as target/open spots, and request/review/report text). Character, class and level come from your selected GGG character / saved roster. Reporting also sends the target type and ID, a reason and optional note; the server saves a snapshot of the reported listing/profile/request/review so moderators can review it if the original is later edited or deleted.
- **Moderation records:** moderators can dismiss a report, remove content, send a warning, or ban the Services identity. A warning message is stored against your identity and shown in Nyxih until you acknowledge it. A ban can also store a normalized GGG account name so new Services links using the same name are rejected. Reports record the reporter's Services user ID for abuse handling; reporters are not shown to reported users. Deleting your Services identity removes your own reports and warnings, while snapshots of content you reported or that was reported about you may remain for moderation history.
- **Farming Plans sharing:** Share creates a separate anonymous snapshot behind an unguessable private link; anyone with that link can import the plan, and the local update key remains on your PC. **Share publicly** is an explicit opt-in that lists the snapshot in Public Plans together with your current Services display name: plan name, description, farming category, game patch, allocated nodes/bonuses and the Waystone/Tablet/Master set-up become publicly visible and searchable. Voting requires a linked Services identity and stores one value (up, down or cleared) per identity per plan; creators cannot vote on their own plan. Removing a plan from Public Plans hides it and clears its votes. Deleting your Services identity also removes all your public plan listings and votes. Private link snapshots are anonymous and remain readable by anyone who has the link even after an identity is deleted.
- **Presence:** while linked and in game, a heartbeat about every 60 seconds sends game, league, character, class, level, `inGame`, `afk`, `afkSince` and `accepting`; presence changes, focus/exit, listing changes and link/unlink trigger immediate updates. While linked (and while the game runs for incoming matching), the app polls about every 5 seconds for incoming requests and updates.
- **No GGG cookies or session are sent to Services.** The backend is operated by the project (source private in `Kyro-Sohlen/nyxih-services`) and hosted on Cloudflare, which processes standard request metadata such as IP address and timestamps to run and protect the service. Contract: [docs/SERVICES-ONLINE.md](docs/SERVICES-ONLINE.md), [docs/SERVICES-ARCHITECTURE.md](docs/SERVICES-ARCHITECTURE.md).
- **Moderation access:** the private Nyxih Moderator desktop client authenticates to the Services Worker with its own moderator token. The Worker stores only its SHA-256 hash and records the moderator ID on actions. Your normal Services token does not grant moderator access.
- Services is a listing board only: no payments, escrow, in-app chat or account access. A user click sends at most one game action; polling and log reading send none. **Ko-fi** tips are optional, happen on Ko-fi's site, unlock nothing, and Nyxih never sees payment details.

## 4. Tokens and secrets

- **Services token:** only in `%APPDATA%\Nyxih\services-token.bin`, encrypted with Windows DPAPI via Electron `safeStorage`. Renderers never see it; it is never written to settings, logs or the repository, and is sent only to the Services backend.
- **GGG cookies:** kept in Electron's local profile, attached only to matching GGG hosts, never sent to Services. **Log out** clears them.
- **Pasted `POESESSID`:** no longer supported or stored; any old `trade-session.bin` is removed at startup. Do not post tokens, cookies, `Client.txt` contents or personal data publicly; see [SECURITY.md](SECURITY.md).

## 5. No telemetry, advertising or sale of data

- Nyxih contains no analytics, telemetry, advertising, fingerprinting, crash-reporting or error-upload SDKs, and does not sell or share data for marketing.
- The only unsolicited requests are the GitHub Releases update check (and download when a newer version exists) for installed builds and the startup GGG trade-metadata/icon warm-up; both carry standard request metadata and no personal profile. Ko-fi tips are optional, unlock nothing and are not required for any feature.

## 6. Your control and deletion

- **Unlink this PC** stops presence and removes the local token; the server identity remains until you delete it. **Delete Services data** (irreversible) removes your Services identity, listings, requests and reviews from the server, then unlinks this PC.
- **Log out** clears the local GGG cookies and storage.
- **Local data:** close Nyxih, then delete `%APPDATA%\Nyxih` and, separately, `Documents\Nyxih` (or your configured library folder). Back up anything you want to keep first. Uninstalling does not remove these folders; deleting local data does not delete Services data.
- Third-party data (GGG, poe.ninja, wikis, GitHub, Discord, Ko-fi, Cloudflare) is controlled by those providers under their own policies.

## 7. Changes and questions

This notice describes Nyxih 1.0.x and will be updated in the repository when behaviour changes. Questions or corrections: open an issue at <https://github.com/Kyro-Sohlen/nyxih/issues> or ask in the [Nyxih Discord](https://discord.gg/CnsBF6vJnN). Report security issues privately via [SECURITY.md](SECURITY.md). This notice is informational, not legal advice.
