# Trade Search, Price Check and the active game profile

## The reports

- Trade Search autocomplete for **`rain of blades`** said **"No item match."**
  even though the in-game PoE2 trade site finds it.
- Price Check on **Uncut Spirit Gem (Level 4)** showed league **Covens** and
  **"NOT PRICED — unsupported-kind: That item kind has no trade market Nyxih
  can read."**
- "PoE 2 should properly use the PoE2 trade website if possible."

## What was actually wrong

The app profile was **manually locked to Path of Exile 1** while Path of Exile 2
was running:

```json
{ "gameProfile": "poe1", "gameProfileAuto": false }
```

`gameWatch` detected PoE2 (`detectedBy: "process"`) but automatic adoption was
off. That made every trade surface use the PoE1 world:

- Trade Search header `PATH OF EXILE`, league **Covens**, PoE1 item list and
  `/api/trade/search/...`. The PoE1 item list has no `Rain of Blades` (it is a
  PoE2 gem), so autocomplete returned no match.
- Price Check used league **Covens** and the PoE1 currency exchange. PoE1 has no
  Uncut Spirit Gem, so the check ended as `unsupported-kind`; all uncut gem
  types/levels failed the same way.

Two product issues made this hard to see and easy to hit:

1. The Trade Search subtitle was hard-coded `Path of Exile` (never changed to
   Path of Exile 2), and the window did **not** follow a profile change while
   open/reused. It only read the profile once at first initialization.
2. The startup smoke check clicked **PoE2 → PoE1** as part of its UI checks and
   never restored the previous profile. Running the installed-build check left
   the profile on manual PoE1. That is how the profile became locked.

## PoE2 already uses the PoE2 trade website

`src/main/trade/game.js` + `query.js`:

- PoE2 search/fetch/exchange APIs: `pathofexile.com/api/trade2/...`
- PoE2 website opened by **Open on site / Open in Trade**:
  `https://pathofexile2.com/trade/...`
- PoE1: `pathofexile.com/api/trade/...` and `pathofexile.com/trade/...`

PoE2 was therefore never being sent to the PoE1 website; the active profile was
just PoE1. Confirm with a live probe: `type: "Rain of Blades"` on
`/api/trade2/search/poe2` in `Conquerors of Wraeclast` returned **973** listings.

## Fixes (0.106.1)

- **Smoke restores the user's profile.** Before its PoE2/PoE1 checks,
  `runSmoke` snapshots `gameProfile`, `gameProfileAuto` and `trade`; before the
  report (and in the failure path) it restores them. In automatic mode it
  restores the currently detected game instead of a stale literal. Report field:
  `profileRestoredOk`.
- **Trade Search follows the profile live.** `search.js` listens to
  `nyxih:state`; a profile change stops Live Search, clears the old game's
  result/filters/league, updates the header (`Path of Exile 1` / `Path of
  Exile 2`) and re-initializes against the new game's filters and league.
- **Other-game hint instead of a dead end.** When autocomplete has no match in
  the active game, it asks the other game's item list. If found, it renders
  `No match in Path of Exile 1. Found in Path of Exile 2:` with the matching
  names and tells the user to switch profile in Settings. The `term, game`
  argument is passed through preload → IPC → `suggestItems`.
- **Price Check explains a game mismatch.** `gameMismatchFor(item, game)` checks
  whether the class belongs to the other game. A PoE2 item checked in the PoE1
  profile now returns:
  *"This looks like a Path of Exile 2 item, but Nyxih is using the Path of
  Exile 1 profile. Switch to Path of Exile 2 in Settings → Game profile (or use
  Automatic detection) to price it."*
  with `gameMismatch: { activeGame, itemGame }`. The generic "no trade market"
  text is no longer shown for this case.
- **Uncut gems under PoE2.** They are currency-family items in PoE2
  (`uncut-skill-gem-N`, `uncut-spirit-gem-N`, `uncut-support-gem-N`) and price
  through the poe.ninja `UncutGems` family / GGG exchange fallback. All **42**
  level variants have PoE2 ids and priced successfully; e.g. Uncut Spirit Gem
  (Level 4) ≈ **7.43 exalted** (poe.ninja).
  - Note: on the item-search side, uncut gems trade in person, not Instant
    Buyout; `status: securable` returns 0. Use **Any** / **In Person** if
    searching listings for them. Price Check uses the currency path and does
    not depend on that.
- **Deterministic smoke helper check.** The pinned task/Helper check now forces
  helper info in smoke so it no longer depends on whether the game is in a town
  (with guide rows) or a map (no rows). This was an unrelated environment-based
  failure exposed while re-running smoke in a map.

## Verification

- `test/trade-game-profile.test.mjs` (4):
  PoE2 autocomplete finds Rain of Blades and uncut gems while PoE1 does not;
  all 42 uncut level ids exist and a representative check prices under PoE2;
  PoE1 profile returns the game-mismatch message and metadata; source wiring
  for the live header/profile switch, other-game hint and smoke restore.
- Startup smoke:
  - reports `profileRestoredOk`, `searchOtherHintOk` and
    `searchProfileSwitchOk` as true;
  - under PoE1, typing `rain of blades` shows *No match in Path of Exile 1.
    Found in Path of Exile 2*;
  - while Trade Search is open, switching the profile to PoE2 updates the
    header to **Path of Exile 2**, loads the PoE2 league, and autocomplete finds
    Rain of Blades and Uncut Spirit Gem (Level 4);
  - the Rain of Blades gem card is then rendered/captured under the PoE2 header
    and league (not the earlier PoE1-mode synthetic frame);
  - switching back to PoE1 restores the PoE1 header; the smoke harness then
    restores the user's real profile/auto setting.
- Live probes used a temporary rate budget: PoE2 `Rain of Blades` item search
  (973), PoE2 uncut searches (in-person listings exist), all 42 uncut currency
  levels priced through poe.ninja.
- **Installed 0.106.1 end-to-end:** Trade Search opened with header `PATH OF
  EXILE 2` and league `Conquerors of Wraeclast`; typing `rain of blades` showed
  the Gems suggestion; selecting it and pressing Search returned **972** live
  listings with the full gem cards. Capture:
  [search-rain-of-blades.png](../Documentation/media/search-rain-of-blades.png).

## Operating note

- Keep **Settings → Automatic game detection** on for normal play; the running
  game then owns the profile.
- A manual profile choice is intentional and persists. The Trade Search header
  and the Price Check league chip show which game is active. To search or price
  the other game, switch profile in Settings (or choose Automatic).
- A startup smoke run no longer changes the saved profile.
