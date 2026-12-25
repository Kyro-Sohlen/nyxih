# Rapid Buy

A compact bulk-buy companion for **Trade Search**. It is deliberately a
small native Nyxih window, not part of the game client and not an automatic
buying bot: every travel or highlight is one explicit user click.

## Flow

1. Run a normal Trade Search (or open an imported search from Price Check /
   Builds). When there are listings, the **Rapid Buy** launcher appears in the
   Listings row.
2. Clicking it opens the compact **Rapid Buy** window and hides the large Trade
   Search window. The compact window lists at most **20 rows**, showing only
   the listing title/name. There are no text action buttons — all controls are
   icons with accessible labels/tooltips.
   Consecutive rows from the same seller are wrapped in one subtle shared frame
   (no text-colour change — name colour still means rarity). The window can be
   freely resized; at narrow widths the name and price hide and only the two
   row action buttons remain, at a still narrower width the header title hides.
3. Row actions:
   - **Travel to Hideout** (compass icon) sends the existing GGG hideout
     request for that listing. After a successful click the icon turns grey
     (`is-visited`) but stays enabled and clickable, so it can be pressed again.
     The compact window stays open; focus returns to the game so the next click
     can be made from the same list. A listing with no hideout token has a
     disabled travel icon. If GGG reports the listing as sold/expired when
     travel is attempted, the **whole row gets a dark matte red background**
     (`is-sold`) with a muted red name/action tint. Its travel icon is then
     disabled (`aria-disabled`) and the click handler also rejects that row,
     so a sold listing cannot be retried or spammed.
   - **Highlight** (pen icon) pastes a stash-search regex generated for that
     specific listing. This is the explicit-click alternative to automating
     the game's search box on arrival.
4. Header icons: **Refresh listings**, **Open in Trade Search**, **Close
   Rapid Buy**.
5. **Refresh** reruns the *same* search internally through the normal Trade
   Search service (normal filter payload or imported query, with the same sort
   where present), takes the first 20 fresh listings and re-renders them. It is
   not just a re-fetch of stale IDs and does not depend on the big window's
   current page.
6. **Open in Trade Search** hides Rapid Buy and shows the full Trade Search
   window again. **Close** hides Rapid Buy and returns focus to the game.

## Highlight regex

`src/renderer/js/rapid-buy-regex.js` is a pure, testable builder loaded by the
compact window.

- It receives the **stats the player actually searched with** (`state.stats`
  from the successful search snapshot, not the possibly dirty filter form).
- For each used stat it first finds listing mods with the same GGG `statId` and
  turns the first concrete mod text into a regex (numbers become a numeric
  wildcard, so a refreshed roll still matches). A stat with duplicate rows is
  not turned into an accidental "both rolls" requirement.
- If a stat is pseudo or otherwise not attached to a mod row, the trade
  template is tested against the listing's tooltip/property text; matching
  terms are used as a fallback.
- If no search-stat term applies, it falls back to the listing's concrete mods
  and then its base/type line.
- **Stash semantics:** Path of Exile treats an unquoted space as logical AND
  and tests each item tooltip line separately. The builder therefore quotes
  each word/token separately and joins them with spaces
  (`"Ambushing" "Corrupted" ...`), so every word must appear on some line
  without requiring a long wrapped phrase to stay on one line. The numeric
  wildcard is `[0-9.()-]+`; it matches a current roll with or without the
  copied range notation, for example `25(21-37)%` and `5(4-6)`. The result is
  kept at or below the 250-character game limit.
- The pen button is present only when a regex exists. Clicking it copies the
  regex, returns focus to the game, sends Ctrl+F then Ctrl+V, and restores
  Nyxih's mouse reactivity. Nothing is sent automatically when travelling.

## Safety / limits

- No automatic travel, purchase, whisper, or highlight on arrival.
- Travel uses the same `searchService.travel` API and session that the normal
  Travel to Hideout button uses; failures (login required, sold/expired) are
  shown in the compact window's status line and never pretend to succeed.
  Sold/expired specifically gets the dark red sold-row state described above
  and disables further travel for that row.
- The row is grey after a successful travel only as a visited cue; it remains
  clickable. It is not disabled.
- Rapid Buy is not persisted as a background task and does not poll. Refresh is
  user-triggered.
- The reused search snapshot may be in-memory only; if the matching search
  session/payload is unavailable, Refresh returns a readable error rather than
  silently searching something else.
