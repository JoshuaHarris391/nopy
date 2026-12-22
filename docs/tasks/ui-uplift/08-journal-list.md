# 08 Journal list and cards

**Status:** planned. **Wave 3**, branch `feat/journal-list`.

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
