# 14 Design rules and docs

**Status:** planned. **Wave 4**, branch `feat/uplift-docs`. Runs last, against what was built.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. DESIGN.MD agrees with the app | [ ] | |
| 2. Architecture docs read against the code | [ ] | |
| 3. README and the feature note | [ ] | |
| 4. Words left on screen | [ ] | |
| 5. Code nothing uses | [ ] | |
| "Done when" checked line by line | [ ] | |
| Hand-over written | [ ] | |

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

Filled in by the builder: choices made, checks run, what was not tried, and anything found outside this spec.
