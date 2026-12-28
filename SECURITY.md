# Security policy

**Applies to:** Nyxih 1.0.x for Windows and the public repository <https://github.com/Kyro-Sohlen/nyxih>. **Last updated:** 2026-12-17

Nyxih is a volunteer-run, open-source fan project. Security reports are welcome, and we will handle them on a best-effort basis. There is no bug bounty, no payment and no guaranteed response time.

## Supported versions

| Version | Supported |
| --- | --- |
| 1.0.x (latest 1.0 release) | Yes — fixes are made on the latest release. |
| 0.x / pre-1.0 (including releases named Sarn) | No. Please upgrade to the latest 1.0.x build. |

Only builds downloaded from the official [GitHub Releases page](https://github.com/Kyro-Sohlen/nyxih/releases) are supported. The project does not maintain multiple release lines or offer an LTS branch.

## Reporting a vulnerability

**Please report vulnerabilities privately** through GitHub Security Advisories: **<https://github.com/Kyro-Sohlen/nyxih/security/advisories/new>**

Do **not** open a public issue, discussion or Discord post containing exploit details, proof-of-concept payloads or affected-user data. If you are unsure whether something is sensitive, report it privately first.

Please include: the Nyxih version and build type (installed/portable) and Windows version; the affected component (Price Check, Trade Search, Services, updater, login window, overlay/hotkeys, etc.); the impact; reproduction steps or a minimal proof of concept; relevant logs or screenshots **with secrets and personal data removed**; and whether you want to be credited.

### What not to include

- Services tokens (`services-token.bin`), GGG session cookies or any `POESESSID`, Discord or GitHub credentials;
- the contents of your `Client.txt`, `%APPDATA%\Nyxih` files, item/account data or other people's personal data;
- publicly identifying information you do not want published.

If you accidentally share a secret, clear it promptly: use **Delete Services data** or **Unlink this PC** in Services, **Log out** in Trade Search, and clear the clipboard if needed. Deleting your Services identity invalidates its token.

### What to expect

- This is a best-effort, volunteer project: we aim to acknowledge valid reports, confirm the issue and coordinate a fix and disclosure, but we cannot promise a specific response time or fix deadline.
- There is **no bug bounty** or payment program. We are happy to credit reporters in the advisory or release notes if requested.
- Please allow reasonable time for a fix before public disclosure and coordinate the timing with us through the advisory. We will not ask you to hide a confirmed issue indefinitely.
- Reports about third-party components (Electron, Chromium, npm packages, GGG services, poe.ninja, wikis, Cloudflare) should go to their maintainers; we will still update affected dependencies where practical.

## Scope

**In scope:** the Nyxih desktop app for Windows (installed and portable); the public repository, build/release workflow and `latest.yml`; Nyxih Services at `https://services.nyxih.com` (and its documented fallback host); the GGG login window, IPC/preload boundary, CSP, external-link handling and Services token storage.

**Out of scope:** Path of Exile and GGG websites/APIs; poe.ninja, PoE Wiki / PoE 2 Wiki, GitHub, Discord, Ko-fi, Cloudflare and other third-party services; game-policy or Terms-of-Service questions (see [Documentation/TOS-NOTES.md](Documentation/TOS-NOTES.md)), bans and in-game disputes; social engineering, phishing, physical access or attacks requiring an already compromised machine or administrator account; denial of service, spam, automated scraping or rate-limit bypasses; moderation/community behaviour (use the in-app report action or contact the project); and vulnerabilities only present in unsupported 0.x builds.

## Security design (summary)

- **Electron 45:** renderer windows use `sandbox: true`, `contextIsolation: true` and `nodeIntegration: false`. Renderers reach the main process only through a preload allowlist (`window.nyxih`) and have no direct Node.js or filesystem access.
- **Content Security Policy:** renderer pages use strict policies with `default-src 'none'` and `connect-src 'none'` (the local update splash and overlay host have narrow exceptions); scripts are self-hosted and image sources are limited to local assets/data, `nyxih-icon:` and HTTPS image URLs for item icons.
- **External links:** renderer links open only on a user click, only over `https://`, through the main-process `openExternal` gate; tray support links are fixed project URLs. Popups and arbitrary navigation are blocked. The GGG login window is sandboxed, has no preload, denies popups and permissions, and is restricted to GGG login hosts and Cloudflare challenge pages.
- **Secrets:** the Services bearer token is encrypted at rest with Electron `safeStorage` (Windows DPAPI) and never exposed to renderers or logs. GGG cookies live only in the local Electron session and are sent only to matching GGG hosts, never to Nyxih Services. No secrets are committed to the repository.
- **Network:** services are contacted over HTTPS/WSS only; trade and economy requests carry a Nyxih User-Agent and are rate-limited; outside the startup GGG metadata/icon warm-up and GitHub update checks, services are contacted only when the relevant feature is used.
- **Updates and release integrity:** release assets come from GitHub Releases. Installed builds use `electron-updater` with the release's `latest.yml`, which carries SHA-512 hashes. Verify the installer's SHA-512 against `latest.yml` or the release page. Builds are **unsigned** — Windows SmartScreen warnings are expected, as explained in the [README](README.md). There is no code-signing certificate yet.
- **No registered GGG OAuth API client and no password handling:** Nyxih has no OAuth client credentials and does not call GGG's documented OAuth account API. The optional website sign-in happens on GGG's own page and keeps the session local; Nyxih never asks for your GGG password. See [Documentation/TOS-NOTES.md](Documentation/TOS-NOTES.md) for the website-session endpoints still outside GGG's API Reference.

Nyxih has not undergone a formal third-party security audit or certification and is provided without warranty. This policy describes the current design and reporting process; it is not a guarantee that the software is free of vulnerabilities and is not legal advice. For data handling see [PRIVACY.md](PRIVACY.md); for third-party licences and attributions see [NOTICE.md](NOTICE.md).

## Non-security issues

- Bugs, feature requests and data corrections: <https://github.com/Kyro-Sohlen/nyxih/issues>
- General help and feedback: [Nyxih Discord](https://discord.gg/CnsBF6vJnN)
- Privacy questions and data controls: [PRIVACY.md](PRIVACY.md)
- How Nyxih maps to GGG's third-party policy: [Documentation/TOS-NOTES.md](Documentation/TOS-NOTES.md)
