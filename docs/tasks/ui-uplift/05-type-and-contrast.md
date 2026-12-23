# 05 Type and contrast

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 2**, branch `feat/type-and-contrast`. Runs after wave 1 because it touches most component files. Built as written. The exceptions are listed in `styleScan.test.ts`.

## Problem

Components use 21 different font sizes where DESIGN.MD describes one scale. DESIGN.MD also requires WCAG AA, and common pairings miss it: chat times in Stone at 1.53, Sage text at 3.52, Bark text at 4.2, white on Forest in dark mode at 3.08, white on Coral, and the safety marker colours in dark mode at 2.2 to 3.1.

Icons sit in empty states, and containers are rounded, both against DESIGN.MD.

## Behaviour

**Sizes.** Every literal `fontSize` in `src/components` becomes a token:

| Today | Becomes |
|---|---|
| 8 to 12 | `--text-meta` |
| 12.5 to 13.5 | `--text-label` |
| 14 to 15 | `--text-ui` |
| 15.5 to 18 in a table or control | `--text-ui` |
| 15.5 to 18 in prose or a heading | `--text-body` |
| 20, both the page title and section headings | `--text-title` |
| 20 in companion messages | `--text-body` |
| 25, 26 | `--text-h2` |
| 32 | `--text-h1` |
| 44 | `--text-display` |

Two exceptions keep numbers: the writer's own text sizes in the editor, and SVG chart text, which uses 12 or 11 where 12 does not fit. The profile's inline markdown styles follow the table too.

**Colours.** Text in Sage, Bark, Coral or Gentle Green uses the matching text token. Stone is never a text colour. Forest as text, such as a hovered link, is 4.23 on Parchment, so add `--forest-text` for it. The mood number beside the dots uses a readable colour too. Icons, lines and dots keep the original tokens. Text on Forest uses `--on-accent`, including the filled theme chips and any button not built from `Button`. The safety marker colours become tokens with a dark value.

**Corners.** Cards, panels, dialogs, notices and banners use `--radius-surface`. Things a person presses or types into keep their rounding. Dots and avatars stay round. Something that is both a card and a link, such as an entry card, counts as a card.

**Empty states.** `EmptyState` loses its icon. A title, a sentence and an optional action.

This is a sweep: no layout, copy or behaviour changes beyond these. Comments that still say notices sit at the bottom right are corrected on the way.

## Files

Any file in `src/components` for these properties only, plus `index.css` for the marker tokens and `ui/EmptyState.tsx`.

## Tests

- Extend the contrast test from spec 04 to the marker tokens and the date picker's selected day.
- One test scans `src/components` and fails with file and line when a literal `fontSize` number, `color: 'var(--stone)'` on text, or `color: 'white'` returns. It lists its few allowed exceptions with the reason for each.

## Done when

The scan is clean, both themes look right at 1200 × 800 and 800 × 600, and nothing overlaps because text grew.
