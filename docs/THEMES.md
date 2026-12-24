# Themes & matte colour customisation

Nyxih 0.110.0 replaces the old pick-any-colour custom theme with **16 premade
matte themes** and a restrained customiser for four roles: **Titles & headings**,
**Body text**, **Buttons** and **Highlights**.

Every theme is built from the same semantic token set, so the Companion, Trade
Search, Services, Compare, Price Check, Regex Builder, Notes, popups and the
overlay host all follow it live. Nothing in the palette is saturated or neon:
even the game-colour family is tuned down to sit calmly beside the chrome.

![Samaritan theme in the Companion](Documentation/media/theme-samaritan.png)

## The 16 themes

Light themes are listed first, then dark. **Weathered Stone** is the default
for fresh installs: cool neutral charcoal, weathered grey stone and muted
old-gold accents, modelled on the in-game market view. `Nyxih Blue` remains available
and anyone who explicitly chose it keeps it. **Samaritan** is the white / charcoal / signal-red reference
theme: paper-white surfaces, ink panels, matte red accents and a dark rail.
Nyxih Blue uses matte blue buttons, the in-game currency tone for highlights and
currency numbers, matte orange warnings (including AFK), green positive/acceptance
actions and red decline/delete/negative actions.

| Theme | ID | Mode | Character | Page · card · button · highlight |
| --- | --- | --- | --- | --- |
| **Samaritan** | `samaritan` | Light | Paper white, charcoal and muted signal red. | `#dfddd8` · `#f4f3ef` · `#212225` · `#9e3a34` |
| **Paper & Ink** | `paper` | Light | Warm ivory paper, umber ink and clay oxblood. | `#e4dfd5` · `#f6f2e9` · `#332d27` · `#8a4a3c` |
| **Porcelain** | `porcelain` | Light | Cool pale grey, slate ink and dusty navy. | `#dde0e3` · `#f3f5f6` · `#263038` · `#4b6577` |
| **Sage** | `sage` | Light | Pale stone green, moss ink and olive accent. | `#dde1d8` · `#f3f5ef` · `#2c3525` · `#5f7448` |
| **Frost** | `frost` | Light | Icy grey-white, charcoal blue and muted teal. | `#dde2e6` · `#f2f5f7` · `#23333b` · `#426b7a` |
| **Weathered Stone** | `weathered` | Dark | Cool charcoal, weathered grey stone and muted old-gold. | `#07090a` · `#0e0f10` · `#232628` · `#b4a56c` |
| **Nyxih Blue** | `blue` | Dark | Deep slate blue with matte blue buttons and currency-toned highlights. | `#07080a` · `#101318` · `#476c90` · `#a99c80` |
| **Graphite** | `graphite` | Dark | Neutral charcoal layers and muted silver. | `#0d0f10` · `#181b1e` · `#8d989f` · `#aab4bc` |
| **Noir** | `noir` | Dark | Near-black monochrome, bone text, quiet silver. | `#080808` · `#121212` · `#a8a49b` · `#b8b4ab` |
| **Warm Brass** | `brass` | Dark | Espresso charcoal, antique brass and cream. | `#090806` · `#13110d` · `#a38a5c` · `#b49a6a` |
| **Wraeclast** | `wraeclast` | Dark | Soot and leather, old gold and blood red. | `#080807` · `#141412` · `#6f624a` · `#9a8a63` |
| **Amethyst** | `amethyst` | Dark | Dusty violet dusk with a muted lilac accent. | `#08070b` · `#13101a` · `#9583b8` · `#a391c7` |
| **Ember** | `ember` | Dark | Warm charcoal, burnt rust and bone. | `#0b0908` · `#171311` · `#9c5d44` · `#b97357` |
| **Forest** | `forest` | Dark | Deep green-black, moss and ivory. | `#070a08` · `#101611` · `#7d936b` · `#8ba179` |
| **Copper** | `copper` | Dark | Dark umber, matte copper and cream. | `#0a0807` · `#16120f` · `#8b5e46` · `#b58568` |
| **Wine** | `wine` | Dark | Oxblood dusk, dusty rose and bone. | `#0a0708` · `#171013` · `#8f5f68` · `#ad7d85` |

Light themes keep the rail dark in every case, so the N mark, rail icons,
Discord mark and white Ko-fi cup stay readable and the chrome matches the
dark-chrome / paper-page look of the reference artwork.

Weathered Stone's palette comes from the in-game market references: deeply
neutral background `#07090a`, cool charcoal panels `#0e0f10` and elevated
panels `#181a1c`, neutral stone-grey body text `#a9acad`, muted old-gold
headings `#cfc6a5`, stone-grey secondary text `#878b8d`, faint text `#666a6c`
and accent `#b4a56c`. Primary buttons are charcoal `#232628` with `#d1c8a8`
labels, `#474b4d` borders (muted gold `#8d7c52` on the strong edge), a neutral
top sheen and an inset bevel. Base/strong borders are `#292c2e`/`#4e5355`; the
shell gradients and glow layers use neutral stone `#788387`/`#454b4d`.
Surfaces and text stay cool neutral grey; only the muted old-gold headings
and small accent lines carry visible colour.
The extra `--button-image` and `--button-shadow` token layers are `none` on
other themes, so their buttons keep the original flat matte styling.

Dark themes and the fixed GGG trade cards use the in-game rarity palette: magic
`#7996fc`, rare `#fcdf54`, unique `#ee6815` and currency `#a99c80`. Currency
amounts and labels use the currency tone throughout; compact Price Check rows
use GGG-style short currency text (e.g. `5 Divine`), while the wider detail
cards keep their coin icons.

## Appearance in Settings

**Settings → Appearance** is a single collapsed row by default, showing the
current theme chip and "16 premade matte themes · optional colour controls".
Clicking it opens the full section: *Light & paper* and *Dark & ink* groups of
16 swatch cards, plus the optional colour controls. It starts collapsed every
time Settings is opened, stays open while you pick a theme (the in-place
re-render keeps its open state), and can be closed again by clicking the
summary. Leaving Settings resets it to collapsed.

Inside the open Appearance section, the **Customise colours** panel is a second
disclosure with one row for each role. It starts collapsed when no role
overrides are stored, so the theme menu stays compact for people who just want
a premade theme; it opens automatically when the saved settings contain role
overrides.

| Role | Controls |
| --- | --- |
| **Titles & headings** | Window titles, card headings and page titles (`--title`). |
| **Body text** | Paragraphs, labels and values (`--text`); muted and faint text are re-derived from the chosen ink so the hierarchy stays coherent. |
| **Buttons** | Action buttons and selected controls (`--button-*`); button text flips between light and dark ink automatically for contrast. |
| **Highlights** | Accent labels, links, focus rings, active rail icons, selection and shell glow (`--highlight*` / `--brass*`). |

Each role has the same controls:

- **Theme default** swatch — clears that role back to the theme.
- **16 matte swatches** — a mode-specific palette (deep inks for light themes,
  desaturated lights for dark themes). Only these palette colours are accepted;
  colours from the other mode's palette are ignored by the settings store.
- **Intensity** (0–100) — blends the selected colour toward the theme's default
  role colour: `result = mix(themeDefault, paletteColour, intensity / 100)`.
  At 0 the result is the theme default; at 100 it is the chosen palette colour.
- **Reset** — per role; **Reset all** clears every role override.

Click the selected swatch again, or its Reset button, to return that role to the
theme default. Switching themes resets all four role overrides, because the
palettes are mode-specific. **Reset all** clears every role and collapses the
panel again. Click the **Customise colours** row to open or close it at any
time.

Live preview is immediate: the Settings view resolves the same theme variables
locally while a slider is dragged, and the saved state broadcasts to every
window. Theme-card switches re-render the card grid and the palette rows for the
new mode.

![Settings with Appearance collapsed by default](Documentation/media/theme-appearance-closed.png)

![Appearance opened with the theme menu and the collapsed Customise colours row](Documentation/media/theme-themes.png)

![Appearance with the customiser open on Samaritan](Documentation/media/theme-settings.png)

![Themes in the Companion](Documentation/media/theme-gallery.png)

Light themes are tokenised across every window, not just the Companion:
[Trade Search on Samaritan](Documentation/media/theme-search.png) ·
[Services on Samaritan](Documentation/media/theme-services.png) ·
[Price Check on Samaritan](Documentation/media/theme-price.png).

## Migration

Stored settings are migrated on load:

| Stored value | Migrates to |
| --- | --- |
| `theme: "custom"` (old colour wheel) | `blue` (Nyxih Blue) |
| `theme: "light"` / `"ivory"` (retired old light) | `samaritan` |
| `theme: "brass"` / `"wraeclast"` / `"amethyst"` / `"graphite"` | kept |
| `customColor` | removed; ignored from old files |
| Old/invalid `themeRoles` | dropped unless valid for the active theme's palette |

The old native colour picker, hex readout and Custom colour tile are gone.
`DEFAULTS.ui` now stores `theme` and a sparse `themeRoles` object (each entry is
`{ color, intensity }`). Because role keys are sparse, an empty object clears
all overrides; switching `ui.theme` without supplying `themeRoles` clears them
at the settings-store level too.

## How it is built

- **`src/shared/themes.js`** is the single source of truth. It holds the 16
  theme specs, the two 16-colour matte palettes, the four roles, the color-mix
  and contrast helpers, legacy migration, validation and `resolveTheme()`.
  It is CommonJS for main/tests, a classic script (`window.NyxihThemes`) for the
  Settings view, and is loaded by `index.html` and `overlay-host.html`.
- **`snapshot()` in `src/main/main.js`** resolves the stored theme and role
  overrides into `state.theme` (`{ id, mode, vars, roles, overrides, ... }`).
  The preload is sandboxed, so it reads `state.theme` instead of requiring the
  shared module.
- **`src/preload/preload.js`** writes every resolved token onto
  `<html>` as inline custom properties, sets `data-theme`, `data-mode` and
  `color-scheme`, and toggles `theme-<id>`, `theme-light` / `theme-dark` on the
  body.
- **`src/main/settings.js`** validates theme ids, role colors and intensity,
  migrates legacy selections, strips `customColor`, and clears role overrides
  when the theme changes without a new role payload.
- **`src/main/main.js`** uses the resolved `--bg` for native window backing
  colours (`applyNativeThemeBackgrounds`), so popups do not flash the wrong
  base colour.
- **Panel edges:** opaque panels (Companion, Price Check, timer, Search,
  Services, Market, Regex Builder/Palette, Favourites) use square outer edges
  on their outer shell (`border-radius: 0`). Their window backing is
  rectangular, so a rounded CSS shell exposed a second corner/backing halo; a
  native rounded window region fixed that but drew dark borders on Windows.
  Square outer edges give one clean edge with no duplicates. Transparent
  windows (Compare, tasks, lens, live popup, incoming request) keep their
  rounded shells. Only the lens keeps an intentional native circular region.
- **`src/renderer/js/overlay-host.js`** copies the resolved variables and theme
  classes onto each `.nyxih-body` because the generated overlay CSS scopes
  fallback tokens onto its hosts. Overlay bundles are rebuilt whenever shared
  CSS changes (`npm run build:overlay`).
- **`src/renderer/styles/tokens.css`** carries the Nyxih Blue fallback tokens,
  semantic roles (`--title`, `--text`, `--button-*`, `--highlight*`),
  interaction overlays (`--hover-*`, `--well-bg`, `--track-bg`), rail tokens,
  overlay/menu/slider tokens and the PoE game-colour family (`--poe-*`).
  All themed surfaces consume those tokens instead of dark-only literals.
- **`price.js` / `search.js`** emit `var(--poe-mod-*)` for item mod line colours
  rather than inline hex, so the PoE palette follows light and dark themes.

### Contrast and readability

All 16 themes are checked in `test/theme.test.mjs`: body text and titles are at
least 7:1 on their card surface, muted text at least 4.5:1, button labels at
least 4.5:1, rail text at least 7:1 and highlighted accents at least 4.2:1.
Light themes' faint hint text is at least 4.5:1. PoE mod/tier colours get a
deepened light-mode family so item cards remain readable on paper, while dark
themes keep the familiar item hues slightly muted.

The test also enforces that every palette colour and role default is matte
(HSL saturation capped), that legacy ids migrate, that role colours must belong
to the active mode's palette, and that the Settings view still renders exactly
16 theme cards, four role rows and no colour picker.

## Verification

- `test/theme.test.mjs` — catalogue, contrast, role mixing/validation, Settings
  markup, migration and source contracts.
- `test/theme-settings.test.mjs` — settings-store migration, role validation,
  theme-switch clearing and persistence.
- `test/theme.test.mjs` also pins the opaque square outer shells, the
  transparent rounded shells (Compare/tasks) and the absence of non-lens native
  window regions.
- Source smoke — all themes applied in the Companion, tasks window and regex
  palette; Compare inheritance; role overrides; Settings theme-card click,
  collapsed-by-default Appearance, opening it, theme pick keeping it open,
  collapsed-by-default customiser, open summary, title swatch, Reset all (which
  collapses the customiser) and back to blue; captures for every theme, the
  closed Appearance row, the opened theme menu and an expanded customised
  Samaritan shot.
- Existing search/price/settings checks continue to cover the themed surfaces.

## Notes on assets

- The N mark and Ko-fi cup remain white/bright on the always-dark rail and
  brand wells.
- The blue→green `div.png` Nyxih brand divider is used unchanged in every
  theme, including the light ones. There is no grey/invert filter.
- The About wordmark and Ko-fi banner are intentionally dark brand plates; they
  sit on a dark inset in the About card rather than being inverted.
- The lens is a deliberate dark game control; its teal ring is the one
  intentionally non-theme colour in the chrome.
