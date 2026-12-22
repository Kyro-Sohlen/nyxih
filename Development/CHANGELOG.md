# Changelog

- **Verification 1.0.44:** full tests **708/708**, audit129; local NSIS **182,800,141 bytes** installed1.0.44.0; installed smoke `installed-smoke-round3x.out` exit0 SMOKE_OK (Rapid Buy full-title smoke passes; inline status source verified).

## Release 1.0.44 — round 3x: Rapid Buy status inline in the Search line; P2 socketable facts slice

- Rapid Buy refresh/travel/error messages no longer show `.rb-status` as a new
  layout row. `setStatus` stores the message/tone and renders it inline after
  `Search: <league>` (`Search: … · Listings refreshed.`); the live region stays
  hidden and only announces to assistive tech. The list never shifts down
  while the user is rapidly clicking. Success/error tones are inline colors.
- P2 socketable facts slice was **removed after user feedback (round 3x)**: the existing price checker already exposes rune/soul-core stat filters on the item card, and unchecking them is an intentional broader search. A second background equivalence layer duplicated that and was dead code; removed in source after v1.0.44 (no UI effect in the released build).
