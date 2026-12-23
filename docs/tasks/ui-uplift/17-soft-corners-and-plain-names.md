# 17 Soft corners and plain names

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 5**, branch `feat/soft-corners-and-plain-names`. Built beside spec 18, which owns the companion's page and its list of conversations.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. Names without tags | [x] | `6d62544` (failing tests), `162bd8d` |
| 2. An entry in words | [x] | `487ecb2` |
| 3. Corners | [x] | `2a13e5d`, `e1f4bad` |
| Docs updated | [x] | with each step |
| Hand-over written | [x] | |

## Why

After using nopy for real, the owner asked for "a very slight rounding to the rectangle edges, like the smallest amount to soften it a bit". Four sizes were shown side by side (0, 2, 3 and 6 pixels) and the owner chose **3 pixels, on every card, panel and message in nopy** (23 December).

The same use showed two faults in names. One conversation was called "<title>", because the model wrapped its answer in a tag and nopy saved what it got. And an entry without a title of its own went by its file's name, such as "2026-12-23".

## Read first

- `docs/design/DESIGN.MD` 6.1, "Corners: the mixed system".
- `src/index.css`, `--radius-surface`, and every place that uses it.
- `src/components/chat/useChatSend.ts`, `nameConversation`; `src/utils/conversationTitle.ts`; `src/stores/chatStore.ts`, `readSessionList`, `suggestSessionTitle`, `UNNAMED`.
- `src/utils/entryTitle.ts`, and `readEntries` in `src/services/fs.ts`, for how a file name becomes a title.
- `src/services/conversationLinks.ts`, for the opening message.

## Behaviour

### 1. Names without tags

- A generated name is cleaned before it is saved: tags such as `<title>` and `</title>` go, and so do quotes around the whole name, a leading "Title:", and heading or bold marks around it. Only the first line with something in it counts. A leading date still goes, as today.
- Keep a name that has these signs for a reason: "Me < him", "2 > 1" and "The \"good\" day" stay whole. Only things shaped like a tag are removed.
- If nothing is left, the conversation is named by the writer's own first words, cut at a word at about 40 characters with "…". The opening message nopy writes ("Let's talk about ...") does not count as the writer's words. If they have said nothing else, the entry's name is used, and without one the conversation keeps `UNNAMED`.
- Conversations that already have such a name are put right too:
  - on screen, tags are hidden wherever a conversation's name is shown, in the way a leading date is;
  - a saved name with nothing left once cleaned is replaced, once, when the list of conversations loads, by the same rule. No AI call is made for it, and its place in the list and its dates do not change.
- A name the writer typed is never changed by any of this. If they call a conversation "<3", it shows as "<3".

### 2. An entry in words

- `entryInWords(entry, now)` in `src/utils/entryTitle.ts` returns how to speak of an entry in a sentence:
  - a title of its own: the title in curly quotes, `“The long way home”`;
  - no title, or a title that is only a date (what a file name such as `2026-12-23.md` gives, with or without a time after it): "today's entry", "yesterday's entry", "Tuesday's entry" up to six days back, then "the entry of 12 December", with the year when it is not this one. The day is the entry's own (`createdAt`), not the one in its title.
  - use a curly apostrophe, as DESIGN.MD 5.5 asks.
- It takes `Pick<JournalEntry, 'title' | 'createdAt'>` and a `Date`. No valid date and no title: "an undated entry".
- Use it now in one place: the name of the entry in `ReadingStrip.tsx`, with a capital first letter and without the quotes round a title. Change nothing else in that file. Specs 19 and 20 use it further.
- `entryTitle()` stays as it is. It goes into prompts and lists.

### 3. Corners

- `--radius-surface: 3px`. Containers keep taking their corner from this one token.
- Look at every use, in both themes, and put right what 3 pixels gives away: a square child poking out of a rounded card (tables, headers with a background, images, scrolling panels), a panel made of two boxes that meet, an outline or a dashed edge that no longer follows, a focus ring.
- These stay square, because they are not a card lying on the page: the sidebar, the page itself, the book covers on the shelf (cut book cloth), and the writing surface.
- Buttons, fields and small controls keep `--radius-sm: 6px`.
- Bars at the left of a block (`border-left: 3px`) keep a straight edge if the rounding makes them look bent.
- DESIGN.MD 6.1: the rule becomes "barely softened, always less than a button". Say why (a trimmed page, handled for years), that surfaces are 3px and things a person presses are 6px, and that one line changes it. Correct any other line in the documents that says surfaces are 0px, except finished specs, which are history.

## Settled

- 3 pixels everywhere, one token. Owner, 23 December.
- Nothing in the prompts changes, so `entryTitle()` is not touched.
- Files are only written for a name that is empty once cleaned.

## Out of scope

The layout of the companion's page, its list and its header (18, 19), the reading strip beyond the entry's name (20), new shadows or borders, and the size of any other corner.

## Files

Owns `src/index.css` (`--radius-surface` and what follows from it), `src/utils/conversationTitle.ts`, `src/utils/entryTitle.ts`, the naming part of `src/components/chat/useChatSend.ts`, and what the repair needs in `src/stores/chatStore.ts`. Spec 18 is building at the same time and owns `ChatView.tsx`, `ChatSessionPanel.tsx`, `ChatSessionList.tsx`, `useArrival.ts` and `App.tsx`: do not touch those.

## Tests

Failing first for the names, because they are faults.

- A model answers `<title>The long way home</title>`: the conversation is called "The long way home". It answers `<title>`: the conversation is called by the writer's first words.
- A journal is opened that has a conversation saved as "<title>": it shows a real name, and its date and place in the list are as before.
- The writer calls a conversation "<3": it stays.
- `entryInWords` for a title, today, yesterday, this week, older, last year, and a title that is only a date.

## Done when

No card in nopy has a hard point or a child that pokes through, and nobody is shown a tag or a file's name where a name belongs.

## Hand-over

### Choices made

- **`namedByWriter` on a conversation.** It is set when the writer names one, and saved in `chat.ndjson`. Without it, "<sigh>" typed by the writer cannot be told from "<title>" saved from a model, and the repair would replace it. Names typed before this version have no mark, so one that is nothing but a tag is replaced once.
- **The repair is narrower than "empty once cleaned".** The name must also hold a tag. An old name such as "***" may be the writer's, so it stays.
- **A name that is nothing but a tag is shown as it is.** After the repair, only the writer can have typed one. In a longer name a tag is hidden on screen, whoever typed it: "<b>Work" shows as "Work". The saved name keeps it.
- **An entry with only a file's name** gives its conversation the date in words, "Wednesday 23 December 2026". "Today's entry" would be wrong the next day, because this name is saved.
- `entryInWords()` also treats a title that is the entry's own date in words as no title. A conversation's copy of an untitled entry has that as its title.
- A date followed by a number, as in `2026-12-23-2.md`, counts as only a date.
- The naming rule is in a new file, `src/services/conversationNames.ts`, because the send pipeline and the store both use it.

### Corners

- Changed besides the token: blocks marked only by a bar at the left (quotes, the profile's summary and patterns, the card for a local AI) keep that side straight. The open profile history and its header are one panel. The bar on a hovered entry card no longer has a rounding of its own.
- Cards with a line all round and a thicker left side (notices, what the companion reads) are rounded on all four corners.
- Square on purpose: tables in a text, which are ruled lines and not a card; the sidebar, page, book covers and writing surface, as the spec says.

### Checks

- Whole suite: 671 tests in 91 files pass. Type check and lint pass. After the last change, to the entry card's bar only, the type check, lint and the two test files for a month and the list ran again and pass.
- No existing test changed its expectation. Seven tests are new. Taking the `stale()` checks out makes the journal-change test fail, as it should.
- Looked at 22 views in light and dark: 1200 x 800 in Chromium and WebKit at a scale of 4, and 800 x 600 in Chromium. 28 close-ups of corners were read per theme and browser.
- Not looked at: the help tooltip, the launcher's folder preview, the "Loaded" line in the local AI card, the new journal dialog, and a card while it is dragged. All take the token and have no child at the corner in the code.

### Found and not fixed

- The strip's "Deleted, so not read" line can still show a file's name, such as "2026-12-23". The spec limits the change in that file to the entry's name.
- A file named `2026-12-23-0930.md` without details inside is imported with the title "0930", because only the date is taken off. It cannot be told from a title such as "1984".
- A local model that writes its reasoning into its answer would have the first line of it taken as the name. Nothing in the app removes such text today.
- Entry cards and the launcher's rows show the browser's blue focus ring, not nopy's amber one. It follows the corner.
