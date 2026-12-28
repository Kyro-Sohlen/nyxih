# War Atlas

**Status:** shipped in Nyxih 1.0.31 (2026-12-21); unreleased follow-up work after 1.0.31
adds in-circle castle numbers, per-node strength rings and live timeline dragging.
The 1.0.31 release adds the map zoom/label
polish, moving rival/attack links, the 7-day hourly timeline, the five-minute live
refresh and automatic account detection. Worker
0.2.0 and D1 migration `0002_war_atlas.sql` are deployed, and the five-minute
Worker cron is live.

## What it is

A standalone Path of Exile 2 window for the **Conquerors of Wraeclast**
endgame map. It reads the public castle data, stores a five-minute history on
the Nyxih Services backend, and presents the latest reading as a clean
node-link tactical map with rankings.

The window opens from the Companion rail between Market and Services (the
folded-map icon). It is a normal native Nyxih window (1280×860 default,
980×700 minimum), not a game-art background.

## Variants

All four Conquerors of Wraeclast variants are collected and selectable from the
**League** dropdown in the window header:

- Softcore — `Conquerors of Wraeclast`
- Hardcore — `HC Conquerors of Wraeclast`
- SSF — `SSF Conquerors of Wraeclast`
- HC SSF — `HC SSF Conquerors of Wraeclast`

## Window

- **Map tab:** node-link castle map, faction counts, summary, search, quick
  filters, map layers and a 7-day hourly timeline. Hovering a castle shows its
  owner, strength, commanders, status and age; selecting it opens its neighbours
  and details. The castle number sits inside its node circle at a fixed screen
  size (the Labels toggle hides it). A ring around each node shows relative
  strength as a partial coloured arc over a full track; node sizes stay readable
  when zooming. Values can still be read in the side panel and hover tooltip.
- **Map layers:** Control, Strength, Commanders, Contested and Capture age.
  Labels can be toggled. Rival links flow; links into an under-attack castle use
  a faster attack animation, and under-attack nodes pulse.
- **Faction cards:** choose a faction to show its frontline report (border
  castles, vulnerability and commanders). Cards also set the map's
  "my faction" highlight.
- **Quick filters:** All, Frontline, Weak <30%, Key castles (bridges or
  articulation points), 100+ commanders, the current situation flags (for
  example Blood Moon / Under attack), and **Mine** once an account is set.
- **Your account:** saved locally in the window and used to draw a gold ring
  around that account's castles. Type a name with or without its `#discriminator`.
  With the **Use my Trade/Services account** tickbox on, the window asks the
  existing Nyxih login for the account and fills it in; the manual name is kept
  for when the tickbox is off. This is a display helper, not a watchlist.
- **Summary:** castles, links, hourly timeline points, unclaimed castle count,
  average strength, commanders and current flags. Faction cards also show
  average strength.
- **Timeline:** one point per hour for the last seven days, built from the
  stored five-minute readings. The latest hour follows the live feed; activity
  can still load older events. Dragging the slider updates the map live instead
  of waiting for release. Hourly snapshots are cached locally; missing hours
  near the selected one are prefetched (up to four in flight) and a non-cached
  drag target is fetched without disabling the slider.
- **Ranking tab:** four views — Owners, Factions, Castles and Activity.
  Rankings are sorted and scrollable; activity supports loading older events.

The window follows the active Nyxih theme and remembers its position and size
through the normal settings store.

## Refresh and alerts policy

- The client fetches when the window opens, on manual Refresh, when the user
  moves the timeline or loads older activity, and on a **five-minute live
  refresh while the window is open and visible**.
- There is no watchlist, browser notification, tray alert or push channel.
  Background alerts were deliberately left out; the live refresh only updates
  the open window.
- A Cloudflare Worker cron runs every five minutes and ingests all four
  variants. The scheduled refresh is backend-only; the window never depends on
  having it open.

## What the public API gives us

The upstream castle endpoint returns each castle's `index`, `block_x`/`block_y`,
`captured`, `faction`, `account`, `relative_strength`, `commanders`,
`adjacent_castle_indices` and `flags`, plus `meta.last_update`. It does not
expose battle history, troop movement paths or attack orders. The hourly
history, unclaimed count, average strength, commander totals and contested
rankings are derived by Nyxih from those fields and the readings it stores. The
moving rival/attack links are a display animation, not an API motion field.

## Backend contract

The Worker serves the same five-minute snapshots to the desktop client. The
client only uses public read routes; the refresh route is admin-only.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/war-atlas` | variants and latest reading summary |
| `GET` | `/war-atlas/:variant` | latest view, recent history/events, counts |
| `GET` | `/war-atlas/:variant/snapshot` | one reading by `id` or `at` |
| `GET` | `/war-atlas/:variant/history` | paginated readings, `limit` / `before` |
| `GET` | `/war-atlas/:variant/events` | paginated captures / flag events |
| `POST` | `/admin/war-atlas/refresh` | admin-only manual ingest (optional `variant`) |

`variant` is `sc`, `hc`, `ssf` or `hc-ssf`. The read routes are public and
uncached; no Nyxih Services identity is needed.

## Data rules

- Upstream is the public PoE 2 castle endpoint under `web.poecdn.com`; it
  supplies the four Conquerors variants. GGG added it to its API Reference on
  2026-12-18 but still makes no guarantee that API endpoints remain available
  indefinitely. The backend validates and normalises every reading defensively.
- A reading keeps the full upstream castle payload for that five-minute slot.
  Captures are derived when an owner/faction changes; flag changes are recorded
  as events too.
- Stored readings are kept during the league. The league-end compact summary
  and raw-history purge policy is still to be decided (see the handoff).
- The map can span missing castle indices; the summary reports those as
  **unclaimed** instead of inventing castles. Hourly history starts from the
  first stored reading, so a full 7-day window fills as readings accumulate.

## Storage

The backend uses two D1 tables added by `migrations/0002_war_atlas.sql`:
`war_snapshots` (one payload per variant per five-minute bucket) and
`war_events` (captures and flag changes). A reading is roughly 20 KB, so four
variants at one reading per five minutes is about 24 MB/day before D1's row
overhead. This comfortably fits the current Workers Free/D1 storage for a
league, subject to actual event volume.

## Verification

- Public desktop suite: **659/659** tests (after the unreleased map/timeline
  follow-up). War Atlas tests cover the core
  derivation/map helpers, hourly history aggregation, account matching, the
  main-process client, and the renderer's live-refresh/account wiring.
- Overlay audit (**129 checks**), data validation (**2 valid / 31 warnings**) and
  the source `SMOKE_OK` run (**91 shots, 0 renderer errors**) include the
  window; it opened through the real Companion rail button. The fixture checks
  passed for Live, auto-detected account, 7 hourly readings, 1 under-attack
  node, 2 attack edges, 6 in-circle numbers inside their dot bounds and 6
  progress rings/tracks. A timeline `input` event (without `change`) moved the
  map to Hour 1 of 7 while the slider stayed enabled.
- A real normal-mode app run with the actual main/preload/renderer, a local D1
  copy and real-shaped SC/HC/SSF/HC SSF data rendered 99 nodes / 198 links and
  71 owner rows, with no renderer errors.
- A live production normal-mode run of the 1.0.31 release rendered 99 nodes /
  198 links for Softcore with 89 labels visible at fit (10 hidden) and all 99
  visible after zooming, 0 label/node overlaps at both zooms, flowing rival
  links, live softcore summary (2 hourly readings, 1 unclaimed, 84% average
  strength, 23,791 commanders), and a manual account highlight of 2 castles with
  the Mine filter. No renderer errors.
- Installed **1.0.31.0** smoke: `SMOKE_OK`, 87 shots, 0 renderer errors, Price
  open 258/58 ms; packaged War Atlas files, main, preload and overlay bundle match source by
  SHA-256. The tests used isolated `--user-data-dir` copies, leaving the real
  profile and Documents untouched.
- Backend service tests cover ingestion, the four variant seeds, history,
  snapshots, events, pagination and admin refresh. Worker 0.2.0 and migration
  `0002` are deployed on 2026-12-20; `/health` and `/meta` report 0.2.0, the
  admin refresh seeded all four variants, and the real desktop app loaded the
  live map (99 castles / 198 links, 71 owner rows) through the new League
  dropdown. The five-minute cron was observed adding the second reading at
  20:50 UTC (with an SC capture event).

## Open items

- Decide the league-end archive summary and when raw snapshots/events are
  purged.
