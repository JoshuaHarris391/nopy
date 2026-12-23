# 07 Conversation links

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 2**, branch `feat/conversation-links`. Stores only. Specs 09 and 10 build the screens. Built as written, except that deleting an entry also takes its text out of its conversations. The older route state went with spec 09.

## Problem

A conversation started from an entry remembers it by title match and file name (`chatStore.ts:113`). Two entries with the same title get mixed up, and renaming an entry breaks the link. The conversation list holds no link at all, so an entry cannot show its conversation, and pressing Start Session twice makes a duplicate.

The "+" button writes an empty conversation to disk each time.

## Behaviour

**Data**
- `ChatSession` and `ChatSessionMeta` gain `entryId?: string | null`. It is saved to `chat.ndjson` with everything else.
- `ChatEntryContext` gains an optional `id`. `entryContextRef` stays for older files, and is filled from the entry's real file name.
- Older conversations are matched once when the list loads: by file name, then by title when exactly one entry has it. No match gives `null`, which also means "already looked".
- When the entry's text is needed and the entry is still in the journal, it comes from the journal. The file and the saved copy are fallbacks.

**Actions**
- `conversationForEntry(sessions, entryId)` returns the most recently updated active conversation for that entry, or null.
- `openConversationForEntry(entry)` loads that conversation if there is one, and refreshes its copy of the entry's text. Otherwise it creates one. It returns `{ id, created }`.
- `startConversation()` reopens an existing empty conversation that has no entry and no messages, instead of adding another.
- Deleting an entry leaves its conversations, with their copy of the text.

**Opening from an entry**
- Route state becomes `{ talkAbout: entryId }`. `ChatView` reads it, and still accepts the old shape until spec 09 lands.
- A new conversation sends its first message as today. A continued one sends nothing and waits for the writer.
- An entry waiting for a provider to be set up is held in a small store that is not saved, `pendingEntryId`, so that setting one up can pick up where the writer left off.

## Files

Owns `types/chat.ts`, `stores/chatStore.ts`, `services/chatPersistence.ts`, and the route-state effect in `components/chat/ChatView.tsx`. Spec 05 runs beside this and changes only styles in `ChatView`.

## Tests

- Talk about an entry, leave, press again: the same conversation opens, with no new message.
- Two entries share a title: each opens its own conversation.
- Rename an entry: its conversation is still found.
- Edit an entry and continue its conversation: the prompt holds the new text.
- Load a `chat.ndjson` from v0.11: conversations are matched to their entries.
- Press "+" three times: one empty conversation.

## Done when

`docs/architecture/state-management.md` and `data-pipeline.md` describe the link.
