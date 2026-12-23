# 02 Ask before losing

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 1**, branch `feat/ask-before-losing`. Built as written.

## Problem

- Pressing Escape on a context note, or clicking outside it, throws away what was typed (`ContextNoteEditor.tsx:39` and `:53`).
- The bin icon in the conversation list deletes at once (`ChatSessionList.tsx:113`). Entries, notes and profiles all ask first.
- The rename and delete icons are 12px, appear only on hover, and sit inside another button, so a keyboard cannot reach them.
- Renaming a conversation in dark mode shows cream text on white, a contrast of 1.27 (`ChatSessionList.tsx:91`).

## Behaviour

**Context note**
- Escape, a click outside and Cancel close the note at once when nothing has changed.
- When something has changed they ask: "Discard your changes?" with "Keep writing" (focused) and "Discard".
- Escape in that question returns to the note with the text intact. One press never answers both the question and the note behind it.

**Conversation list**
- Delete asks first: "Delete this conversation?", with its title in the body.
- Each row is one button that opens the conversation, with Rename and Delete as separate buttons beside it, not inside it.
- Those two are at least 24px, have names a screen reader can read, and show on hover, on keyboard focus within the row, and always on touch.
- The rename field uses theme colours. Enter saves, Escape cancels, and focus returns to the row.

**Dialogs**
- `ConfirmDialog` keeps Tab inside itself while open.

## Files

Owns `components/context/ContextNoteEditor.tsx`, `components/chat/ChatSessionList.tsx`, `components/ui/ConfirmDialog.tsx`, `hooks/useKeyboardShortcut.ts` if Escape needs an order. `ContextView.tsx` only where it opens or closes the editor.

## Tests

- Type into a note, press Escape, keep writing: the text is there. Press Escape, discard: the note is closed and unsaved.
- Open a note, change nothing, press Escape: it closes without asking.
- Press delete on a conversation, cancel: it is still there. Confirm: it is gone.
- Reach Rename and Delete by keyboard alone, and rename a conversation.

## Done when

Nothing a person typed or kept can be lost with a single key or click.
