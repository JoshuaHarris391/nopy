# 15 Save on quit

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 2**, branch `feat/save-on-quit`. Added after spec 01, which closed every other way out.

## Problem

Cmd+Q, and Quit in the app menu, end nopy on macOS without asking the window to close. The save that spec 01 runs when the window closes never happens, so up to about 3 seconds of typing can be lost. For many people Cmd+Q is the only way they leave an app.

A save that fails after the writer has left the entry says nothing. The error bar is only on the editor's page.

## Behaviour

**Quitting**
- Cmd+Q and the menu's Quit ask the window to close, which saves first and then ends the app.
- If the page does not answer within 5 seconds, nopy quits anyway. It must never become impossible to quit.
- The rest of the menu stays as it is. Copy, paste, undo, hide and the window items on macOS come from the default menu and must keep working.
- Logging out or shutting down is left as the system handles it, and the doc says so.
- Windows and Linux keep their behaviour.

**A save that failed after leaving**
- A notice says which entry could not be saved and why: "Couldn't save "Morning walk" to your journal folder", with the reason.
- The words stay in the app, and the next change to the entry tries again. One notice per entry, not one per attempt.
- While the editor is open on that entry, the error bar there is enough.

## Files

Owns `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml` only if a feature flag is needed, and `services/pendingSaves.ts`. In `EntryEditor.tsx`, only the failure path of a save made while leaving.

## Tests

- A failed save after leaving shows one notice that names the entry, and the text is still in the journal.
- Rust: compile it. The menu itself can only be tried in the real app, so the hand-over lists the steps to try.

## Done when

`docs/architecture/data-pipeline.md` lists each way of leaving and what it saves.
