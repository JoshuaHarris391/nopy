# State Management

How Zustand stores are structured, what they own, and the boundary rules that keep them decoupled.

**Contents**

- [Store inventory](#store-inventory) — what each store owns
- [Boundary rules](#boundary-rules) — how stores and components interact
- [Persistence strategy](#persistence-strategy) — where each store saves its data
- [Error handling](#error-handling) — the `lastError` pattern
- [File reference](#file-reference)

---

## Store inventory

Nopy has five Zustand stores. Each owns a specific slice of application state. No store should read or write another store's internal fields directly — see [Boundary rules](#boundary-rules).

### `journalStore`

The central store for journal entries. Owns the `entries` array and all mutations on it.

| Field | Type | Description |
|---|---|---|
| `entries` | `JournalEntry[]` | All loaded entries, sorted by `createdAt` descending |
| `loaded` | `boolean` | Whether the initial IndexedDB load has completed |
| `syncing` | `boolean` | Whether a disk sync is in progress |
| `lastError` | `string \| null` | Human-readable error message from the last failed operation (see [Error handling](#error-handling)) |

Key actions:

- **`loadEntries()`** — reads the `nopy-entries` key from IndexedDB on app mount. No disk I/O.
- **`addEntry(entry)`** — prepends a new entry. Updates memory at once, then writes IndexedDB and queues the file.
- **`updateEntry(id, updates)`** — merges updates into an existing entry. Same write sequence.
- **`deleteEntry(id)`** — removes an entry from all three layers.
- **`syncFromDisk()`** — reconciles in-memory state against the journal directory. See `docs/architecture/data-pipeline.md` for the merge algorithm.
- **`processEntries(config, mode, onProgress, signal)`** — indexes the entries `mode` selects with the lightweight model. See `docs/architecture/data-pipeline.md`.
- **`applyProcessedMetadata(results)`** — merges AI-generated metadata back into entries. The single entry point for this mutation — `profileStore` delegates to this rather than writing directly.
- **`clear()`** — empties entries and deletes the IndexedDB cache. Used by the "Delete All Data" flow.
- **`clearLastError()`** — dismisses the error banner.

### `profileStore`

Holds the user's psychological profile and runs the multi-step profile generation pipeline.

| Field | Type | Description |
|---|---|---|
| `profile` | `PsychologicalProfile \| null` | The current profile (narrative + local stats + full doc) |
| `loaded` | `boolean` | Whether the initial IndexedDB load has completed |
| `generating` | `boolean` | Whether profile generation is in progress, and for two seconds after |
| `ending` | `boolean` | True for those two seconds: the run is over and there is nothing to stop |
| `phase` | `string` | Current phase label for the progress UI |
| `progress` | `{ current, total, title }` | Entry-level progress within the current phase |
| `lastError` | `string \| null` | Error message from the last failed operation |

Key actions:

- **`loadProfile()`** — reads from IndexedDB on app mount.
- **`setProfile(profile)`** — writes to IndexedDB and disk.
- **`generateProfile(entries, config)`** — runs the pipeline, one run at a time. See `docs/architecture/llm-pipeline.md`.
- **`stopGenerating()`** — ends the run in progress from any page. Nothing half-written is saved.
- **`clear()`** — empties the profile and deletes the IndexedDB cache.

### `chatStore`

Chat sessions and message history, stored one session per IndexedDB key.

| Field | Type | Description |
|---|---|---|
| `sessions` | `ChatSessionMeta[]` | Lightweight index of all sessions (id, title, createdAt, `entryId`) |
| `activeSession` | `ChatSession \| null` | The currently open session with full message history |

The `ChatSession` vs `ChatSessionMeta` split is intentional — it keeps the sidebar's session list small (metadata only) while lazy-loading message history when a session is opened.

**Conversations and entries.** `entryId`, on both the session and its meta, is the entry a conversation is about. The pure half lives in `src/services/conversationLinks.ts`: `conversationForEntry(sessions, entryId)` returns the most recently updated active conversation for an entry, or null, and is what a page calls to choose between starting and continuing. The store actions are:

- **`openConversationForEntry(entry)`** — opens that conversation and refreshes its copy of the entry, or creates one. Returns `{ id, created }`. Calls run one at a time, so two at once make one conversation and only one caller sees `created: true`; that caller sends the first message.
- **`startConversation()`** — the "+" button. Reopens an empty conversation that has no entry, if there is one.
- **`refreshEntryContext(id)`** — brings the copy of the entry up to date. `useChatSend` calls it before every request.

**Replies.** The store owns every reply that is arriving, so a reply goes to the conversation it was asked in, open or not, and leaving the page does not stop it. `useChatSend` prepares and sends the request, and identifies the reply by the `Reply` it was given, never by what is open:

- **`startReply(sessionId, question)`** — adds the writer's message and an empty reply marked `streaming`, and returns a `Reply` with an abort `signal`. Null in private mode, and when that conversation already has a reply arriving. Each conversation can have one at a time.
- **`updateStreamingMessage(reply, text)`** — everything that has arrived so far. Changes memory only.
- **`finalizeStreamingMessage(reply, usage)`** — the reply is complete. Saves it. A reply with no words is removed.
- **`failReply(reply, error)`** — the request failed. What had arrived is kept in `content`, marked `unfinished: 'failed'`, with the message for the writer in `error`.
- **`startReply(sessionId)`** without a question — tries the last message again: the new reply takes the place of the failed or stopped one, and nothing is added for the writer. `needsReply(session)` says when there is something to try again, and so when "Try again" is shown.
- **`startRequest(sessionId)`** — a signal for any other request about a conversation, such as for its title.
- **`getSession(id)`** — a conversation as it is now, open or not.

Deleting a conversation, `clear()`, and private mode abort those signals. After that the store ignores anything more for the reply. Whoever holds a signal checks it after every `await` before sending anything.

Changes to a stored conversation (`changeSession` inside the store) run one at a time, together with `loadSession`, because a reply can now finish in a conversation while it is being opened.

**Names and unsent words.** `updateSessionTitle` is the writer naming a conversation, and `suggestSessionTitle` is a generated name, which is ignored once there is one. `drafts` holds the words in the message box by conversation, so they are never sent in another. They last until nopy closes and are not saved. A generated name used to start with a date. `conversationTitle()` (`src/utils/`) hides it on screen; saved titles are not rewritten.

**What is on the page.** `openMostRecent()` opens the conversation last written in when the writer comes to the companion and none is open. It changes nothing about it. `visibleSessionId` is the conversation in front of the writer, which `ChatView` keeps: a reply that fails there says so in the conversation, and one that fails anywhere else gets a notice.

`chatStore` subscribes to `journalStore` for two things: matching older conversations once entries have loaded, and taking the text of a deleted entry out of its conversations. See [`data-pipeline.md`](data-pipeline.md#conversations-and-their-entries).

To open the companion on an entry, a page saves it and calls `navigate('/chat', { state: { talkAbout: entryId } })`. `useArrival` (`components/chat/`) does the rest. Starting an entry's conversation is the only thing the page sends without a press on it.

### `pendingEntryStore`

Holds one field, `pendingEntryId`: the entry the writer asked to talk about, until `useArrival` can act on it. With a provider set up that is at once. Without one it stays until the companion is next open with a provider ready, unless the entry already has a conversation, which can be read without one. `takePendingEntry()` reads and clears it in one step, so an entry is picked up once. Not persisted; cleared by `chatStore.clear()` and by private mode.

### `settingsStore`

Simple settings (API key, preferred model, journal path, theme, entry text size, sidebar collapse) persisted via Zustand's `persist` middleware to IndexedDB under the `nopy-settings` key.

This store is minimal and correct — don't overbuild it.

### `journalNavStore`

Session-only memory of where the reader is in the journal: the last month scroll viewed, its scroll offset, and the entry to reveal when returning from the editor. Not persisted; cleared by `switchJournal`. Components write to it from effects and handlers via `getState()` so scroll-time writes never trigger re-renders.

The sorted, year/month-bucketed view of `entries` is not stored; it is derived by `src/services/journalBooks.ts` and memoised per entries-array identity (`getJournalIndex`).

### `navigationStore`

Session-only mirror of the router's history, so the UI can tell whether history Back stays inside the app and which page it lands on. The router is the back stack; this store only watches it (`src/app/HistoryMirror.tsx`, mounted first in `AppShell`, calls `sync(location, navigationType)` on every route change).

| Field | Type | Description |
|---|---|---|
| `entries` | `{ key, pathname, root }[]` | One per history entry the session has seen |
| `index` | `number` | Position of the current page in `entries` |

`root` marks a page chosen from the Sidebar or BottomNav (their `NavLink`s navigate with `ROOT_STATE`) or the page the session started on; a redirect (`REPLACE`) inherits it. A root page never shows the back arrow. Selectors: `selectCanGoBack`, `selectPrevious`. A `PUSH` after a Back discards the forward entries and their page memory, like the browser does. `clear()` (on journal switch) keeps only the current page, as a root.

### `pageMemoryStore`

Session-only memory of what a page looked like when the reader left it, keyed by the router's `location.key`: a scroll offset and named values. Because each history entry has its own key, history Back restores the page exactly as it was, while a fresh visit (a new push) starts clean. Components use it through `useRememberedState` and `useRememberedScroll` (`src/hooks/usePageMemory.ts`); nothing subscribes to `pages`, so scroll-time writes never re-render. All entries remembers search, year, month, the expanded row and scroll; Insights remembers range, offset and scroll; the other pages remember scroll. The month scroll keeps its own month-keyed memory in `journalNavStore`.

---

## Boundary rules

These rules keep stores decoupled and mutations auditable:

1. **Stores only cross-talk via action methods.** If `profileStore` needs to update entries, it calls `useJournalStore.getState().applyProcessedMetadata(results)` — it does not call `useJournalStore.setState(...)` or write to IndexedDB directly.

2. **Components never call `setState` on a store.** Components call store actions. If the action doesn't exist, add it to the store.

3. **Components read via selectors, not full destructure.** Use `const entries = useJournalStore(s => s.entries)` to subscribe to only the fields you need. This prevents unnecessary re-renders.

4. **Store actions are the only write path.** If a mutation bypasses the store (e.g. a component calling `set('nopy-entries', ...)` directly), errors, logging, and side effects (like `lastError`) will not fire.

---

## Persistence strategy

| Store | Mechanism | Key(s) |
|---|---|---|
| `journalStore` | `idb-keyval` (manual `get`/`set` in actions) + Tauri `writeTextFile` | `nopy-entries` + `.md` files on disk |
| `profileStore` | `idb-keyval` (manual) + Tauri `writeTextFile` | Selected version: `nopy-profile` + `profiles/profile.json` + `profiles/psychological-profile.md`. History: `nopy-profile-history` (meta list) + `nopy-profile-version:<id>` per version, mirrored as `profiles/history/<id>.json` (+ `.md`) |
| `chatStore` | `idb-keyval` (manual) | `chat:meta` + `chat:session:{id}` per session |
| `settingsStore` | Zustand `persist` middleware | `nopy-settings` |
| `pendingEntryStore` | None (session only) | — |
| `journalNavStore` | None (session only) | — |
| `navigationStore` | None (session only) | — |
| `pageMemoryStore` | None (session only) | — |

Every mutation writes the full value back. There is no partial update, batching, or lazy flush.

See `docs/architecture/data-pipeline.md` for the detailed three-layer write path and `docs/architecture/filesystem-layer.md` for the disk I/O specifics.

---

## Error handling

Disk and network operations can fail. The `lastError` pattern surfaces these failures to the UI:

1. Every store that performs I/O exposes a `lastError: string | null` field and a `clearLastError()` action.
2. When an action's underlying I/O throws, the action catches the error, sets `lastError` to a human-readable message, and re-throws so callers can react (e.g. `EntryEditor` avoids flashing "Saved").
3. The UI reads `lastError` from the store and renders an inline banner. The user dismisses it via `clearLastError()`.
4. The next successful operation automatically clears `lastError`.

See `docs/tasks/refactor/01-surface-fs-errors.md` for the implementation plan.

---

## File reference

| Concern | File |
|---|---|
| Journal entries store | `src/stores/journalStore.ts` |
| Profile store | `src/stores/profileStore.ts` |
| Chat sessions store | `src/stores/chatStore.ts` |
| Links between conversations and entries | `src/services/conversationLinks.ts` |
| Entry waiting for the companion | `src/stores/pendingEntryStore.ts` |
| Settings store | `src/stores/settingsStore.ts` |
| Journal navigation memory | `src/stores/journalNavStore.ts` |
| History mirror (back arrow) | `src/stores/navigationStore.ts`, `src/app/HistoryMirror.tsx` |
| Per-page memory (filters, scroll) | `src/stores/pageMemoryStore.ts`, `src/hooks/usePageMemory.ts` |
| Journal books index (derived) | `src/services/journalBooks.ts` |
| Store types | `src/types/journal.ts`, `src/types/profile.ts`, `src/types/chat.ts`, `src/types/settings.ts` |
