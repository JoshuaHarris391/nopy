# 14 Design rules and docs

**Status:** built, merged into `ui-uplift` on 23 December 2026, with `fix/small-window-month` right after it. **Wave 4**, branch `feat/uplift-docs`. Ran last, against what was built. Built as written.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. DESIGN.MD agrees with the app | [x] | b47537e |
| 2. Architecture docs read against the code | [x] | 6d793da, 35a38a2, c5021a9 |
| 3. README and the feature note | [x] | 393de62, c7cc30f |
| 4. Words left on screen | [x] | c378fc4, 0fbede6 |
| 5. Code nothing uses, and small things left | [x] | b98048f, 723dd36, c2de625, 165ab7f, bd0a2cf, 99088a6 |
| "Done when" checked line by line | [x] | |
| Hand-over written | [x] | |

## Read first

- [README.md](README.md): the plan log, the open items marked "Spec 14", the shared contracts, and "One name for each thing".
- The hand-over of every spec. They say what was built differently from the plan.
- `src/index.css`, for the tokens as they are, and `src/__tests__/design/styleScan.test.ts`, which enforces the type scale and text colours.

## Problem

DESIGN.MD and the app disagree in several places. Where the app is the one that feels right, the document changes. The packages each updated the docs they touched, and nobody has read any of them from start to end since.

## DESIGN.MD

- **Type.** Lora becomes the official face for headings and the companion. P22 Mackinac and Freight Text are never loaded, so what people have seen and liked is Lora. `--font-title` and `--font-display` name only fonts that load.
- **Scale.** 5.3 lists the real tokens and their sizes, including the 20px title and 13px label it lacked. It says that `styleScan.test.ts` enforces them.
- **Corners.** Containers are sharp, through `--radius-surface`, with the reason and the one-line way to reverse it.
- **Colour.** The text tokens and what each is for. Sage, Bark and Coral are for lines, icons and decoration. New since: `--forest-text`, `--bark-fill`, and `--monitor-*` and `--concern-*`, each with `text`, `fill` and `line`. The contrast table in 4.4 has numbers worked out from the tokens as they are, in both themes, and says how.
- **Layout.** Two widths, 720 and 1000, the gutter, and the shared left edge.
- **Leaves.** Principle VIII notes the one exception, the game shown while a profile is written, and why.
- **Names.** Section 11 gains the glossary from the plan.
- The version and date in the header and footer agree.

## Other docs

- `docs/architecture/*.md`: read each against the code, line by line, and fix what is not true. A claim that cannot be found in the code goes.
- `docs/features/context-workspace.md`: it describes the page as first proposed. Make it a short note on why the page exists and what was decided, with a link to the architecture docs for how it works, or fold it into them and remove it.
- `README.md`: page names, routes, what private mode hides, and the line on where text is sent. How to run the tests, with the setting they need on Node 25 and later (`NODE_OPTIONS=--no-experimental-webstorage`).
- `docs/README.md` links to the plan and the dev log.
- Each spec's status line says what was built and what was left out.

## Words left on screen

- Search for every word in the right-hand column of "One name for each thing", and for "index", "indexed" and "indexing".
- "Show in Finder" is right on a Mac. Elsewhere it says "Show in folder".
- The full view of Recent entries on What nopy reads keeps its heading "Journal Entry Index", because it is word for word what is sent. The raw details of an entry keep their field names. Nothing else may say "index".
- Under the address of a local model, Settings says that the desktop app can only reach a model on this computer.

## Code nothing uses, and small things left

Only what this uplift left behind: `unindexedCount` and `staleCount` in `insightSeries.ts`, the `unindexed` way of updating, `CancellableActionButton`, `useCancellableTask`, the `.btn-cancellable` styles, `toggleSessionPanel`, tokens with no users, and a comment in `ProfileBuildControl.tsx` that names an old section of Settings. Search for others.

- Tests in `indexRun.test.ts` use the `unindexed` way to check failures, stopping and what is saved. Those checks matter: move them to `needed` and keep every expectation.
- `settingsStore`: removing an action must not change what is saved or its version.
- At 800 × 600 with the sidebar open, the month in the header is cut off ("Decemb"). Let the trail give way before the month does.
- Pressing the button that folds or unfolds the sidebar loses keyboard focus. It moves to the button that undoes it.
- Headings and quotes in replies get plain styles beside the ones for lists and tables, as they already have in profiles.
- `backNavigation.test.tsx` and `journalRoutes.test.tsx` look at the page as soon as its address changes. Make them wait for the page, as `listShown` does in `journalList.test.tsx`.

## Settled

- This repository is public. Say how things work now. Do not describe weaknesses that were fixed, or which released versions had them.
- The sentence about privacy under About, and what the README says is sent to a provider, may be made clearer but never broader than what the code does. Check each claim against the code.
- Names in code, store fields and the journal's files keep the words they have.
- No behaviour changes beyond the ones listed here.

## Out of scope

New screenshots for the README, a new version number, a changelog (release-please writes it), and settings that nothing used before this uplift, such as `completeOnboarding`.

## Done when

- A new developer can read DESIGN.MD and find the app agreeing with it.
- Every file, function, route, token and setting named in `docs/architecture`, DESIGN.MD and `README.md` exists. Check it with a search, and give the count in the hand-over.
- None of the old names shows on screen.

## Hand-over

### Choices to check

- **The trail in the header.** Shelf shortens first, then the year. The month never does. At 800px with the sidebar open Shelf shrinks to one letter; its full name is in the tooltip and is read to a screen reader.
- **`width` is now required** on `MainHeader` and `PageBody`. Every page named one, so the older look without it is gone.
- **Other systems.** Everywhere but a Mac the menu says "Show in folder".
- **Words in Settings and in errors** that still said "chat" or "journal sessions" now use the app's own names. The sentence under About also names the insights a profile is written from.
- **The feature note** is kept, as one page on why What nopy reads exists.

### Tests whose expectation changed

- `indexRun`: uses the `needed` way of updating. Every expectation is kept.
- `insightSeries`: the counts nothing showed are gone. The same entries are checked with `needsInsight`.
- `contextStore` and `settingsStore`: go through the actions the app uses.
- `revealEntryFile`: runs as a Mac, Windows and Linux. `quietEditor` accepts either name of the button.
- `backNavigation` and `journalRoutes`: wait for the page. Nothing they check changed.

### Checks

- Whole suite: 663 tests in 90 files, all pass. `tsc -b --noEmit` and `eslint src` report nothing.
- **Names in the docs:** 1110 different names, files, routes, tokens and settings in `docs/architecture`, DESIGN.MD, `README.md` and the feature note were looked up in the code. 1094 were found by the search. The other 16 were read by hand: they are examples, patterns such as `<id>.md`, requests to a local model, colours that must not be used, and files nopy writes in the journal folder. All 115 functions named with brackets exist. No link between the docs is broken. The search shows that a name exists, not that the sentence round it is right; that was done by reading.
- **Contrast** comes from a script that reads `src/index.css`. Two were worked out by hand and agree: Sage text on Parchment 5.35, white on Forest 4.52.
- Looked at in Chromium with invented entries, light and dark, at 1200 x 800, 800 x 600 and 600 x 600: eight pages and an entry. The title and the content share their left edge, and nothing is cut off sideways.

### Not tried

The packaged app, a real provider, a screen reader, Windows and Linux.

### Found and not fixed

- Some sentences in `README.md`, `llm-pipeline.md`, `data-pipeline.md` and `local-llm-integration.md` about what leaves the computer do not match the code word for word. They were left as they are and reported. The director corrected them at the merge, so they now say what the app does.
- DESIGN.MD asks for no pure black and for icon lines of 1.5. Shadows in the dark theme use black, and most icons use 1.8 or 2.
- The card that helps set up a local model says "Model name field". The field is called "Main model".
- At 600px the row of months starts at January, so the chosen month can be out of view.
- Unused since before this uplift, and left: `Tag.tsx`, `getResolvedModelLabel`, `--sunlight`, `archiveSession`, `updateSessionSummary`, `setModelContextWindowOverride`, `completeOnboarding`, and the error `MODEL_NAME_MISMATCH`.
