# 01 Keep every word

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 1**, branch `feat/keep-every-word`. Built: saving on every way out of the editor, an empty title, and file names that never clash. Left out: quitting with Cmd+Q, which became spec 15.

## Problem

nopy saves 1.5 seconds after the last keystroke. Each keystroke restarts the clock, and the pending save is cancelled when the editor closes (`src/hooks/useAutosave.ts:32`). Only the back arrow, a page turn and Start Session save first. Any sidebar link, and the "Dec 2026" link in the entry header, loses everything since the last pause.

Reproduced: six seconds of steady typing in a new entry, then a click on Insights, left no entry in the app or on disk.

A second fault interrupts writing. A new entry's title is today's date, and the file is named from the title, so the second entry of a day collides with the first. The save fails, a "Name already in use" box opens over the page, and the next keystrokes go into it (`EntryEditor.tsx:83`, `services/fs.ts:98`).

## Behaviour

**Saving**
- Leaving the editor by any route saves what is unsaved.
- While someone types without pausing, a save still runs at least every 3 seconds.
- When the page is hidden (`visibilitychange`, `pagehide`), pending changes are saved.
- On desktop, closing the window waits for the save, then closes. If the save takes longer than 3 seconds or fails, the window still closes. nopy must never become impossible to close.
- A save that finishes after the editor has gone must not navigate or pull the writer back.
- A new entry with no title, no text and no mood is not created.

**Names**
- A new entry's title starts empty. The date is already on the page.
- A file is named from its title. With no title it is named from the entry's own date: `2026-12-23.md`.
- If another entry holds that name, a number is added: `2026-12-23-2.md`. Nothing is shown to the writer.
- An entry keeps its file name across saves. `walk-2.md` does not become `walk.md` or `walk-3.md` while its title stays the same.
- An entry with an empty title loads back with an empty title, not its file name.
- The rename dialog, and the "This entry isn't saved" prompt that exists only because of it, are removed.
- An entry never overwrites another entry's file. This guarantee stays.

**Showing an untitled entry**
- `entryTitle(entry)` in `src/utils/entryTitle.ts` returns the title, or the entry's date such as "Wednesday 23 December 2026".
- Use it where a list, a chat title or a prompt needs a name, replacing `|| 'Untitled'`. The model should never see a blank title.
- `EntryCard` already shows the date, so it leaves the title line out when there is none.

## Files

Owns `hooks/useAutosave.ts`, `components/journal/EntryEditor.tsx`, `services/fs.ts`, `stores/journalStore.ts` and its save helper, `components/ui/RenameEntryDialog.tsx` (delete), `utils/entryTitle.ts` (new), and `src-tauri/capabilities/` for the window permission. May change the `|| 'Untitled'` line in other files, and nothing else in them.

Tauri notes: `onCloseRequested` from `@tauri-apps/api/window` calls `destroy()` itself once the handler returns, which needs `core:window:allow-destroy`. Without that permission the window cannot be closed. Check this against the installed version's documentation.

## Tests

- Type without pausing, leave by a sidebar link: the entry is in the store and on disk with every word. Once for a new entry, once for an edit.
- Type for longer than the cap without pausing: a save has happened before the writer stops.
- Write two entries on the same day: two files, both complete, no dialog, and focus never leaves the page.
- Save the numbered entry again: same file name.
- Open an entry whose title is empty: the title is still empty.
- Ask the window to close with unsaved words: the save runs first, and a save that never finishes does not block closing.

## Done when

No route out of an entry loses a word, and `docs/architecture/data-pipeline.md` and `filesystem-layer.md` describe the new saving and naming rules.
