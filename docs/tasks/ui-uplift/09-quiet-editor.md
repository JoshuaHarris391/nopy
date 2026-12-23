# 09 Quiet editor

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 3**, branch `feat/quiet-editor`. Built as written. Added: stopping one entry's update. Left out: a title that wraps over several lines.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. First word, header and footer | [x] | 9f4932e |
| 2. The details menu | [x] | 58b2ad0 |
| 3. Text size is remembered | [x] | 2b0852c |
| 4. Small windows | [x] | 4460d47 |
| Docs updated | [x] | with each step |
| "Done when" checked line by line | [x] | |
| Hand-over written | [x] | |

## Problem

DESIGN.MD says the writer is the content. The editor's footer holds six things while someone writes, most about indexing. The header says "Edit Entry". Opening a new entry puts the cursor nowhere, so the first keystrokes do nothing. The text size resets every time an entry opens.

## Behaviour

**First word**
- A new entry opens with the cursor in the body. An existing entry does not take focus.
- Enter in the title moves to the body.

**Header**
- The title is "Today", "Yesterday", or the entry's date.
- Beside it: Saved, the month stepper, and one menu button, "Entry details".
- The menu holds the word count and reading time, the entry's insight status with "Update insights for this entry", "Show in Finder", and "Delete entry". Delete still asks.
- Insight status says one of: "Not included in insights yet", "Changed since insights were updated", "Included in insights". While running it shows progress and Stop. Failure gives the reason. With no provider set up, it says so and links to `/settings#provider`.

**Footer**
- Two controls: text size on the left, "Talk it through" on the right as a quiet, secondary button.
- Text size opens a small panel with the five sizes. The choice is remembered in settings.
- When the entry has a conversation, the button reads "Continue the conversation".
- It opens the companion with `{ talkAbout: entryId }` after saving. An empty entry disables it.
- The footer never covers the last line of writing.
- Private mode hides the button and the insight items.

**Mood** keeps its place and its new behaviour from spec 03.

**Frame**
- `reading` width. The page-turn previews line up exactly with the live page, so turning a page never jumps.
- Returning to the list uses `/journal/list`.

**A menu to reuse.** `components/ui/Popover.tsx` opens from a button, closes on Escape or a click outside, returns focus, and stays inside the window. Reuse whatever `DateTimePicker` already does.

## Files

Owns `components/journal/EntryEditor.tsx`, `EditorToolbar.tsx`, `EntryNav.tsx`, `PagePreview.tsx`, `PageCarousel.tsx`, `EntryMenu.tsx` (new), `ui/Popover.tsx` (new), `ui/DateTimePicker.tsx`, and `stores/settingsStore.ts` with `types/settings.ts` for the text size (settings version 12).

## Tests

- Press New Entry and type: the words are in the body.
- Choose a larger size, open another entry: still larger. Settings saved by v0.11 load with the default.
- Rewrite an included entry: the menu says it changed.
- Talk about an entry, come back: the button offers to continue.
- In private mode there is no companion button and no insight status.

## Done when

With the menu closed, the page shows the title, mood, date, text, and two controls.

## Read first

- `EntryEditor.tsx`: the comments on `Draft` and `persist`. A save writes the page it was asked to write, puts the words in the store before its first `await`, and never navigates while leaving. Nothing here may weaken that.
- `hooks/useAutosave.ts` and `services/pendingSaves.ts`: every way out of an entry.
- `DateTimePicker.tsx`: it already places itself, and closes on Escape and outside clicks. The new `Popover` takes that over.
- `services/entryRecords.ts`: `isInsightOutdated` and `needsInsight`, for the insight status.

## Settled since this was written

- At 800 × 600 the date picker covers most of the text. It stays inside the window and off the line being written.
- At 800 × 600, typing the first words scrolls the title and mood out of sight. The page stays put until the text needs the room.
- `EntryEditor.tsx` sends `{ talkAbout: entryId }`. Leave the old route fields in `ChatView.tsx` alone; spec 10 removes them.
- Escape closes the menu and nothing else. `useKeyboardShortcut` gives a key to the top layer only.
- Updating one entry's insights can be stopped, and stops by itself when private mode goes on. The menu may be closed meanwhile, so the page still has to show that it is running.

## Out of scope

The companion page, the sidebar, and what a page turn looks like.

## Hand-over

**Done when.** With the menu closed the page shows the title, mood, date, text, and two controls ("Text size" and "Talk it through"). The header adds what this spec asks for there: the date, Saved, the month stepper and the menu button. While an update runs, or after one fails, the header also says so.

**Choices made where the spec was silent**

- The two controls sit in a foot below the scrolling text, with a short fade above it, so they cannot cover the last line.
- `Cmd+[` and `Cmd+]` no longer turn the page while the cursor is in the title or text. The arrows in the header and the trackpad still do.
- Opening the menu saves first, because the insight status is about the saved text.
- An entry already included can still be updated. One entry updates at a time, and not during a full update. Pages can be turned meanwhile. Success is silent.
- Deleting an entry stops its update. Closing the menu clears a failure once it has been read.
- A record in the old format reads "Not included in insights yet".
- "Talk it through" is disabled while the text is empty, even if there is a title.
- A saved text size that is not one of the five becomes 20, the size every entry opened at before.
- In windows up to 760px tall the calendar is smaller and the time sits beside it. That is the only way six weeks fit above or below any line at 600px.

**Changed outside the files listed above**

- `stores/indexingStore.ts`: `runEntry`, `stopEntry` and `dismissEntryError`. There was no way to stop one entry's update.
- `utils/keepTabInside.ts`: skips controls with `tabIndex` -1, so Tab does not walk through every day of the calendar.
- New: `journal/EntryPage.tsx`, `journal/entryPageStyles.ts`, `utils/caretLine.ts`, `utils/placePanel.ts`.

**Existing tests changed.** No expectation about keeping words changed; `keepEveryWord`, `entryFlip`, `backNavigation`, `moodClear` and `entryDateEdit` are untouched.

- `journalToChat`: the button is found as "Talk it through" and not "Start Session".
- `revealEntryFile`: opens "Entry details" first; the button is "Show in Finder".
- `privateMode`: opens "Entry details" first and looks for the new names. It also checks they are there with private mode off.
- `styleScan`: one exception removed, for buttons that no longer exist.

**Numbers**

- Whole suite: 80 files, 575 tests, all pass. `tsc` and `eslint src` are clean.
- Preview against live page: 80 page turns (five sizes, both themes, 1200 x 800 and 800 x 600, with a long entry, one with no title and one with a very long title). Position and size of every part: 0 differences. Screenshots of the page above the foot: 0 pixels differ.
- Panels: 156 checks at both window sizes, light with motion and dark with reduced motion. The menu, text size and date picker stayed inside the window, did not scroll the page, and gave the caret back after Escape. The date picker and text size stayed off the line being written, with a six-week month too.
- Leaving mid-word by the companion, sidebar, page arrow, Back, Show in Finder, a cancelled delete and the Settings link: the words were saved every time, in one entry. A real delete stayed deleted.
- Typing in a 36,000 word entry: about 22 ms a key, including the wait for the next frame.

**Not verified.** All of this ran in Chromium with a stand-in for the desktop shell. nopy runs in WebKit, so focus coming back after a press, and the time field's width, need a look in the real app. No update was run against a real provider; success, Stop and private mode are covered by tests.

**Found and not fixed**

- A very long title shows only its first line, as before, because the title is a one-line field.
- If a delete fails on disk, the page stays open while the entry is already gone from the list. It was so before.
- `useCancellableTask` has no users left; only its `TaskState` type is used.
