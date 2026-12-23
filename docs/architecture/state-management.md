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

Nopy has twelve Zustand stores, all in `src/stores/`. Each owns a specific slice of application state. No store should read or write another store's internal fields directly — see [Boundary rules](#boundary-rules).

### `journalStore`

The central store for journal entries. Owns the `entries` array and all mutations on it.

| Field | Type | Description |
|---|---|---|
| `entries` | `JournalEntry[]` | All loaded entries, sorted by `createdAt` descending |
| `loaded` | `boolean` | Whether the entries have been read from IndexedDB |
| `syncing` | `boolean` | Whether a disk sync is in progress |
| `lastError` | `string \| null` | Human-readable error message from the last failed operation (see [Error handling](#error-handling)) |

Key actions:

- **`loadEntries()`** — reads the `nopy-entries` key from IndexedDB. No disk I/O.
- **`addEntry(entry)`** — prepends a new entry. Updates memory at once, then writes IndexedDB and queues the file.
- **`updateEntry(id, updates)`** — merges updates into an existing entry. Same write sequence.
- **`deleteEntry(id)`** — removes an entry from all three layers.
- **`syncFromDisk()`** — reconciles in-memory state against the journal directory. See `docs/architecture/data-pipeline.md` for the merge algorithm.
- **`processEntries(config, mode, onProgress, signal)`** — indexes the entries `mode` selects with the lightweight model. See `docs/architecture/data-pipeline.md`.
- **`applyProcessedMetadata(results)`** — merges AI-generated metadata back into entries. The single entry point for this mutation. An update of insights calls it once per entry, as each record comes back.
- **`clear()`** — empties entries and deletes the IndexedDB cache. Part of every change of journal (`switchJournal`). The files stay.
- **`clearLastError()`** — dismisses the error.

### `profileStore`

Holds the user's psychological profile and runs the multi-step profile generation pipeline.

| Field | Type | Description |
|---|---|---|
| `profile` | `PsychologicalProfile \| null` | The selected version (summary, local stats and full text) |
| `versions` | `ProfileVersionMeta[]` | Every version kept, newest first |
| `loaded` | `boolean` | Whether the profile has been read from IndexedDB or disk |
| `generating` | `boolean` | Whether profile generation is in progress, and for two seconds after |
| `ending` | `boolean` | True for those two seconds: the run is over and there is nothing to stop |
| `phase` | `string` | Current phase label for the progress UI |
| `progress` | `{ current, total, title }` | How much of the text has arrived in the current phase |
| `lastError` | `string \| null` | Error message from the last failed operation |

Key actions:

- **`loadProfile()`** — reads from IndexedDB. Each page that needs the profile calls it when `loaded` is false.
- **`loadProfileFromDisk()`** — reads the selected version and the history from `profiles/`, as part of opening a journal.
- **`addVersion(profile)`** — keeps a new version and selects it.
- **`selectVersion(id)`, `deleteVersion(id)`** — change which one is in use, or remove one. The one in use can only be removed when it is the last.
- **`setProfile(profile)`** — writes the selected version to IndexedDB and disk.
- **`generateProfile(entries, config)`** — runs the pipeline, one run at a time. See `docs/architecture/llm-pipeline.md`.
- **`stopGenerating()`** — ends the run in progress from any page. Nothing half-written is saved.
- **`clear()`** — empties the profile, stops a run in progress, and deletes the IndexedDB cache.

### `chatStore`

Chat sessions and message history, stored one session per IndexedDB key and together in `chat.ndjson`.

| Field | Type | Description |
|---|---|---|
| `sessions` | `ChatSessionMeta[]` | Lightweight index of all sessions (id, title, dates, `entryId`, number of messages, and `lastSaid`: what the writer last said and when) |
| `activeSession` | `ChatSession \| null` | The currently open session with full message history |

The `ChatSession` vs `ChatSessionMeta` split is intentional — it keeps the companion page's list small (metadata only) while lazy-loading message history when a session is opened.

**Conversations and entries.** `entryId`, on both the session and its meta, is the entry a conversation is about. The pure half lives in `src/services/conversationLinks.ts`: `conversationForEntry(sessions, entryId)` returns the most recently updated active conversation for an entry, or null, and is what a page calls to choose between starting and continuing. The store actions are:

- **`openConversationForEntry(entry)`** — opens that conversation and refreshes its copy of the entry, or creates one. Returns `{ id, created }`. Calls run one at a time, so two at once make one conversation and only one caller sees `created: true`; that caller sends the first message.
- **`startConversation()`** — for the words in the box on the companion's page. Opens an empty conversation that has no entry, if there is one, and otherwise creates one.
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

Changes to a stored conversation (`changeSession` inside the store) run one at a time, together with `loadSession`, because a reply can finish in a conversation while it is being opened.

**Names and unsent words.** `updateSessionTitle` is the writer naming a conversation, and `suggestSessionTitle` is a generated name, which is ignored once there is one. `drafts` holds the words in the message box by conversation, so they are never sent in another. Those in the box that starts a conversation are under `NEW_CONVERSATION`. They last until nopy closes and are not saved. `generatedName()` (`src/utils/conversationTitle.ts`) takes the tags, quotes and headings that models put around a name off before it is saved. When nothing is left, `nameFromConversation()` (`src/services/conversationNames.ts`) uses the writer's own first words, or the entry's name.

Names saved by older versions can start with a date or hold a tag. `conversationTitle()` hides both on screen, and the saved name keeps them. The one exception is a name that is nothing but a tag: `readSessionList` replaces it once, by the same rule and without a request, and leaves the dates and the order of the list alone. It checks `stale()` as it goes, so it never writes into another journal. `namedByWriter` on a conversation marks a name the writer typed, which is never replaced.

**What the writer last said.** `toMeta` puts it in the list as one line of plain words, at most about 160 characters (`lastSaid()` in `src/services/lastSaid.ts`). It is null when the writer has said nothing, and absent in a list saved by v0.11.2 or before. `fillLastSaid` reads those conversations once, after the list is on the page, and saves the list alone. It fills only lines that are still missing, so a conversation that changed meanwhile keeps its newer words, and it checks `stale()` after every read.

**What is on the page.** The address says which conversation is showing, and `activeSession` follows it (`useOpenConversation` in `components/chat/`). Never take `activeSessionId` to be what the writer sees. `visibleSessionId` is the conversation in front of the writer, which `ChatView` keeps: a reply that fails there says so in the conversation, and one that fails anywhere else gets a notice.

`chatStore` subscribes to `journalStore` for two things: matching older conversations once entries have loaded, and taking the text of a deleted entry out of its conversations. See [`data-pipeline.md`](data-pipeline.md#conversations-and-their-entries).

To open the companion on an entry, a page saves it and calls `navigate('/chat', { state: { talkAbout: entryId } })`. `useArrival` (`components/chat/`) does the rest. Starting an entry's conversation is the only thing the page sends without a press on it.

### `pendingEntryStore`

Holds one field, `pendingEntryId`: the entry the writer asked to talk about, until `useArrival` can act on it. With a provider set up that is at once. Without one it stays until the companion is next open with a provider ready, unless the entry already has a conversation, which can be read without one. `takePendingEntry()` reads and clears it in one step, so an entry is picked up once. Not persisted; cleared by `chatStore.clear()` and by private mode.

### `settingsStore`

Provider, keys and models, the journal path and recent journals, theme, entry text size, private mode, and what the writer last chose on a page, such as the profile's scope. Zustand's `persist` middleware keeps it in **local storage** under `nopy-settings`.

The saved shape has a version number (13). A new field needs a default, and anything that changes what is already saved needs a step in `migrate`. `src/stores/recentJournals.ts` holds the pure half of the recent journals list.

Only simple values belong here. `selectLlmConfig` picks the part the AI calls need; it returns a new object each time, so components wrap it in `useShallow`.

### `indexingStore`

The update of insights that is running, for the whole journal or for one entry. It belongs to the app, so leaving the page does not lose sight of it. Not persisted.

| Field | Type | Description |
|---|---|---|
| `state` | `'idle' \| 'running' \| 'done' \| 'error'` | The latest run. `done` and `error` go back to `idle` after three seconds |
| `job` | `string \| null` | Which button started it, so that only that one reports the outcome |
| `progress` | `{ current, total, title, indexed, failed }` | The entry being read, and the tallies so far |
| `failures` | `Record<string, string>` | Entries the latest run could not read, and why |
| `entryRun` | `{ id, error } \| null` | The entry being updated on its own |

`run(task, job)` and `abort()` are for the journal, `runEntry(id, task)` and `stopEntry()` for one entry. The task is passed in, usually `journalStore.processEntries` or `reindexEntry`.

### `contextStore`

What the companion reads: the writer's `notes`, and `injection`, a map from item id to whether it is chosen and in what place. The items nopy supplies have fixed ids (`SYSTEM_PROFILE_ID`, `SYSTEM_INDEX_ID`). Without a saved choice, the profile and the recent entries are on, in that order.

- **`loadContext()`** — from IndexedDB, or from `context/` in the journal folder when IndexedDB holds nothing.
- **`addNote`, `updateNote`, `deleteNote`** — change the notes and their files.
- **`applyShelf(orderedIds)`** — the whole choice in one step: these items, in this order. Everything else is off.

The id says what a note is; its title and file can change. Notes use `saveToDiskAndReconcileFilename()` in `src/stores/diskSync.ts`, as entries do, to save a file and take over the name it was given.

### `modelCatalogStore`

How much text each hosted model can take. `ensure()` reads a saved copy of the public LiteLLM list. When that is a week old or missing, it fetches the list from GitHub, but only if the chosen provider is hosted and set up (`isLlmConfigured`), and never in private mode. The rule is in the store, so a caller cannot forget it. Until the list may be fetched `loaded` stays false, so that the next `ensure()` notices a provider set up in the meantime. `recordLiveWindows()` keeps what a provider reports about its own models, which comes first. `contextWindowFor(id)` answers from both. If neither knows, `getModelContextWindow()` in `src/services/models.ts` has a table and a safe default.

### `notificationStore`

The notices on show. `push({ kind, title, message })` adds one, which goes by itself after 8 seconds for an error, 3 for a success and 4 for information, unless `ttlMs` says otherwise. `dismiss(id)` removes one. Not persisted.

### `journalNavStore`

Session-only memory of where the reader is in the journal: the last month scroll viewed, its scroll offset, and the entry to reveal when returning from the editor. Not persisted; cleared by `switchJournal`. Components write to it from effects and handlers via `getState()` so scroll-time writes never trigger re-renders.

The sorted, year/month-bucketed view of `entries` is not stored; it is derived by `src/services/journalBooks.ts` and memoised per entries-array identity (`getJournalIndex`).

### `navigationStore`

Session-only mirror of the router's history, so the UI can tell whether history Back stays inside the app and which page it lands on. The router is the back stack; this store only watches it (`src/app/HistoryMirror.tsx`, mounted first in `AppShell`, calls `sync(location, type)` on every route change).

| Field | Type | Description |
|---|---|---|
| `entries` | `{ key, pathname, root }[]` | One per history entry the session has seen |
| `index` | `number` | Position of the current page in `entries` |

`root` marks a page chosen from the Sidebar or BottomNav (their links navigate with `ROOT_STATE`) or the page the session started on; a redirect (`REPLACE`) inherits it. A root page never shows the back arrow. Selectors: `selectCanGoBack`, `selectPrevious`. A `PUSH` after a Back discards the forward entries and their page memory, like the browser does. `clear()` (on journal switch) keeps only the current page, as a root.

### `pageMemoryStore`

Session-only memory of what a page looked like when the reader left it, keyed by the router's `location.key`: a scroll offset and named values. Because each history entry has its own key, history Back restores the page exactly as it was, while a fresh visit (a new push) starts clean. Components use it through `useRememberedState` and `useRememberedScroll` (`src/hooks/usePageMemory.ts`); nothing subscribes to `pages`, so scroll-time writes never re-render. All entries remembers search, year, month, the expanded row and scroll; Insights remembers range, offset and scroll; the other pages remember scroll. The month scroll keeps its own month-keyed memory in `journalNavStore`.

---

## Boundary rules

These rules keep stores decoupled and mutations auditable:

1. **Stores only cross-talk via action methods.** If `profileStore` needs to update entries, it calls an action such as `useJournalStore.getState().applyProcessedMetadata(results)` — it does not call `useJournalStore.setState(...)` or write to IndexedDB directly.

2. **Components never call `setState` on a store.** Components call store actions. If the action doesn't exist, add it to the store.

3. **Components read via selectors, not full destructure.** Use `const entries = useJournalStore(s => s.entries)` to subscribe to only the fields you need. This prevents unnecessary re-renders.

4. **Store actions are the only write path.** If a mutation bypasses the store (e.g. a component calling `set('nopy-entries', ...)` directly), errors, logging, and side effects (like `lastError`) will not fire.

---

## Persistence strategy

| Store | Mechanism | Key(s) |
|---|---|---|
| `journalStore` | `idb-keyval` (manual `get`/`set` in actions) + Tauri `writeTextFile` | `nopy-entries` + `.md` files on disk |
| `profileStore` | `idb-keyval` (manual) + Tauri `writeTextFile` | Selected version: `nopy-profile` + `profiles/profile.json` + `profiles/psychological-profile.md`. History: `nopy-profile-history` (meta list) + `nopy-profile-version:<id>` per version, mirrored as `profiles/history/<id>.json` (+ `.md`) |
| `chatStore` | `idb-keyval` (manual) + `chatPersistence.ts` | `chat:meta` + `chat:session:{id}` per session, and `chat.ndjson` up to two seconds later |
| `contextStore` | `idb-keyval` (manual) + `contextPersistence.ts` | `nopy-context-notes` + `context/*.md`, `nopy-context-injection` + `context/manifest.json` |
| `modelCatalogStore` | `idb-keyval` (manual) | `nopy-litellm-windows`, `nopy-provider-windows` |
| `settingsStore` | Zustand `persist` middleware, in local storage | `nopy-settings` |
| `indexingStore` | None (session only) | — |
| `notificationStore` | None (session only) | — |
| `pendingEntryStore` | None (session only) | — |
| `journalNavStore` | None (session only) | — |
| `navigationStore` | None (session only) | — |
| `pageMemoryStore` | None (session only) | — |

Every mutation writes the full value back. There is no partial update. Files are written at once, except `chat.ndjson`, which waits for two quiet seconds.

See `docs/architecture/data-pipeline.md` for the detailed three-layer write path and `docs/architecture/filesystem-layer.md` for the disk I/O specifics.

---

## Error handling

Disk and network operations can fail. The `lastError` pattern surfaces these failures to the UI:

1. `journalStore`, `profileStore` and `contextStore` have a `lastError: string | null` field and a `clearLastError()` action.
2. When saving a file fails, the action keeps the text in memory and IndexedDB, sets `lastError` to a message for the writer, and throws the error again so that callers can react (`EntryEditor` then does not say "Saved").
3. `EntryEditor` and `ProfileView` show their store's `lastError` where the writer is working. A save that fails after the writer has left the entry gets a notice instead (`src/services/pendingSaves.ts`).
4. The next change to an entry, a note or the profile clears `lastError`.

`chatStore` has no `lastError`. A reply that failed says so on the reply itself, and conversations that could not be saved are tried again with the next change and when the window closes. Failed updates of insights are in `indexingStore`.

---

## File reference

| Concern | File |
|---|---|
| Journal entries store | `src/stores/journalStore.ts` |
| Profile store | `src/stores/profileStore.ts` |
| Chat sessions store | `src/stores/chatStore.ts` |
| What the writer last said, and the order of the list | `src/services/lastSaid.ts` |
| Links between conversations and entries | `src/services/conversationLinks.ts` |
| Entry waiting for the companion | `src/stores/pendingEntryStore.ts` |
| Settings store | `src/stores/settingsStore.ts` |
| Updates of insights | `src/stores/indexingStore.ts` |
| What the companion reads | `src/stores/contextStore.ts` |
| Model context windows | `src/stores/modelCatalogStore.ts` |
| Notices | `src/stores/notificationStore.ts` |
| Saving a file and keeping its name | `src/stores/diskSync.ts` |
| Opening and changing journal | `src/services/journalSwitch.ts` |
| Journal navigation memory | `src/stores/journalNavStore.ts` |
| History mirror (back arrow) | `src/stores/navigationStore.ts`, `src/app/HistoryMirror.tsx` |
| Per-page memory (filters, scroll) | `src/stores/pageMemoryStore.ts`, `src/hooks/usePageMemory.ts` |
| Journal books index (derived) | `src/services/journalBooks.ts` |
| Store types | `src/types/journal.ts`, `src/types/profile.ts`, `src/types/chat.ts`, `src/types/settings.ts` |
