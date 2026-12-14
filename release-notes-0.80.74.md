Nyxih 0.80.74

- Flat one-DOM overlay: all Nyxih surfaces now live in one document, no iframes and no shadow roots.
- Regex palette is stable, draggable, scrollable, and supports large regex libraries.
- Note window close and fast resizing fixed.
- Local price images restore correctly.
- Price/regex activation follows the game/overlay focus model; no vibration or disappearing host.
- Nyxih now checks for updates on every launch and automatically downloads and installs them.
- Existing settings and `%APPDATA%\Nyxih` data are preserved.

## Windows SmartScreen

Nyxih is a new, unsigned application. A code-signing certificate is a paid, identity-verified purchase, so Windows will show the blue **“Windows protected your PC”** SmartScreen dialog on every release until a certificate is added.

To install or run Nyxih:

1. Click **More info**.
2. Click **Run anyway**.

This is expected for a new unsigned app, not a malware warning. Release files are published here on GitHub and their SHA-512 hashes are in `latest.yml`.
