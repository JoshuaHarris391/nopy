# Filesystem Layer

How nopy reads and writes journal files on disk via Tauri's filesystem plugin.

**Contents**

- [What is in a journal folder](#what-is-in-a-journal-folder) — and which file owns it
- [Tauri gating](#tauri-gating) — the dynamic import pattern
- [Frontmatter format](#frontmatter-format) — what's in the YAML header
- [Read path](#read-path) — loading entries from disk
- [Write path](#write-path) — saving entries to disk
- [Error contract](#error-contract) — what throws, what doesn't
- [File reference](#file-reference)

---

## What is in a journal folder

| Path in the folder | Holds | Read and written by |
|---|---|---|
| `*.md` | One entry each | `src/services/fs.ts` |
| `profiles/profile.json`, `profiles/psychological-profile.md` | The selected profile, and its full text | `src/services/fs.ts`; read by `loadProfileFromDisk()` in `src/stores/profileStore.ts` |
| `profiles/history/<id>.json`, `.md` | Every version kept | `src/services/fs.ts` |
| `chat.ndjson` | Conversations, one per line | `src/services/chatPersistence.ts` |
| `context/*.md` | The writer's notes for the companion | `src/services/contextPersistence.ts` |
| `context/manifest.json` | What the companion reads, and in what order | `src/services/contextPersistence.ts` |

Settings and provider keys are not in the folder. Conversations are described in [`data-pipeline.md`](data-pipeline.md#chat-persistence).

---

## Tauri gating

Nopy runs as a Tauri desktop app but also supports a web-only mode (no filesystem access). Disk I/O is gated behind two mechanisms:

### `hasFileSystem()`

A runtime check exported from `src/services/fs.ts`. Returns `true` when the Tauri environment is detected. Every function that touches the disk returns early, having done nothing, when `hasFileSystem()` is `false` or the path is empty.

### Dynamic imports

Tauri's filesystem plugin is imported dynamically inside each function:

```typescript
const { writeTextFile, readDir, ... } = await import('@tauri-apps/plugin-fs')
```

This keeps the plugin in a chunk of its own, loaded only when there is a disk to use. **Preserve this pattern in any refactor.** The tests also rely on it: they stand in for the disk by mocking `@tauri-apps/plugin-fs`.

### Permission for the folder

The app may only touch folders it was given. `grantFsScope(path)` asks for one through the Rust command `grant_fs_scope`. The permission does not outlast a restart, so it is asked for again at every launch, before anything looks inside the folder: without it, `exists()` says that every folder is missing.

`pickJournalDirectory()` opens the system's folder picker and grants the choice. `journalPathExists(path)` and `createJournalFolder(path)` serve the launcher and Settings. `revealEntryOnDisk(entry, journalPath)` shows an entry's file in Finder or the system's own file browser.

---

## Frontmatter format

Every journal entry file has a YAML frontmatter block between `---` fences, followed by a blank line, then the body:

```yaml
---
id: 3f2a9c1e-...
title: Sunday, again
createdAt: 2025-03-14T20:00:00.000Z
updatedAt: 2025-03-14T20:05:12.000Z
tags:
  - relationship
  - housing
indexed: true
indexVersion: 2
mood:
  value: 4
  label: low
moodSource: writer
summary: Argued with Maya about the move after she found the unopened contract; went quiet rather than answer.
indexModel: <lightweight model id>
indexedHash: 0a1b2c3d4e5f67
insight:
  inferredMood: 4
  states:
    anxiety: { value: 7, confidence: 0.8, evidence: tight chest, could not answer her }
    # … irritability, sadness, calm, agency, connection, meaning
  emotions: [{ label: anxious, intensity: 8 }]
  people: [{ name: Maya, role: partner, interaction: conflict, feltAfter: depleted, note: pushed for a decision }]
  quotes: [{ text: I dont think I have ever chosen something without checking someones face first, category: self_judgement, matchesRecent: null }]
  focalEvent: { trigger: Maya found the unopened contract, interpretation: I have let her down again, emotionBody: anxiety, behaviour: went silent, outcome: null, alternativeView: null }
  revelations: [I need to answer her before Friday, even if the answer is no]
  prediction: null
  coping: [{ strategy: avoidance, effect: -1, evidence: went quiet }]
  body: { sleepHours: 4, sleepQuality: null, movement: null, substances: [{ type: alcohol, quantity: 2 glasses }], symptoms: [chest_tightness], notes: null }
  safety: { flag: none, evidence: null }
  observations: [{ text: may withdraw into silence when pressed for a decision, kind: coping, basis: inferred }]
  unclassified: []
---

The actual thing the user wrote goes here.
```

The frontmatter is **real YAML**, serialized and parsed by the `yaml` library. This means:

- Multi-line strings, unquoted scalars, and standard YAML features are supported.
- Users can safely edit `.md` files in external editors (vim, VS Code, Obsidian) without corrupting metadata.
- The parser is `yaml.parse()`, not a hand-rolled line splitter.

After parsing, the raw object is validated by `FrontmatterEntrySchema` (`src/schemas/frontmatter.ts`). See `docs/architecture/data-pipeline.md` for the validation rules.

### What gets written

`entryToMarkdown()` always writes: `id`, `title`, `createdAt`, `updatedAt`, `tags`, `indexed`, `indexVersion`. `mood` (with `moodSource`), `summary`, `indexModel`, `indexedHash` and the nested `insight` record are written only when present, except that a mood the writer cleared is written as `mood: null` with `moodSource: writer`. The insights therefore travel with the journal: copy the folder and they come with it, and a hand-edited frontmatter changes what the app sees on the next sync.

---

## Read path

`loadEntriesFromDisk(journalPath)` walks the journal directory and builds a `JournalEntry[]`:

1. `readDir(journalPath)` lists the directory.
2. For each `.md` file, `readTextFile` loads the contents.
3. `parseMarkdown()` splits the file into `{ frontmatter, content }` using the regex `/^---\n([\s\S]*?)\n---\n\n?([\s\S]*)$/` and `yaml.parse()`.
4. `FrontmatterEntrySchema.safeParse(frontmatter)` validates. On failure, a warning is logged and the file is treated as plain markdown: all of it, frontmatter text included, becomes the body.
5. Missing fields get fallbacks: `id` → fresh UUID, `title` → the file name (only when the field is missing; an empty title stays empty), timestamps → date from filename or the present time, `tags` → `[]`, `indexed` → `false`, `indexVersion` → `1` if indexed else `0`. An `insight` block that fails validation is dropped to `null` with a warning naming the file and the failing fields; the entry then counts as needing insights. An `indexedHash` that is not text is dropped to `null`, and the entry counts as up to date.
6. Result sorted by `createdAt` descending.

**Plain markdown imports work transparently.** A `.md` file with no frontmatter passes the all-optional schema and gets assigned defaults.

---

## Write path

`saveEntryToDisk(entry, journalPath, currentFilename?)` writes a single entry and returns its file name:

1. Early-returns if `!hasFileSystem() || !journalPath`.
2. Ensures the directory exists via `mkdir(..., { recursive: true })`.
3. Works out the name the entry should have: its slugified title, or its own local date (`2026-12-23`) when the title is empty or has no usable characters.
4. If the file it already has fits that name, with or without a number (`walk.md`, `walk-2.md`), writes there.
5. Otherwise picks the first free name (`walk.md`, `walk-2.md`, `walk-3.md`, ...), writes it, then removes the old file. If the old file cannot be removed, the entry stays in it and the new file is removed instead.

A new name is never one that exists, so an entry cannot overwrite another's file. Looking for a free name and then writing is only safe one save at a time: call it through `journalStore`, which queues all entry file work.

`deleteEntryFromDisk(id, journalPath, sourceFilename?)` deletes by filename if available, or scans the directory for a file containing the entry's ID.

`saveProfileToDisk(profile, journalPath)` writes the **selected** profile version to `profiles/profile.json` and `profiles/psychological-profile.md` in the journal folder. Every generated version is also kept under `profiles/history/<id>.json` (+ `<id>.md` for the full text) by `saveProfileVersionToDisk`; `loadProfileHistoryFromDisk` lists them (skipping unparseable files) and `deleteProfileVersionFromDisk` removes one. A lone `profile.json` from before versioning is copied into `history/` when it is first loaded.

---

## Error contract

Functions that **write or delete throw on failure**. The early-return cases (`!hasFileSystem()`, empty path) are no-ops, not errors.

Store actions that save an entry, a note or the selected profile catch the error, put it in `lastError`, and throw it again so that a component can react. A few failures cost nothing that matters and are only logged: a file in `profiles/history`, and one entry's write-back during a sync. See `docs/architecture/state-management.md` for the `lastError` pattern.

Functions that **read** are forgiving, so that one damaged file never hides the rest: an entry, note or profile version that cannot be read is logged and skipped. A journal folder that does not exist reads as empty. That is why `switchJournal()` checks that it can read a folder before it clears anything.

When `saveEntryToDisk` resolves in the desktop app, the file is on disk. When it throws, it may not be. Never assume success without awaiting the promise.

---

## File reference

| Concern | File |
|---|---|
| Entry and profile files | `src/services/fs.ts` |
| Conversations | `src/services/chatPersistence.ts` |
| Context notes and choices | `src/services/contextPersistence.ts` |
| The Rust side of folder permission | `src-tauri/src/lib.rs` |
| Frontmatter validation schema | `src/schemas/frontmatter.ts` |
| Frontmatter test suite | `src/__tests__/schemas/frontmatter.test.ts` |
| Fs function test suite | `src/__tests__/services/fs.test.ts` |
| Entry type | `src/types/journal.ts` |
