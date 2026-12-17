# Updates and releases

> **Release procedure is now in `docs/QWEN-OPERATIONS-HANDBOOK.md` §6** (version bump, coupled files, release notes checker, CI, asset verification, CHANGELOG record). This file still explains update channels/risks, but the old release steps here are incomplete (no custom notes, verification or handoff record). Current manifest format is in `version.json` and the release workflow in `.github/workflows/release.yml`.

Two kinds of files ship with a release: the campaign guide files and the app
binary. They have different risk profiles; the app binary can update itself,
while campaign guide files come with a release (or a manual user-data override).

## 1. Campaign guide files (bundled with releases)

`version.json` at the repo root is the release manifest. It carries
`latestAppVersion`, download URLs and a `dataVersion` label for reference:

```json
{
  "latestAppVersion": "1.0.0",
  "dataVersion": "1.0-guide-nyxih-7",
  "data": {
    "poe1": "https://raw.githubusercontent.com/Kyro-Sohlen/nyxih/main/data/poe1-campaign.json",
    "poe2": "https://raw.githubusercontent.com/Kyro-Sohlen/nyxih/main/data/poe2-campaign.json"
  }
}
```

Campaign guide files (`data/poe1-campaign.json`, `data/poe2-campaign.json`) are
built into each release under the app's `data/` folder. At load time Nyxih checks
`%APPDATA%\Nyxih\data\` first and falls back to the bundled copy, so an advanced
user can drop a replacement JSON there without touching the app directory. There
is currently **no automatic background download of campaign JSON**; refresh the
app (or replace the override file yourself) to pick up new campaign data.

**League cadence:** curating a new league means editing `data/poe1-campaign.json`
and/or `data/poe2-campaign.json`, bumping `dataVersion`, and shipping it in a
release.

## 2. The app binary (rare, disruptive)

`latestAppVersion` plus `downloads.portable` / `downloads.installer` point at the
latest GitHub release assets. Installed builds use Electron's updater against the
GitHub release (`latest.yml` + installer checksum):

- **On startup (packaged builds):** Nyxih checks for a newer release for up to a few
  seconds. If one is available it downloads it in the background, shows the short
  **Updating Nyxih** splash, then installs and relaunches. If there is no update, or
  the check/download/install fails, the current build starts normally.
- **Hourly:** a later check only reports that an update is available; it does not
  silently install.
- **Settings → Updates:** manual check, download and install/restart controls.
- `electron-updater` verifies the installer against the SHA-512 in `latest.yml`.
  Builds are unsigned (see below), so the checksum is the integrity check.

This replaced the earlier notify-only design in 0.99.4; users who do not want
startup updates can avoid installing newer releases or use the portable build and
check manually.

## Cutting a release

```powershell
# from C:\AI\Projects\Nyxih
npm run validate:data
npm version patch            # or minor / major
git push --follow-tags
```

Pushing a `v*` tag triggers `.github/workflows/release.yml` on windows-latest:

- `npm ci`
- `npm run validate:data`
- `npx electron-builder --win portable nsis --publish never`
- fails if `dist/latest.yml` or the installer blockmap is missing
- attaches `Nyxih-<version>-portable.exe`, `Nyxih-<version>-setup.exe`,
  `Nyxih-<version>-setup.exe.blockmap` and `latest.yml` to the release with generated notes.

**`latest.yml` is mandatory.** The installed app's updater reads it to discover a new
version and verify the installer checksum. A release without it is invisible to existing
installs even when the EXEs are present.

`version.json` is **not** updated by CI — bump `latestAppVersion` and `dataVersion`
in the same commit as the tag, deliberately. Automatic manifest rewrites from CI are
how you ship a version that points at itself.

## Why two channels

- Campaign data errors are recoverable by using the bundled file or removing a
  bad user-data override; they affect only text shown on screen.
- Binary errors are harder to recover from, so startup auto-update keeps the current
  build running if the check/download/install fails, and the bundled fallback copy
  of every JSON file remains available.

## Signing

Builds are unsigned for now: Windows SmartScreen will warn on first run. A code
signing certificate is a paid, identity-bound artifact — out of scope until users
other than the author exist. The workflow disables auto-discovery
(`CSC_IDENTITY_AUTO_DISCOVERY=false`) so CI does not fail looking for one.
