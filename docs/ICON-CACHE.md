# Item icons: dynamic from GGG, cached locally, refreshed when the art changes

Nyxih does **not** bundle item icons. The icon pipeline is:

1. GGG's trade static data (`/api/trade2/data/static`, cached as
   `trade-static-poe2.json`) gives an image path per trade id, e.g.
   `crimson-copper` → `/gen/image/…/SanguarResin.png`.
2. `src/main/trade/icon-store.js` resolves that id to a local PNG when cached,
   or to the CDN URL (`https://web.poecdn.com/…`) while it downloads in the
   background.
3. Downloaded PNGs live in `%APPDATA%\Nyxih\cache\icons\` with a manifest at
   `%APPDATA%\Nyxih\cache\icon-manifest.json`.

## What went wrong in 1.0.0c

GGG kept the trade ids for the renamed Reforging currencies
(`crimson-copper`, `crimson-leather`, `crimson-silver`) but changed their art:
the static image paths became `SanguarResin.png`, `SanguarThread.png` and
`SanguarOil.png`. The icon manifest was keyed by trade id only and assumed an
item's icon never changed for 30 days, so the old Crimson PNGs stayed cached.

## Fix (0.108.7)

- Manifest entries now store both `{ at, image }`, where `image` is GGG's
  source path from static data.
- `isCached()` only reuses the local file when `entry.image === image` and the
  30-day TTL has not expired. A changed image path treats the cached PNG as
  stale: the card falls back to the new CDN URL immediately and the new icon is
  downloaded/overwritten for the next time.
- Legacy entries written before 0.108.7 have no `image`; they are treated as
  stale once, so the Sanguar icons (and any other 1.0.0c art changes) refresh.
  Unchanged icons are re-downloaded lazily/in the background and then stay
  local/offline again.
- `warmIcons()` checks the image path too, so a warm pass does not skip changed
  art.

No icon files or hard-coded icon names live in Nyxih; future GGG renames that
change the image path self-heal. If GGG ever replaces the bytes at the *same*
path, the 30-day TTL still refreshes it; adding an ETag check would shorten
that, but GGG's paths are content-specific today.

## Verification

- `test/icon-cache.test.mjs`: unchanged image path → `nyxih-icon://` local URL;
  `SanguarResin.png` with an old `CrimsonCopper.png` entry → CDN URL and
  `isCached()` false; legacy entry without `image` → stale.
- `scripts/overlay-input-audit.cjs` checks the manifest image field and that
  `resolveIcon`, `resolveIconCached`, `warmIcons` pass the image path.
- Smoke captures (`price-bulk-sanguar-resin`, `price-bulk-sanguar-thread`) show
  the new Sanguar icons after the one-time cache refresh.

![Sanguar Resin, Sanguar Oil and Sanguar Thread with their new icons](../Documentation/media/price-bulk-sanguar-resin.png)
