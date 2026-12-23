# 04 Page frame

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 1**, branch `feat/page-frame`. Built: two widths, tokens, the remembered fold and announced notices. Changed later: notices are in the sidebar while it is open (spec 13), and every page names a width (spec 14).

## Problem

Titles all start at the same place and the content under them starts in four different places, so the page appears to jump. Measured at 1200 × 800, content starts at 265px (month, Context, Index), 331 (Profile, Insights), 350 (entry) and 431 (Settings). Five widths are in use: 560, 720, 760, 1000 and none.

At 800 × 600, the smallest window allowed, headers overflow. The sidebar should fold below 1024px, but `App.tsx:21` opens it again at launch, which also discards the writer's own choice.

Pop-up notices sit in the bottom right corner, over the message box and the Start Session button (`AppShell.tsx`).

## Behaviour

**Two widths**
- `--content-max: 720px` for reading, `--content-wide: 1000px` for tables and cards, `--page-gutter: 44px` (20px on windows under 640px wide).
- `PageBody` in `components/ui/PageBody.tsx` is the scroll area with the centred column inside it. It takes `width`, a scroll ref and `onScroll`, so `useRememberedScroll` keeps working.
- `MainHeader` takes the same `width` and puts its title and buttons inside a column of that width. The bottom rule still runs the full width.
- The title's left edge and the content's left edge match to within 1px, whether or not the page has a scrollbar.
- The back arrow hangs in the gutter to the left of the title, so it never moves the title.
- Titles truncate with an ellipsis on one line. Buttons never shrink or wrap their labels.
- With no `width`, both behave as they do today, so pages can move over one at a time.

**First page to use it:** Insights, at `reading`. The rest follow in wave 3.

**Tokens**, added to `index.css` for both themes
- Sizes, `--radius-surface`, and text colours as listed in the plan. `--sage-text` starts from `#4F6E4F` and `--bark-text` from `#7A6448` in light mode; dark mode can reuse Sage and Bark where they pass.
- `--on-accent` is the text colour on Forest: white in light mode, `#0F1420` in dark. `--on-danger` does the same for the danger button, which fails today with white on coral.
- Every text token reaches 4.5:1 on both Parchment and Warm Cream, in both themes. Sage, Bark and Coral keep their values for lines, icons and decoration.
- `Button` uses the new tokens.

**Sidebar fold**
- The writer's choice is remembered and only the toggle changes it.
- Below 1024px the sidebar starts folded. Opening it there lasts until the window is widened or nopy restarts, and does not change the remembered choice.

**Notices**
- The stack moves to the top right, below the header, no wider than 320px. It covers no button in a header and no input.
- Notices are announced to screen readers: polite for information, assertive for errors.

## Files

Owns `index.css`, `components/ui/MainHeader.tsx`, `BackButton.tsx`, `Button.tsx`, `NotificationCard.tsx`, `PageBody.tsx` (new), `app/AppShell.tsx`, `App.tsx` (the fold effect), `components/insights/InsightsView.tsx` (the frame only), and the fold logic at the top of `sidebar/Sidebar.tsx`. Spec 03 owns the sidebar's footer.

## Tests

- A test reads `index.css` and checks each text token against both backgrounds in both themes. It names the pair and the ratio when it fails.
- Fold the sidebar, restart: still folded. Open nopy in a narrow window: folded, and the remembered choice is unchanged.
- An error notice is announced, and can be dismissed by keyboard.

## Done when

Insights is steady at 800 × 600 and 1720 × 1000, and `docs/architecture/components.md` explains the frame.
