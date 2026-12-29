# PoE 1 Atlas tree data — official GGG export

- Source: <https://github.com/grindinggear/atlastree-export>
- Pinned commit: `24bd611b33fb727c0d1264185599fdd973d02d2d`
- Commit: `3.30.0c` (2026-11-18)
- Tree: upstream `data.json`, stored here as `tree.json` (1,119 raw nodes incl. helper rows; 150 points).
- Artwork: upstream `assets/`, 41 files from the same commit.
- Upstream README: `UPSTREAM-README.md`.

## Normalized bundle used by Farming Plans

- `normalized.json` is generated from `tree.json` by
  `node scripts/convert-poe1-atlas.mjs data/poe1/atlas/tree.json data/poe1/atlas/normalized.json`.
  It contains **1,118 nodes, 1,052 symmetric edges**, one root (**29045**, named
  `Atlas Start`), 149 non-allocatable mastery markers and the official **150**
  point budget. GGG's export gives no named subtrees for 3.30, so no league
  wheel labels are invented.
- The same command mirrors the 41 referenced sprite sheets from `assets/` into
  `src/renderer/assets/atlas-art-poe1/`. The normalized bundle keeps the
  sharpest exported zoom level for each sprite group, exact icon-path
  rectangles, group background keys, frame states and both the start-node and
  atlas-background sprite coordinates.

The tree and its sprite sheets must always be updated together from the same
upstream commit. Do not combine these assets with the older local 3.27 export
or with the third-party candidate used during initial investigation.

The standard league tree is stored here. Upstream also publishes `league.json`,
`ruthless.json` and `ruthless-league.json`; these are intentionally not mixed
into the standard tree.
