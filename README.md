<p align="center">
  <img src="Documentation/media/nyxih-banner.png" width="560" alt="Nyxih">
</p>

# Nyxih

**A local-first desktop companion for Path of Exile 1 and Path of Exile 2.**

Nyxih sits above the game and brings price checks, trade search, build viewing, Atlas planning, campaign guidance and timers into one Windows overlay. Free, open source, and private by design.

[**Download for Windows**](https://github.com/Kyro-Sohlen/nyxih/releases/latest) · [Privacy](PRIVACY.md) · [Feature reference](docs/FEATURES.md) · [Changelog](Development/CHANGELOG.md)

## What Nyxih does

- **Price Check** (**Alt+Q**) — copy an item in game and get editable trade filters with live listings. Works for rare, magic and unique gear, gems, bulk items and corrupted uniques. On uniques every rolled stat starts checked at its exact value; unticking a socketed rune recalculates DPS as if the socket were empty. Listings expand into full item cards and open in Trade Search or your browser.
- **Trade Search** — a full market search window with GGG-style listing cards, stat groups (AND / NOT / IF / COUNT / weighted sum), saved searches and folders, Live Search, server sorting and **Rapid Buy**. Price Check and normal listings feed it directly.
- **Builds** (**Alt+B**) — a read-only Path of Building viewer for PoE1 and PoE2. Open local builds or shared planner links, switch presets, compare items, and browse gear, gems, notes and full passive trees.
- **Farming Plans** (**Alt+A**) — official Path of Exile 1 and Path of Exile 2 Atlas trees with their own plans, a Path of Exile 1 / Path of Exile 2 selector, choices, saved strategies, share codes, a public community plans browser with creator descriptions, leagues and likes after you copy a plan, plus a separate Quick Viewer (**Alt+Shift+A**). PoE 2 plans also include Master passives, Waystone and Tablet set-up.
- **Campaign Companion** — area-by-area checklists for both games with optional progress detection from the game's own `Client.txt`, a Stopwatch and timers (**Alt+T**), notes, regex tools and a screen-check OCR tool (**Alt+S**).
- **War Atlas** — a community-powered map of the Conquerors of Wraeclast with castles, factions, rankings and hourly history.
- **Services** *(optional)* — a player listing board for in-game services. Browse without an account; link only if you want to post, request or set availability.
- **Compare & Market Info** — capture two items with **Alt+E** for a side-by-side stat comparison; track currency exchange rates and favourites in Market Info.
- **Quality of life** — a floating lens, click-through controls, themes, rebindable hotkeys, custom chat-command hotkeys, regex builder/palette (**Alt+G**), clipboard helpers, automatic updates and more.

Use **Ctrl+Shift+H** to show or hide the Companion. All shortcuts can be changed in Settings.

## Install on Windows

1. Download **`Nyxih-1.0.1327-setup.exe`** from [Releases](https://github.com/Kyro-Sohlen/nyxih/releases/latest) and run it.
2. A **`Nyxih-1.0.1327-portable.exe`** is on the same release page if you prefer no installation.
3. Installed builds check for updates automatically.

Nyxih is currently **unsigned**, so Windows SmartScreen may show “Windows protected your PC”. Choose **More info → Run anyway** after verifying the download below. Code signing may be added later.

## Privacy and safety

**No telemetry. No ads. No Nyxih account or email required.** [Read the full privacy notice](PRIVACY.md).

- **No game-memory reading, code injection, packet capture or automated gameplay.** Nyxih never modifies game files. Its only passive game input is the local, read-only `Client.txt` log used for guide progress and optional Services presence.
- **Clipboard and screen access happen only when you trigger them.** Price Check reads the item you copied; screen check captures only the rectangle you select and runs OCR locally. There is no continuous screen capture or background OCR.
- **No GGG password is requested or stored.** The optional login opens GGG's own sign-in page; session cookies stay local to GGG hosts.
- **Network requests only serve the feature you use:** GGG's trade/login pages, poe.ninja for bulk prices, wikis for item details, GitHub for updates, optional Nyxih Services and the public build-share links you explicitly paste (pobb.in and SolvedExile only). Automatic Mobalytics, Maxroll and poe.ninja profile/build imports are disabled while permission is pending. No GGG cookies or session are sent to Nyxih Services. Services makes no calls at startup when unlinked.
- **Your data stays on your PC.** Settings, caches, saved searches and progress live under `%APPDATA%\Nyxih`; notes and regexes live under `Documents\Nyxih` (or the library folder you choose). Uninstalling does not delete those folders — remove them yourself if you want a clean slate.

See [PRIVACY.md](PRIVACY.md) for exactly what is stored and sent, and [SECURITY.md](SECURITY.md) to report a security issue privately.

## Verify your download

Releases are built by **GitHub Actions** from the tagged source; current releases also carry GitHub artifact attestations (Sigstore-backed SLSA build provenance). With the [GitHub CLI](https://cli.github.com/) installed, verify a downloaded file:

```powershell
gh attestation verify .\Nyxih-1.0.1327-setup.exe --repo Kyro-Sohlen/nyxih
gh attestation verify .\Nyxih-1.0.1327-portable.exe --repo Kyro-Sohlen/nyxih
```

The attestations cover the installer, portable executable, installer blockmap and `latest.yml`. The installer's SHA-512 digest is also recorded in `latest.yml` on the release page.

## Documentation

- [Full feature reference](docs/FEATURES.md)
- [Builds](docs/BUILDS.md) · [War Atlas](docs/WAR-ATLAS.md) · [Rapid Buy](docs/RAPID-BUY.md) · [Themes](docs/THEMES.md) · [Services](docs/SERVICES.md)
- [Changelog](Development/CHANGELOG.md) — complete release history
- [TOS notes](Documentation/TOS-NOTES.md) · [Notice and credits](NOTICE.md)

Feedback or bugs: [GitHub Issues](https://github.com/Kyro-Sohlen/nyxih/issues) · [Discord](https://discord.gg/CnsBF6vJnN). Supporting Nyxih on [Ko-fi](https://ko-fi.com/nyxih) is optional and unlocks nothing.

## Licence, credits & safety

Nyxih is free software under [GPL-3.0-only](LICENSE). It is an unofficial fan project and is **not affiliated with, endorsed by, or sponsored by Grinding Gear Games**. Path of Exile, Path of Exile 2 and their associated assets belong to GGG; third-party components and attributions are listed in [NOTICE.md](NOTICE.md). See [docs/1.0.0.md](docs/1.0.0.md) and [Documentation/TOS-NOTES.md](Documentation/TOS-NOTES.md) for notices and safety notes, [PRIVACY.md](PRIVACY.md) for data practices, and [SECURITY.md](SECURITY.md) for private vulnerability reporting.

## Status: 1.0.1327

Released 2026-12-30. **Public Plans league filtering and editing your own public listing now work correctly.** The bottom league picker opens and saves, the Public Plans league filter reaches the server, and **Update public listing** pushes your latest saved plan to the same listing without losing its likes. **Services now updates carry spots from real party joins and leaves only:** a full carry hides automatically, and when a spot opens you can Repost the same listing for another hour without recreating it. See the [changelog](Development/CHANGELOG.md) for full release history.
