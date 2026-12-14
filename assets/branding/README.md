# Nyxih branding

Master brand assets for the Nyxih desktop app and site.

- `nyxih_logo.png`, `nyxih_logo_512.png`, `nyxih_logo_256.png`, `nyxih_logo_128.png`, `nyxih_logo_64.png` — the gradient N mark on transparent (the 64/128px crops are what the UI and installer consume).
- `nyxih-icon.png` — full-size app icon master.
- `nyxih-banner.png` — NYXIH wordmark for README/site/About.
- `div.png` — blue→green brand gradient; used as the 2px rule under the Companion top bar.
- `restdiv.png` — bottom-fade variation for footers.
- `div_case_*.png`, `div_inactive.png` — severity/state gradient rules (mild, high, strong, critical, resolved, inactive), reserved for status strips.

Build icons with:

```powershell
python scripts/make-icon.py
```

That writes `build/icon.ico`, `build/icon.png`, `build/icon-256.png` and `src/main/assets/tray.ico`.
