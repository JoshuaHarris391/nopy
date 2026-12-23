# Data Pipeline

How a journal entry moves between disk, IndexedDB, and the UI — and where validation and AI processing fit in.

**Contents**

- [New dev walkthrough](#new-dev-walkthrough) — start here if you are new to the codebase
- [Markdown format](#markdown-format) — file layout, serialisation, and parsing rules
- [Disk I/O](#disk-io) — reading, validating, and writing `.md` files
- [IndexedDB layer](#indexeddb-layer) — the `idb-keyval` cache and its keys
- [Zustand stores](#zustand-stores) — in-memory state and write paths
- [Sync and reconciliation](#sync-and-reconciliation) — merging disk and cache
- [AI processing](#ai-processing) — entry indexing and profile generation
- [Chat persistence](#chat-persistence) — persisting chat history to disk
- [Operational notes](#operational-notes) — journal switching and known gaps
- [File reference](#file-reference) — where each concern lives in the code

---

## New dev walkthrough

If you are reading this file for the first time, start here. The rest of the doc is reference-level detail you can drill into once you have the mental model.

### The mental model

Nopy is a journaling app. Every entry is a plain markdown file that lives in a folder on the user's computer. That folder is "the journal." The user picks where it lives when nopy first starts, and can change it in Settings.

There are three places where entry data exists at any given moment:

1. **On disk** — the `.md` files. This is the real, canonical data. If nopy disappeared tomorrow, the user still has their journal.
2. **In IndexedDB** — the browser's local database. This is a cache. In a browser, where there is no folder, it is the only lasting copy.
3. **In memory** — Zustand stores that React components read from to render the UI.

```
┌─────────────┐   sync / load    ┌────────────┐   loadEntries   ┌──────────┐
│  .md files  │ ───────────────> │ IndexedDB  │ ──────────────> │ Zustand  │
│  (on disk)  │ <─────────────── │ idb-keyval │ <────────────── │  stores  │
└─────────────┘  save / write    └────────────┘   persist       └────┬─────┘
                                                                     │
                                                                     v
                                                                ┌─────────┐
                                                                │   UI    │
                                                                └─────────┘
```

The golden rule: **disk is the source of truth.** IndexedDB and memory are both just faster copies of it. There are no file watchers and no sync timers — writes happen on save, and reads happen when a journal is opened or the user presses Sync.

### What a markdown file looks like

```
---
id: "5f8b-..."
title: "Morning pages"
createdAt: "2026-04-10T09:00:00.000Z"
updatedAt: "2026-04-10T09:15:00.000Z"
tags: ["focus","planning"]
indexed: true
mood: {"value":7,"label":"good"}
summary: "Short AI-generated summary"
---

The actual thing the user wrote goes here.
```

Each file has a frontmatter block between `---` fences followed by the body. The frontmatter is **real YAML**, serialized and parsed by the `yaml` library. See [Markdown format](#markdown-format) for the exact rules and `docs/architecture/filesystem-layer.md` for the full disk I/O reference.

### The lifecycle of an entry

**When the user opens the app** → on the desktop, `Launch` opens the only journal nopy knows, or asks which one. Either way `switchJournal()` empties the caches and reads the folder again, so what is on screen is what is on disk. See [Journal switching](#journal-switching). In a browser there is no folder, and `journalStore.loadEntries()` reads the entries out of IndexedDB. See [`loadEntries`](#loadentries).

**When the user clicks "Sync"** → `syncFromDisk()` walks the journal directory, reads every `.md` file, parses each one, and reconciles the results against whatever is in memory. Entries are matched by id, and where the two differ the file wins, unless the entry has a change that is not in its file yet. See [Sync and reconciliation](#sync-and-reconciliation).

**When the user types in the editor** → the EntryEditor saves 1.5 seconds after a pause, at least every 3 seconds while typing, and whenever the entry is left. A save calls `updateEntry()`, which updates in-memory state at once, then writes IndexedDB and the markdown file. See [Writing entries](#writing-entries).

**When the user clicks "Update insights" on Insights** → entries that were never indexed, have no usable record, or were rewritten since are sent to the lightweight model one at a time, oldest first. Each response is parsed by a tolerant Zod schema, then checked locally (closed vocabularies, verbatim quotes, roster leakage, confidence floor) and repaired through up to three retries before the structured record is written into the entry's frontmatter. See [AI entry processing](#ai-entry-processing).

**When the user asks for a profile** ("Write my profile" the first time, "Generate" after that) → nopy takes the entries chosen under "Entries to include", works out statistics and a corpus report from their records, has the lightweight model write the summary, has the main model write or revise the full text, and keeps the result as a new version. It uses the insights there are and never updates them. The entries themselves are never sent to the profile steps, but the records hold their titles and short quotes from them. See [profile generation](#profile-generation).

### The validation layer

Three Zod schemas sit at the main trust boundaries, so that text from a file or a model is checked before nopy uses it.

| Schema | Guards | Behaviour |
|---|---|---|
| [`FrontmatterEntrySchema`](#frontmatter-validation) | Data coming in from disk | Lenient on shape (fields optional), strict on types. Bad frontmatter loads the whole file as an entry's text, with no metadata. |
| [`EntryRecordCoercedSchema`](#coercion-rules) | AI responses for entry indexing | Most forgiving of the three — every field falls back to null/empty so one bad field never fails the entry; closed vocabularies are enforced afterwards by local guards. |
| `ProfileResponseSchema` | AI response for the narrative profile | Strict. |

### Things that might trip you up

- **No file watchers.** If the user edits a file in another editor, nopy will not notice until the next sync. See [Operational notes](#no-file-watchers).
- **No atomic writes.** Memory, IndexedDB, and disk writes happen in sequence. If the disk write fails after the IndexedDB write succeeds, the cache stays ahead of the file until a later save works. See [Write ordering](#write-ordering-and-atomicity).
- **Journal switching wipes the cache.** Picking a new journal folder clears IndexedDB entirely and hydrates fresh from the new directory. See [Journal switching](#journal-switching).
- **AI processing is sequential.** The indexing loop processes entries one at a time, not in parallel, for rate-limit safety.

---

The rest of this document is the reference-level detail: exact field tables, file formats and write paths. Use it when you need to touch one of these areas, not as a first read.

## Markdown format

Every entry file has frontmatter wrapped in `---` fences, followed by a blank line, then the body. See the example in [What a markdown file looks like](#what-a-markdown-file-looks-like).

Two rules define the format:

- **Values are standard YAML.** The serialiser uses `yaml.stringify()` and the parser uses `yaml.parse()` from the `yaml` library. Strings, arrays, objects, and multi-line values are all handled by the library.
- **The parser splits on `---` fences, then parses YAML.** See `parseMarkdown()` in `src/services/fs.ts`. The regex `/^---\n([\s\S]*?)\n---\n\n?([\s\S]*)$/` splits the file into frontmatter and body, then `yaml.parse()` handles the frontmatter block. Malformed YAML falls back to treating the file as plain markdown: all of it, frontmatter text included, becomes the body.

For the full disk I/O reference, see `docs/architecture/filesystem-layer.md`.

### What gets written

`entryToMarkdown()` always writes `id`, `title`, `createdAt`, `updatedAt`, `tags`, `indexed` and `indexVersion`. `mood` (with `moodSource`), `summary`, `indexModel`, `indexedHash` and the nested `insight` record are written only when present. The one exception is a mood the writer cleared, written as `mood: null` with `moodSource: writer` so the next indexing run does not fill it in. For a v2-indexed entry `tags` holds the closed domains vocabulary; legacy entries keep their free-text tags until re-indexed.

## Disk I/O

Entry and profile files are read and written in `src/services/fs.ts`: entry writes (`saveEntryToDisk`, `deleteEntryFromDisk`), entry reads (`loadEntriesFromDisk`), the selected profile (`saveProfileToDisk`) and the profile history (`saveProfileVersionToDisk`, `loadProfileHistoryFromDisk`, `deleteProfileVersionFromDisk`), plus `revealEntryOnDisk` for "Show in Finder" in an entry's menu ("Show in folder" on other systems). `profileStore.loadProfileFromDisk()` reads the selected profile, `chatPersistence.ts` owns `chat.ndjson`, and `contextPersistence.ts` owns the `context/` folder. Everything goes through Tauri's filesystem and opener plugins. [`filesystem-layer.md`](filesystem-layer.md) lists what is in the folder.

### Reading entries

`loadEntriesFromDisk()` walks the journal directory and builds a `JournalEntry[]`:

1. `readDir(journalPath)` lists the directory.
2. For each `.md` file, `readTextFile` loads the contents.
3. [`parseMarkdown()`](#markdown-format) splits it into `{ frontmatter, content }`.
4. [`FrontmatterEntrySchema.safeParse(frontmatter)`](#frontmatter-validation) validates the frontmatter. On failure, a warning is logged and the file is treated as if it had no frontmatter: no word is lost, but the frontmatter text becomes part of the body, and the entry gets a fresh id.
5. Fields are filled in with fallbacks: missing `id` gets a fresh UUID, missing timestamps fall back to a date parsed from the filename or the present time, missing tags default to `[]`, missing `indexed` defaults to `false`, a missing `indexVersion` reads as `1` when the entry is indexed (legacy summary-only) and `0` otherwise. An `insight` block that fails validation is dropped to `null` with a console warning naming the file and the issues; the entry then counts as stale, and "Update insights" on Insights reads it again.
6. The result is sorted by `createdAt` descending.

**Plain markdown imports are supported transparently.** The parser returns an empty frontmatter object, the empty object passes the (all-optional) schema, and `loadEntriesFromDisk` infers the title from the filename, without a leading date, and uses the entire file as the body. Dropping a bare `.md` file into the journal directory and clicking Sync is a first-class import flow.

### Frontmatter validation

`FrontmatterEntrySchema` (`src/schemas/frontmatter.ts`) is the boundary between untrusted disk data and in-memory state:

| Field | Type | Default |
|---|---|---|
| `id` | `string` (optional) | — |
| `title` | `string` (optional) | — |
| `createdAt` | `string` (optional) | — |
| `updatedAt` | `string` (optional) | — |
| `mood` | `MoodScoreSchema \| null` (optional) | — |
| `moodSource` | `'writer' \| 'indexer' \| null` (optional) | `null`. With a mood, a missing source is treated as writer-rated. `writer` with an empty mood means the writer cleared it |
| `tags` | `string[]` (optional) | `[]` |
| `summary` | `string \| null` (optional) | — |
| `indexed` | `boolean` (optional) | `false` |
| `indexVersion` | `number` (optional) | derived on load, see above |
| `indexModel` | `string \| null` (optional) | — |
| `indexedHash` | `string \| null` (optional) | `null` when missing or unreadable; the entry then counts as current |
| `insight` | `EntryInsightSchema \| null` (optional) | `null` on validation failure (`.catch`) |

Every field is optional so that an empty frontmatter block (plain markdown imports) still parses successfully. UUID and ISO datetime formats are intentionally not enforced — legacy entries may have non-standard values, and `loadEntriesFromDisk` handles missing fields with its own fallbacks.

The schema is **strict about shape**, though: if `mood` is present it must be a valid `MoodScore`, and if `tags` is present it must be an array of strings. A corrupted file with `mood: "bad"` won't silently become an entry with garbage mood data — it will fail validation and load as plain markdown.

### Writing entries

Every [store mutation](#journalstore) that changes an entry, including indexing and sync write-back, goes through `writeEntry()` in `journalStore.ts`, which queues a call to `saveEntryToDisk()`. File work runs one job at a time, and the entry is read when its turn comes, so a queued write always carries the latest text and the file name the previous write settled on.

**File names**

- A file is named from the entry's title. With no title it is named from the entry's own date: `2026-12-23.md`.
- If the name is taken, a number is added: `2026-12-23-2.md`. An entry never writes over another entry's file, and the writer is not asked anything.
- An entry keeps its file name, number included, while its title (or, with no title, its date) stays the same. When that changes, the new file is written before the old one is removed.
- An empty title is saved as empty and loads back as empty. On screen and in prompts, `entryTitle()` (`src/utils/entryTitle.ts`) uses the date instead. In a sentence, `entryInWords()` says "today’s entry", also for an entry whose title is only the date in its file name.

**When the editor saves**

| Moment | How |
|---|---|
| 1.5 seconds after the last keystroke | `useAutosave` |
| Every 3 seconds while typing without a pause | `useAutosave` |
| `Cmd/Ctrl+S` | at once |
| Leaving the entry, by any route | on unmount, or when the route moves to another entry |
| The page is hidden (`visibilitychange`, `pagehide`) | `useAutosave` |

Each open page has its own draft with its own entry id, so a late save always lands in the entry it was typed in. A save puts the text in the store before it waits for anything. A save that runs on the way out never navigates. A new page with no title, text or mood is not saved.

**Leaving nopy**

| Way out | What is saved |
|---|---|
| Closing the window | Everything. `src/services/pendingSaves.ts` holds the window for the save, for 3 seconds at most, and the app ends with it |
| `Cmd+Q`, or Quit in the menu bar (macOS) | Everything, the same way. `src-tauri/src/lib.rs` replaces the default menu's Quit item with one that asks the window to close. If the page has not answered after 5 seconds, nopy quits anyway |
| Quit in the Dock's menu or the app switcher, logging out, shutting down (macOS) | What was already saved. The system ends the app without asking the window, so up to about 3 seconds of typing can be lost |

Windows and Linux keep Tauri's default behaviour, where closing the window is the way out.

**When a save fails**

While the entry is open, the error bar above it gives the reason. If the writer has already left, `noticeFailedSave()` puts up a notice naming the entry instead, one per entry. It stays until it is dismissed or the editor saves the entry. The words stay in the store, and the next change to the entry tries again.

## IndexedDB layer

Nopy uses [`idb-keyval`](https://github.com/jakearchibald/idb-keyval) as a thin key-value wrapper over IndexedDB. There is no schema, no migrations, no transactions beyond individual `get`/`set` calls.

| Key | Value | Owner |
|---|---|---|
| `nopy-entries` | `JournalEntry[]` | [`journalStore`](#journalstore) |
| `nopy-profile` | `PsychologicalProfile` (the selected version) | [`profileStore`](#profilestore) |
| `nopy-profile-history` | `ProfileVersionMeta[]` (newest first) | [`profileStore`](#profilestore) |
| `nopy-profile-version:<id>` | `PsychologicalProfile` (one kept generation) | [`profileStore`](#profilestore) |
| `nopy-context-notes` | `ContextNote[]` | `contextStore` |
| `nopy-context-injection` | `ContextInjection[]`: what the companion reads, and in what order | `contextStore` |
| `nopy-litellm-windows` | The public list of context windows, and when it was fetched | `modelCatalogStore` |
| `nopy-provider-windows` | Context windows the providers reported | `modelCatalogStore` |
| `chat:meta` | `ChatSessionMeta[]` | [`chatStore`](#chatstore) |
| `chat:session:{id}` | `ChatSession` | [`chatStore`](#chatstore) |

Settings are not here: they are in the browser's local storage, under `nopy-settings`.

Every mutation writes the full value back. There is no partial update. If a write throws, the calling store method propagates the error — there is no optimistic rollback.

## Zustand stores

### `journalStore`

The central store for entries. Its methods form a consistent write path: every mutation updates in-memory state at once, then writes IndexedDB and queues the file.

| Method | Memory | IndexedDB | Disk |
|---|---|---|---|
| `loadEntries()` | set from cache | read | — |
| `addEntry(entry)` | prepend | write | write |
| `updateEntry(id, updates)` | merge, bump `updatedAt` | write | write |
| `deleteEntry(id)` | remove | write | delete |
| [`syncFromDisk()`](#sync-and-reconciliation) | reconcile | write | read (+ write-back) |
| [`processEntries(...)`](#ai-entry-processing) | set metadata, mark indexed | write | write each |

#### `loadEntries`

Reads `nopy-entries` from IndexedDB and puts it in state, with no file I/O. Pages that need entries call it through `useEnsureEntriesLoaded` while `loaded` is false. In the desktop app it runs during a [journal switch](#journal-switching), just after the cache was emptied, and the sync that follows brings the entries in.

#### Writing entries

`addEntry`, `updateEntry`, and `deleteEntry` all update memory first, then write IndexedDB and queue the file work side by side. The file work is [`saveEntryToDisk`](#writing-entries) or `deleteEntryFromDisk`.

#### Write ordering and atomicity

The three-layer write is **not atomic.** If the disk write fails, the cache is ahead of the file. The store remembers which entries are in that state, and [sync](#sync-and-reconciliation) keeps the app's copy of them until a later save succeeds. That memory lasts until the journal is closed or switched. Switching journals waits up to 3 seconds for queued writes first.

### `profileStore`

Holds the **selected** `PsychologicalProfile` plus the list of every kept version (`versions`), and runs profile generation. `selectVersion(id)` and `deleteVersion(id)` manage the history; the selected version is the one the companion reads.

#### Profile generation

`generateProfile()` works from the records there are and never updates insights itself:

1. **Local stats** — `computeLocalStats()` calculates average mood, journaling streak (stored with the profile, not shown), average entry length, and reflection depth. No API call.
2. **Corpus report and summary profile** — `buildCorpusReport()` computes monthly rollups, the people roster, recurring phrases, predictions and safety flags from the records (no call); `generateProfileFromEntries()` then sends that report plus brief records to the lightweight model and returns structured themes, cognitive patterns, strengths, growth areas, and emotional trends. Validated with `ProfileResponseSchema`.
3. **Full profile** — `generateFullProfile()` sends the corpus report and rendered index records (never entry bodies) to the main model and returns a 2000–3500 word clinical markdown document; in incremental mode it sends the selected prior profile and only the records that profile has not seen, or saw before the entry was rewritten. A profile remembers this in `analyzedEntryIds` and `analyzedHashes` (entry id to the `indexedHash` it read). Where a fingerprint is missing, as in profiles from an older nopy, the entry counts as read, and the next revision fills it in. A bad `analyzedHashes` is ignored, and an older nopy ignores the field and drops it when it saves that profile again. Not validated — the output is a free-form markdown string. The record tiers and budget fitting are described in [`llm-pipeline.md`](llm-pipeline.md#profile-generation).
4. **Persist** — merges everything into a new `PsychologicalProfile` version (with `id`, `createdAt`, the `scope` it was generated from, and `basedOn` when it revised the selected version), keeps it under `nopy-profile-version:<id>` and `profiles/history/<id>.json` (+ `.md`), adds it to `nopy-profile-history`, then selects it: `nopy-profile`, `profiles/profile.json` and `profiles/psychological-profile.md` always hold the selected version, which is what the companion reads. Earlier versions are never overwritten; the Profile page can put any of them back in use or delete the ones not in use. The one in use can be deleted when it is the only one, which removes the profile from IndexedDB and from the `profiles/` folder.

   Before step 1 the entry list is narrowed by the Profile page's **scope** setting (all entries, newest N, or last N months), so stats, the corpus report and both LLM passes see the same scoped list. On the page the setting is called "Entries to include". A revision is only attempted when the selected version was generated under the same scope.

Each step updates `phase` and `progress` in the store so the UI can show a progress bar. The phases read "Reading your entries", "Finding what recurs", "Writing the full profile" and "Saving". If only the full text fails, the rest is kept as a version, with the previous full text if there was one, and `lastError` says so. `generating` stays true for two seconds after a run, so that its last words can be read; `ending` is true for those two seconds, when there is nothing left to stop. `lastError` keeps the reason a run failed until the next one. The store owns the run: only one can be in progress, leaving the Profile page does not stop it, and `stopGenerating()` ends it from any page. A stopped run sends nothing more and saves no profile, so the selected version stays as it was. Turning on private mode stops both the profile and any indexing. Switching journal stops the profile, so it cannot be saved into the next one.

### `settingsStore`

Provider keys and models, the journal path and recent journals, theme, private mode and what the writer last chose on each page. Zustand's `persist` middleware keeps it in local storage under `nopy-settings`, with a version number and a `migrate` function. Nothing in the journal folder holds settings or keys.

### `chatStore`

Chat sessions are stored one per key (`chat:session:{id}`) with a separate `chat:meta` index listing all sessions. This splits large session histories into per-session records so the meta list stays small for the sidebar.

## Sync and reconciliation

`syncFromDisk()` is the merge function between the in-memory cache and the on-disk state. It is called from the Sync button in the journal's header (`JournalHeaderActions`) and during a [journal switch](#journal-switching), which includes every launch of the desktop app.

Steps:

1. Wait up to 3 seconds for queued writes, then load all entries from disk via [`loadEntriesFromDisk`](#reading-entries).
2. Index both sides by `id`, and disk entries also by `title.toLowerCase()`.
3. If two files carry the same frontmatter `id` (a copied file, or a rename whose old file survived), only the most recently updated one is loaded, no write-back is attempted for that id, and `lastError` names both files so the writer can delete one. Otherwise, a disk entry that matches a memory entry by id replaces it if anything in it differs. **The file wins, whatever the two `updatedAt` values say.** Disk entries with no match are added, and memory entries whose id is not on disk are dropped; one whose title is on disk under another id is not counted as removed. The exception to all of this is an entry whose latest version has not reached its file: the memory copy is kept.
4. Sort the merged result by `createdAt` descending and write it to IndexedDB.
5. **Write-back pass:** every disk entry that was new to memory is saved back to its file. This is how a plain-markdown import gets its frontmatter and its fresh UUID. After a journal switch memory starts empty, so the pass covers every entry in the folder. The write-back names the file after the entry's title, so an import like `My Day.md` becomes `my-day.md`; the new name is stored in the entry's `sourceFilename`. An entry matched by id also adopts the filename found on disk. Every later save targets that name; a stale one would make the next save start a second file.
6. Return `{ added, updated, removed }` counts for the UI to show.

So an edit made in another program is picked up on the next sync.

## AI processing

### AI entry processing

When the user clicks "Update insights" on Insights, "Rebuild all insights" in Settings (which asks first), or "Update insights for this entry" in an entry's menu, the [selected entries](#which-entries-an-update-covers) are sent to the lightweight model one at a time, oldest first:

```
journalStore.processEntries(config, mode, onProgress, signal)
  └─ processAllEntries(entries, config, mode, onProgress, signal, { onRecord })
       ├─ mode: 'needed' | 'all'
       └─ for each entry sequentially:
            hints = buildIndexHints(...)                 ← stated mood, people roster, recurring phrases
            processEntry(entry, config, signal, hints)
              ├─ provider call (lightweight slot, max 8000 output tokens)
              ├─ parseLLMJson(response, EntryRecordCoercedSchema)   ← tolerant Zod
              ├─ finaliseRecord(...)                                ← vocabularies, verbatim quotes, roster, confidence floor
              └─ findRecordProblems(...) → repair retry (max 3)
            onRecord → journalStore.applyProcessedMetadata(this entry)
              ├─ writer's mood kept, cleared ones too; indexer mood refreshed
              ├─ tags ← domains, summary, insight, indexVersion, indexModel, indexedHash
              ├─ IndexedDB write
              └─ disk write (frontmatter); the returned filename is stored in sourceFilename
```

Entries are processed **sequentially, not in parallel**, so the roster and recurring phrases accumulate in the order the writer lived them and rate limits stay predictable.

Each entry is **saved as soon as its record comes back**, so a stopped run or a closed app keeps what was finished. A failure on one entry is recorded with its reason and the run continues; a provider error that would fail every entry (bad key, rate limit, no connection) stops the run. Nothing is swallowed: the outcome, including which entries failed and why, is shown to the writer. A record whose markdown file could not be written counts as a failure and is put in `lastError`, because the cache is rebuilt from disk when the journal is reopened.

The full record shape, the hints, the guards and the repair loop are described in [`llm-pipeline.md`](llm-pipeline.md#entry-indexing).

#### Which entries an update covers

Updating is always something the writer asks for. The mode decides which entries a run reads:

| Mode | Entries | Used by |
|---|---|---|
| `needed` | Every entry for which `needsInsight(entry)` is true | "Update insights" on Insights |
| `all` | Everything | "Rebuild all insights" in Settings |

`needsInsight()` (`src/services/entryRecords.ts`) is true for an entry that has text and was never indexed, has a stale record (`isStaleIndex()`), or was rewritten since (`isInsightOutdated()`). Until such an entry is read again, its old record stays visible and in use.

**The fingerprint.** `processEntry()` returns `indexedHash`, a short hash of the text it sent (`src/utils/contentHash.ts`), and it is stored with the record in memory and in the frontmatter. An entry is outdated when the hash of its text now is different. It is the hash of the text that was *sent*: if the writer typed more before the answer came back, the entry is outdated straight away.

- Only the body counts. A change of title, mood or date does not, and neither does space at the end of a line or of the text.
- An edit made in another program is caught on the next sync.
- An entry with no fingerprint, because an older nopy indexed it or last saved it, counts as current.
- The hash of an entry is worked out once per entry object and remembered, so asking about a whole journal is quick.

#### Coercion rules

`EntryRecordCoercedSchema` (`src/schemas/journal.ts`) is deliberately forgiving with AI output. Where the model drifts, the schema falls back rather than rejecting the whole response, and the local guards decide what survives:

| Field | Drift | Repair |
|---|---|---|
| `mood.value` | Out of range (e.g. `99`) or non-numeric string | Coerce to number, clamp to 1–10, fall back to `5` |
| `mood.label` | Unknown label | Fall back to `"neutral"` |
| `domains`, `revelations`, `unclassified` | Bare string instead of array | Wrap in `[string]`; anything unparseable becomes `[]` |
| Any enum-valued field (emotions, interaction, coping, …) | Term outside the closed list | Routed by `applyVocabularies`: near-miss → canonical term, else `other` or dropped, and the raw term is kept in `unclassified` |
| `states.<key>` | Missing or malformed | `{ value: null, confidence: null, evidence: null }`; every one of the seven keys is always present |
| Any nested object (`focalEvent`, `prediction`, `body`, `safety`) | Missing or malformed | Null / empty defaults |
| `summary` | Missing or empty | Accepted by the schema, then flagged by `findRecordProblems` so the model is asked again |

Unparseable JSON throws an `LLMParseError`; the indexer feeds the zod issues (as `path: message` lines) back to the model in the repair prompt.

### AI profile generation

Covered in [`profileStore` → Profile generation](#profile-generation).

## Chat persistence

Chat sessions are persisted to `{journalPath}/chat.ndjson` so conversations survive IndexedDB clears and travel with the journal folder. The file is newline-delimited JSON: one session per line, no envelope. While a journal is open the persistence is **one-way: app → disk.** IndexedDB is what nopy reads and changes; the file is read when a journal is opened, or when IndexedDB holds no conversations.

### File structure

```
{"id":"uuid-1","title":"Morning reflection","messages":[{"id":"...","role":"user","content":"...","timestamp":"..."}],"summary":null,"createdAt":"...","updatedAt":"...","status":"active","entryId":"uuid-of-the-entry","entryContextRef":"2026-04-03.md"}
{"id":"uuid-2","title":"Evening recap","messages":[...],"summary":null,"createdAt":"...","updatedAt":"...","status":"active","entryId":null,"entryContextRef":null}
```

Each non-empty line is one `ChatSession` (after `stripForDisk` filtering). The loader parses line-by-line and skips malformed lines with a warning, so a single corrupt session cannot lose every other one. Skipped lines are remembered and written back unchanged by every save, so they stay recoverable by hand. Writes still rewrite the whole file — this is one-session-per-line for **read tolerance**, not append-only. An empty session list writes a zero-byte file (preserving "user deleted everything" intent on next load).

`entryContext` (the full journal entry text) is **not** stored. Instead, `entryId` names the linked entry and `entryContextRef` holds its filename. `namedByWriter` is `true` when the writer typed the title. This keeps the file small and avoids stale duplicates — the entry content is already on disk as a `.md` file.

### Migration from legacy `chat.json`

Older versions wrote a single pretty-printed JSON object (`{ version, updatedAt, sessions: [...] }`) to `chat.json`. On first load after upgrade, `loadChatFromDisk` calls `migrateLegacyChatJson()`:

1. If only `chat.json` exists → parse it, write the equivalent `chat.ndjson`, delete `chat.json`.
2. If both files exist → leave both in place and log a warning. This is defensive: the legacy file could be a user-restored backup.
3. If only `chat.ndjson` (or neither) exists → no-op.

The migration is wrapped in a try/catch — if writing the new file fails, the legacy file is **not** deleted, and the next startup retries. There is no half-migrated state.

### Write path (cache → disk)

Every change to the list of conversations or to a conversation's messages also calls `_persistToDisk()`, which reads all full sessions from IDB and passes them to `scheduleChatSave()`. The save is **debounced by 2 seconds** — rapid sequential writes (e.g. `finalizeStreamingMessage` followed immediately by `updateSessionTitle`) collapse into a single disk write.

`updateStreamingMessage` (the high-frequency, in-memory-only streaming update) does **not** trigger a disk write. While a reply arrives, the conversation is saved every 5 seconds, and once more when the window closes.

**A reply that was cut short.** On disk, a reply still arriving is written as one that ended early: with its words and `"unfinished": "stopped"`, or left out when no word had arrived. If nopy closes then, the file already says what happened; if not, the finished reply replaces it. In IndexedDB it keeps its `streaming` flag, so `loadSession()` treats a `streaming` message that no reply is filling the same way.

**A reply that failed** is saved with what had arrived, `"unfinished": "failed"`, and the message shown to the writer in `error`. Only `content` is ever sent to a provider. v0.11 ignores both fields and keeps them when it saves; it shows a reply that failed before its first word as an empty one. In the other direction, v0.11 saved the error message as the reply's text with no mark. Such a reply is left as it is, because its words are no proof that it was an error.

The debounce module (`chatPersistence.ts`) exposes `flushChatSave()` to force an immediate write, used during a journal switch and when the window closes.

### Startup fallback (IDB → disk)

`loadSessionList()` checks IndexedDB first. If the `chat:meta` key is empty or missing, it falls back to reading `chat.ndjson` from disk and populating IndexedDB from it. This handles:

- First launch after an IndexedDB clear
- Opening a journal folder on a new machine
- Switching to a journal that already has a `chat.ndjson`

### Conversations and their entries

A conversation is linked to its entry by `entryId`, which survives a new title or file name. On a conversation, `null` means it has no entry or none was found; a missing field means it was saved by v0.11 or earlier and has not been matched yet.

**Matching older conversations.** `loadSessionList()` matches every conversation without the field: by `entryContextRef` against the entries' file names, then by title when exactly one entry has it. The title comes from the saved copy, or from the first message (`Let's talk about "…"`) when the file held no copy. The result, `null` included, is saved, so each conversation is matched once. Because `null` is final, nothing is recorded until entries are loaded and there is at least one. If the conversation list loads first, `chatStore` matches when the entries arrive.

**The entry's text.** `refreshEntryContext()` runs when a conversation is opened from its entry and before every request. A linked conversation uses the entry in the journal, found by `entryId`, or nothing when the entry is gone. A conversation that was never matched to an entry uses its own copy, `entryContext`, or else the `.md` file named by `entryContextRef`.

The text goes into the system prompt as the "Current Session Focus". An edit to the entry therefore changes the prompt, and costs one uncached request; without an edit it stays the same and the provider's prompt cache still applies.

**Deleting an entry** leaves its conversations, with their messages, and takes its text out of them. `chatStore` sees the entry leave `journalStore` and clears `entryContext` and `entryContextRef`, loading the conversation list first if the companion has not been opened yet. `entryId` stays, so an entry whose file is put back finds its conversation again. What the writer or the companion quoted in a message is part of the conversation and stays until the conversation is deleted.

### Conversations when the journal changes

`flushChatSave()` writes what is waiting to the **old** journal. `chatStore.clear()` then stops replies that are arriving, keeping what had arrived, waits for saves already under way, and removes `chat:meta` and the conversations from IndexedDB. Once the new path is set, `loadSessionList()` loads `chat.ndjson` from the **new** journal, or starts empty. The whole switch is described under [Journal switching](#journal-switching).

### LLM context continuity

The LLM has no persistent memory. `contextAssembler.ts` puts the message history, as much as fits the token budget, in every request. Restoring sessions from a `chat.ndjson` — even from a different journal — gives the LLM the same conversational context it had originally. No special handling needed.

## Operational notes

### Journal switching

Pointing nopy at a different directory (at launch or in Settings) is a hard reset. `switchJournal()` first checks that it can read the new folder, and stops before anything is cleared if it cannot:

1. An update of insights that is running is stopped, for the whole journal or for one entry, and `flushChatSave()` persists any pending chat writes to the old journal.
2. `chatStore.clear()`, `journalStore.clear()`, `profileStore.clear()` and `contextStore.clear()` wipe all caches. Replies and a profile being written are stopped with them. `journalNavStore`, `pageMemoryStore` and `navigationStore` forget where the reader was.
3. `setJournalPath(newPath)` updates the persisted setting.
4. [`loadEntries()`](#loadentries) runs against the now-empty cache and finds nothing.
5. [`syncFromDisk()`](#sync-and-reconciliation) hydrates entries from the new directory.
6. `loadSessionList()` loads `chat.ndjson` from the new directory (see [Chat persistence](#chat-persistence)).
7. `loadProfileFromDisk()` reads the selected profile and its earlier versions from `profiles/`.
8. `loadContext()` reads the notes and the choices in `context/`.
9. `recordJournal(newPath)` adds the journal to the recent ones, however it was opened.

There is no merge between old and new journals. The old journal's `.md` files and `chat.ndjson` on disk are untouched.

### No file watchers

Nopy does not watch the journal directory for external changes. If the user edits a file in another editor, nopy will not notice until the next sync. This is a deliberate choice — it keeps the app predictable and the user in control of when disk and cache reconcile.

### Known gaps

- **Writes are not atomic across the three layers** — see [Write ordering and atomicity](#write-ordering-and-atomicity).

## File reference

| Concern | File |
|---|---|
| Markdown serialisation and disk I/O | `src/services/fs.ts` |
| AI entry and profile processing | `src/services/entryProcessor.ts` |
| Record guards, corpus report, record rendering, scope | `src/services/entryRecords.ts` |
| Insights time series | `src/services/insightSeries.ts`, `src/utils/timeSeries.ts` |
| Frontmatter Zod schema | `src/schemas/frontmatter.ts` |
| AI response Zod schemas | `src/schemas/journal.ts`, `src/schemas/profile.ts` |
| Journal state and reconciliation | `src/stores/journalStore.ts` |
| Profile generation pipeline | `src/stores/profileStore.ts` |
| Settings persistence | `src/stores/settingsStore.ts` |
| Opening and changing journal | `src/services/journalSwitch.ts` |
| Context notes and choices on disk | `src/services/contextPersistence.ts` |
| Chat session storage | `src/stores/chatStore.ts` |
| Chat disk persistence and hydration | `src/services/chatPersistence.ts` |
| Links between conversations and entries | `src/services/conversationLinks.ts` |
| Core types | `src/types/journal.ts`, `src/types/profile.ts`, `src/types/chat.ts` |

## Related docs

- [State Management](state-management.md) — store boundary rules, persistence strategy, `lastError` pattern
- [Filesystem Layer](filesystem-layer.md) — Tauri gating, YAML frontmatter format, error contract
- [LLM Pipeline](llm-pipeline.md) — AI processing, context assembly, `parseLLMJson`, prompt templates
- [Components and Hooks](components.md) — UI primitives, custom hooks, component guidelines
