# 08 Journal list and cards

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 3**, branch `feat/journal-list`. Built as written, with tags, summaries and details hidden in private mode.

## Problem

The Index is a list of the journal's entries, filed under Understand and hidden by private mode, which takes away the only search nopy has. At 1200px its dates wrap onto two or three lines and five rows fill the page. At 800px the Tags column is cut off. Rows open only with a mouse, because the click sits on the table row (`IndexView.tsx:210`).

## Behaviour

**Where it lives**
- The page is called "All entries", at `/journal/list`. `/index` redirects there.
- It belongs to the journal: it works in private mode, and the sidebar shows Journal as active.
- The month page and the shelf get a "Search" button that opens it with the cursor in the search box. Headers hold two buttons, Search and New Entry. Sync becomes a small icon button with a tooltip and a spoken result.

**The table**, in a `wide` frame
- Dates are on one line without the year. A year row divides the list when more than one year is showing.
- The title is a real link, reachable by keyboard. Clicking elsewhere on the row still opens the entry.
- Columns are Date, Title, Mood, Tags, Summary. Markers move into the row's detail.
- Columns follow the space there is: Summary goes first, then Tags. Date, Title and Mood always show, and nothing is cut off at 800 × 600.
- Tags show on one line, with "+2" for the rest.
- About eight rows fit at 1200 × 800.
- The expand button says what it does, such as "Show details for Morning walk".
- An untitled entry shows the start of its text, since its date is already in the row.
- In private mode Tags, Summary, markers and detail are hidden.
- The update button leaves this page. It lives on Insights (spec 12).
- Coming Back finds search, filters, open row and scroll as they were, as today.

**Entry cards**
- Sharp corners through `--radius-surface`.
- The preview shows plain words rather than raw markdown: no `#`, `**`, link addresses or list marks.
- The month page and shelf use the `wide` frame, with the breadcrumb and the cards sharing a left edge.

## Files

Owns `components/index/*`, `components/journal/books/*`, `components/journal/EntryCard.tsx`, `App.tsx` (routes), `utils/plainText.ts` (new), and the two labels for this page in `services/routeLabels.ts`. The sidebar is spec 13. The editor's return path is spec 09.

## Tests

- In private mode, search the journal and open a result.
- Reach an entry's link by keyboard and open it, then go Back: the search is still there.
- Old `/index` links land on the list.
- Two years of entries show two dividers; choosing one year shows none.
- A markdown entry's card reads as plain words.

## Done when

The table reads well at 800 × 600, 1200 × 800 and 1720 × 1000.

## Progress

| Part | State |
|---|---|
| Plain-word previews on cards | Done |
| Month page and shelf in the wide frame, Search button, Sync icon | Done |
| All entries at `/journal/list`, in private mode, `/index` redirected | Done |
| Table, year rows, columns that follow the space, row detail | Done |
| Architecture docs | Done |

## Hand-over

**Choices made**
- The year rows show whenever no year is chosen and the journal has more than one, even if a search finds entries from only one of them. The spec says "when more than one year is showing", but then nothing would say which year such a result is from.
- A mood shows in private mode, also when the indexer estimated it. The month cards do the same today: `EntryCard` shows any mood and never asks about private mode.
- In private mode a search does not look in tags or summaries, because a match could not be explained without showing them.
- An entry with neither title nor text is called "Empty entry".
- Numbers in a numbered list stay in previews ("1. Wake up"), and so does anything that only might be markdown, such as struck-out text. Line breaks are kept.
- In the desktop app a click on a title with Command, Shift, Control or Option held opens the entry in place. In a browser it does what the browser does.
- Dragging across a title drags the link, as links do; it neither selects text nor opens the entry. Text elsewhere in the row can be selected.
- "Re-index" in the detail of an older record now opens Settings at the insights section.
- `EntryEditor.tsx` has a one-word change: the return path it compares with is `/journal/list`.

**Tests whose expectation changed**
- `IndexInsight.test.tsx`: markers are looked for in the detail, not the row, as the spec moves them.
- `backNavigation.test.tsx`: the new address, "Back to All entries", and the button names "Show/Hide details for ...".
- `backNavigation.test.tsx` and `monthScrollRestore.test.tsx`: the scrolling element is now `.page-body`.

**Checks**
- Full suite: 76 files, 546 tests, all pass. `tsc` and `eslint src` are clean.
- Looked at in Chromium with invented entries at 800 x 600, 1200 x 800 and 1720 x 1000. 9 rows fit at 1200 x 800. Nothing is cut off sideways, also with the sidebar opened at 800. The breadcrumb and the cards have the same left edge at all three sizes.
- Not tried: the packaged Mac app, so Command-click there, and a screen reader.

**Updating insights until spec 12**
- "Re-index Un-indexed" in Settings covers never-included and rewritten entries: with two of the first and one of the second it named all three and asked for the `needed` run. No provider was called.

**Found and not fixed**
- The "Update Index" link on Insights (`InsightsSections.tsx:204`) now leads to a page without that button. It should go to `/settings#insights` until spec 12.
- The month cards show tags in private mode, though the AI wrote them.
- The text beside the Settings button lists never indexed, older and unreadable records, and leaves out rewritten ones.
- The sidebar's "Index" works through the redirect, and Journal is the one shown as active (spec 13). "Open Index page" in Context has the old name (spec 11).
