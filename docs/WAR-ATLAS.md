# War Atlas

**Status:** client installed in the local 1.0.30.0 build (2026-12-20). The
Worker/D1 migration has **not** been deployed, so the live map still needs that
backend step.

## What it is

A standalone Path of Exile 2 window for the **Conquerors of Wraeclast**
endgame map. It reads the public castle data, stores a five-minute history on
the Nyxih Services backend, and presents the latest reading as a clean
node-link tactical map with rankings.

The window opens from the Companion rail between Market and Services (the
folded-map icon). It is a normal native Nyxih window (1280×860 default,
980×700 minimum), not a game-art background.

## Variants

All four Conquerors of Wraeclast variants are collected and selectable:

- Softcore — `Conquerors of Wraeclast`
- Hardcore — `HC Conquerors of Wraeclast`
- SSF — `SSF Conquerors of Wraeclast`
- HC SSF — `HC SSF Conquerors of Wraeclast`

## Window

- **Map tab:** node-link castle map, faction counts, summary, search, quick
  filters, map layers and a five-minute timeline. Hovering a castle shows its
  owner, strength, commanders, status and age; selecting it opens its neighbours
  and details.
- **Map layers:** Control, Strength, Commanders, Contested and Capture age.
  Labels can be toggled.
- **Faction cards:** choose a faction to show its frontline report (border
  castles, vulnerability and commanders). Cards also set the map's
  "my faction" highlight.
- **Quick filters:** All, Frontline, Weak <30%, Key castles (bridges or
  articulation points), 100+ commanders, and the current situation flags
  (for example Blood Moon / Under attack).
- **Your account:** saved locally in the window and used to draw a gold ring
  around that account's castles. It is a display helper, not a watchlist.
- **Timeline:** move back through stored readings, or load older history. The
  latest reading is the only one fetched on open unless the user asks for
  history.
- **Ranking tab:** four views — Owners, Factions, Castles and Activity.
  Rankings are sorted and scrollable; activity supports loading older events.

The window follows the active Nyxih theme and remembers its position and size
through the normal settings store.

## Refresh and alerts policy

- The client fetches **only when the window opens, on manual Refresh, or when
  the user moves the timeline / loads older history or activity**.
- There is no timer, polling loop, watchlist, browser notification, tray alert
  or push channel. Background alerts were deliberately left out to keep this
  cheap and quiet.
- A Cloudflare Worker cron runs every five minutes and ingests all four
  variants. The scheduled refresh is backend-only; the window never depends on
  having it open.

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
  currently supplies the four Conquerors variants and is not documented as a
  stable API. The backend validates and normalises every reading defensively.
- A reading keeps the full upstream castle payload for that five-minute slot.
  Captures are derived when an owner/faction changes; flag changes are recorded
  as events too.
- Stored readings are kept during the league. The league-end compact summary
  and raw-history purge policy is still to be decided (see the handoff).
- The map can span missing castle indices; the summary reports the current
  not-reported count separately instead of inventing castles.

## Storage

The backend uses two D1 tables added by `migrations/0002_war_atlas.sql`:
`war_snapshots` (one payload per variant per five-minute bucket) and
`war_events` (captures and flag changes). A reading is roughly 20 KB, so four
variants at one reading per five minutes is about 24 MB/day before D1's row
overhead. This comfortably fits the current Workers Free/D1 storage for a
league, subject to actual event volume.

## Verification

- Public desktop suite: 640/640 tests. War Atlas tests cover the core
  derivation/map helpers, the main-process client, and the renderer window
  wiring/no-polling contract.
- Overlay audit, data validation and the source `SMOKE_OK` run include the new
  window; the smoke run opened it through the real Companion rail button.
- A real normal-mode app run with the actual main/preload/renderer, a local D1
  copy and real-shaped SC/HC/SSF/HC SSF data rendered 99 nodes / 198 links and
  71 owner rows, with no renderer errors.
- Backend service tests cover ingestion, the four variant seeds, history,
  snapshots, events, pagination and admin refresh. The Worker and migration are
  still undeployed.

## Open items

- Deploy migration `0002` and the Worker (requires explicit approval).
- Decide whether War Atlas ships as part of 1.0.30 or a later version.
- Decide the league-end archive summary and when raw snapshots/events are
  purged.
- The 1.0.30.0 client is already installed; verify the live map once the backend
  is deployed.
