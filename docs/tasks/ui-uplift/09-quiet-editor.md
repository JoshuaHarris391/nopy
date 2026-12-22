# 09 Quiet editor

**Status:** planned. **Wave 3**, branch `feat/quiet-editor`.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. First word, header and footer | [ ] | |
| 2. The details menu | [ ] | |
| 3. Text size is remembered | [ ] | |
| 4. Small windows | [ ] | |
| Docs updated | [ ] | |
| "Done when" checked line by line | [ ] | |
| Hand-over written | [ ] | |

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

The builder writes this: choices made where the spec was silent, existing tests whose expectation changed and why, numbers from each check, and anything found and not fixed.
